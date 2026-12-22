package com.chengyinhub.business.service.impl;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.access.club.ClubPermission;
import com.chengyinhub.business.access.club.IClubAccessService;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.JourneyRules;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.PlayerNodeProgressMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.ICmsTopicChapterService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ITeamSocialService;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.business.service.support.AccusationTemplateSupport;
import com.chengyinhub.business.service.support.ActivityTeamScope;
import com.chengyinhub.business.service.support.RoutePlayOrder;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.function.LongSupplier;
import java.util.regex.Pattern;

/**
 * r17 L15 组队社交层。存储(Redis,每次写都重设 12 小时过期,同 TeamTrail 先例,不建表):
 * <ul>
 *   <li>{@code team_social:{teamId}} 队状态 JSON:imp(内鬼)、vote(当前一轮)、history(最近 3 轮复盘)。
 *       只有领队 / 导演台写,compareAndSet 乐观并发。</li>
 *   <li>{@code team_social:ballot:{teamId}:{voteId}} 选票 hash:成员 → 选项 id。各写各的字段,不抢队状态。</li>
 *   <li>{@code team_social:rdv:{teamId}:{nodeId}} 集合点首个到达毫秒(setIfAbsent)。</li>
 * </ul>
 * 秘密只在服务端:内鬼是谁只给内鬼本人(和导演台);选票在公布前只给计数,公布后全队看到谁投了谁(复盘)。
 * 业主 2026-12-22:这类游戏不要快捷动作,要看得到队友的进度 —— 队伍层只读;投票与内鬼是玩法,
 * 只在作者给这一站 / 这条路线配了才有({@code accusation.teamVote}、{@code journeyRules.teamImposter},缺省都关)。
 * 内鬼的目标只在信息层(答错 / 选错方向 / 不被指认),不设计追逐、奔跑或身体对抗。
 */
@Service
public class TeamSocialServiceImpl implements ITeamSocialService {

    static final String KEY = "team_social:";
    static final String BALLOT = "team_social:ballot:";
    static final String RDV = "team_social:rdv:";
    static final int TTL_HOURS = 12;
    static final int MIN_IMPOSTER_TEAM = 3;
    static final int MAX_OPTIONS = 8;
    static final int MAX_LABEL = 24;
    static final int MAX_GOAL = 60;
    static final int HISTORY = 3;
    static final long VOTE_MS = 5L * 60L * 1000L;
    static final int JOIN_MODE_INVITE_ONLY = 1;
    private static final Pattern OPTION_ID = Pattern.compile("[A-Za-z0-9_-]{1,40}");

    /** 默认内鬼目标:只在信息层,任何路线通用;导演台可以人工改写。 */
    static final List<String> DEFAULT_GOALS = Collections.unmodifiableList(java.util.Arrays.asList(
            "在任意一站让队伍至少答错一次，并且不被指认",
            "让队伍在一处岔路选错一次方向，并且不被指认",
            "坚持到终点都不被指认"));

    @Autowired(required = false)
    private RedisCache redisCache;
    @Autowired
    private PlayTeamMapper playTeamMapper;
    @Autowired
    private CmsActivityMapper activityMapper;
    @Autowired(required = false)
    private ICmsTopicNodeService topicNodeService;
    @Autowired(required = false)
    private IClubAccessService clubAccessService;
    @Autowired(required = false)
    private ICmsTopicChapterService topicChapterService;
    @Autowired(required = false)
    private CmsTopicMapper topicMapper;
    @Autowired(required = false)
    private CmsMemberTemplateMapper templateMapper;
    /** 路线运行时 → 遭遇服务 → 本服务成环,故 @Lazy 断环;去掉它 jar 起不来。 */
    @Autowired(required = false)
    @Lazy
    private ITopicRouteRuntimeService topicRouteRuntimeService;
    @Autowired(required = false)
    private PlayerNodeProgressMapper progressMapper;
    @Autowired(required = false)
    private TopicRouteSessionMapper routeSessionMapper;

    private static final ObjectMapper CONFIG_JSON = new ObjectMapper();

    LongSupplier clock = System::currentTimeMillis;
    Random random = new SecureRandom();

    // ==================== 队员入口 ====================

    @Override
    public Map<String, Object> state(Long memberId, Long activityId, boolean withProgress) {
        Ctx ctx = ctx(memberId, activityId, false);
        if (ctx == null) return unavailable();
        Map<String, Object> out = view(ctx, maintain(ctx, withProgress));
        if (withProgress) out.put("members", progress(ctx));
        return out;
    }

    @Override
    public Map<String, Object> openVote(Long memberId, Long activityId, String kind, Long nodeId, List<Map<String, Object>> options) {
        Ctx ctx = requireLeader(memberId, activityId);
        String k = kind == null ? "" : kind.trim().toUpperCase();
        JSONArray opts;
        if ("IMPOSTER".equals(k)) {
            JSONObject imp = obj(maintain(ctx, false), "imp");
            if (!imposterConfigured(ctx.activity) || !imp.getBooleanValue("on")) throw new ServiceException("还没有开启内鬼模式");
            if ("DIRECTOR".equals(imp.getString("by"))) throw new ServiceException("导演台已接管内鬼模式");
            opts = memberOptions(ctx.members);
        } else if ("ACCUSE".equals(k)) {
            if (!accuseVoteConfigured(ctx, nodeId)) throw new ServiceException("这一站没有全队投票");
            opts = clientOptions(options);
        } else {
            throw new ServiceException("投票类型有误");
        }
        JSONObject st = mutate(ctx.team.getId(), s -> startVote(s, ctx.team.getId(), ctx.members, k, nodeId, opts));
        return view(ctx, st);
    }

    @Override
    public Map<String, Object> castVote(Long memberId, Long activityId, String voteId, String choice) {
        Ctx ctx = ctx(memberId, activityId, true);
        JSONObject st = maintain(ctx, false);
        JSONObject vote = st.getJSONObject("vote");
        if (vote == null || voteId == null || !voteId.equals(vote.getString("id"))) throw new ServiceException("这轮投票已经结束");
        if (vote.getBooleanValue("closed")) throw new ServiceException("这轮投票已经公布");
        if (choice == null || findOption(vote.getJSONArray("options"), choice) == null) throw new ServiceException("选项有误");
        redis().setCacheMapValue(ballotKey(ctx.team.getId(), voteId), String.valueOf(memberId), choice);
        redis().expire(ballotKey(ctx.team.getId(), voteId), TTL_HOURS, TimeUnit.HOURS);
        if (ballots(ctx.team.getId(), voteId, ctx.members).size() >= ctx.members.size()) {
            st = mutate(ctx.team.getId(), s -> finishVote(s, ctx.team.getId(), ctx.members, voteId));
        }
        return view(ctx, st);
    }

    @Override
    public Map<String, Object> closeVote(Long memberId, Long activityId, String voteId) {
        Ctx ctx = requireLeader(memberId, activityId);
        JSONObject vote = load(ctx.team.getId()).getJSONObject("vote");
        if (vote != null && "IMPOSTER".equals(vote.getString("kind"))
                && "DIRECTOR".equals(obj(load(ctx.team.getId()), "imp").getString("by"))) {
            throw new ServiceException("导演台已接管内鬼模式");
        }
        JSONObject st = mutate(ctx.team.getId(), s -> finishVote(s, ctx.team.getId(), ctx.members, voteId));
        return view(ctx, st);
    }

    @Override
    public Long rendezvousSince(Long teamId, Long nodeId) {
        if (redisCache == null || teamId == null || nodeId == null) return null;
        String key = RDV + teamId + ":" + nodeId;
        String now = String.valueOf(clock.getAsLong());
        redisCache.setIfAbsent(key, now, TTL_HOURS, TimeUnit.HOURS);
        Object raw = redisCache.getCacheObject(key);
        try {
            return raw == null ? null : Long.valueOf(String.valueOf(raw));
        } catch (NumberFormatException broken) {
            return null;
        }
    }

    // ==================== 导演台 ====================

    @Override
    public Map<String, Object> directorView(Long actorMemberId, Long clubId, Long activityId) {
        CmsActivity activity = requireDirector(actorMemberId, clubId, activityId);
        List<Map<String, Object>> rows = new ArrayList<>();
        // 路线没配内鬼就没有队伍行,导演台整块不出
        List<PlayTeam> teams = imposterConfigured(activity) ? playTeamMapper.selectActivityTeams(activityId) : null;
        for (PlayTeam team : teams == null ? Collections.<PlayTeam>emptyList() : teams) {
            List<PlayTeamMember> members = active(team.getId());
            JSONObject st = load(team.getId());
            JSONObject imp = obj(st, "imp");
            JSONObject vote = st.getJSONObject("vote");
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("teamId", team.getId());
            row.put("title", team.getTitle());
            row.put("memberCount", members.size());
            List<Map<String, Object>> people = new ArrayList<>();
            for (PlayTeamMember m : members) {
                Map<String, Object> p = new LinkedHashMap<>();
                p.put("memberId", m.getMemberId());
                p.put("name", name(m));
                people.add(p);
            }
            row.put("members", people);
            Map<String, Object> impView = new LinkedHashMap<>();
            impView.put("on", imp.getBooleanValue("on"));
            impView.put("by", imp.getString("by"));
            impView.put("memberId", imp.getLong("target"));
            impView.put("name", nameOf(members, imp.getLong("target")));
            impView.put("goal", imp.getString("goal"));
            impView.put("revealed", imp.getBooleanValue("revealed"));
            row.put("imposter", impView);
            if (vote != null) {
                Map<String, Object> v = new LinkedHashMap<>();
                v.put("id", vote.getString("id"));
                v.put("kind", vote.getString("kind"));
                v.put("closed", vote.getBooleanValue("closed"));
                v.put("voted", vote.getBooleanValue("closed") ? vote.getJSONObject("result").getIntValue("votedCount")
                        : ballots(team.getId(), vote.getString("id"), members).size());
                v.put("total", members.size());
                row.put("vote", v);
            }
            rows.add(row);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("activityId", activityId);
        out.put("teams", rows);
        return out;
    }

    @Override
    public Map<String, Object> directorAct(Long actorMemberId, Long clubId, Long activityId, Long teamId,
                                           String action, Long targetMemberId, String goal) {
        if (!imposterConfigured(requireDirector(actorMemberId, clubId, activityId))) throw new ServiceException("这条路线没有内鬼模式");
        PlayTeam team = teamId == null ? null : playTeamMapper.selectPlayTeamById(teamId);
        if (team == null || !Integer.valueOf(2).equals(team.getOwnerType()) || !activityId.equals(team.getOwnerId())
                || team.getStatus() == null || team.getStatus() > PlayTeam.STATUS_STARTED) {
            throw new ServiceException("队伍不在这一场");
        }
        List<PlayTeamMember> members = active(teamId);
        String act = action == null ? "" : action.trim().toUpperCase();
        switch (act) {
            case "ON":
                if (members.size() < MIN_IMPOSTER_TEAM) throw new ServiceException("内鬼模式至少需要 " + MIN_IMPOSTER_TEAM + " 人");
                mutate(teamId, s -> setImposter(s, members, true, "DIRECTOR"));
                break;
            case "OFF":
                mutate(teamId, s -> setImposter(s, members, false, "DIRECTOR"));
                break;
            case "ASSIGN":
                if (ActivityTeamScope.indexOf(members, targetMemberId) < 0) throw new ServiceException("该成员不在这支队伍里");
                mutate(teamId, s -> {
                    JSONObject imp = obj(s, "imp");
                    if (!imp.getBooleanValue("on")) setImposter(s, members, true, "DIRECTOR");
                    imp = obj(s, "imp");
                    imp.put("target", targetMemberId);
                    imp.put("by", "DIRECTOR");
                    imp.put("revealed", false);
                });
                break;
            case "GOAL":
                String text = goal == null ? "" : goal.trim();
                if (text.isEmpty() || text.length() > MAX_GOAL) throw new ServiceException("目标须为 1 至 " + MAX_GOAL + " 字");
                mutate(teamId, s -> {
                    JSONObject imp = obj(s, "imp");
                    if (!imp.getBooleanValue("on")) throw new ServiceException("还没有开启内鬼模式");
                    imp.put("goal", text);
                    imp.put("by", "DIRECTOR");
                });
                break;
            case "OPEN_VOTE":
                if (!obj(load(teamId), "imp").getBooleanValue("on")) throw new ServiceException("还没有开启内鬼模式");
                JSONArray opts = memberOptions(members);
                mutate(teamId, s -> {
                    obj(s, "imp").put("by", "DIRECTOR");
                    startVote(s, teamId, members, "IMPOSTER", null, opts);
                });
                break;
            case "CLOSE_VOTE":
                JSONObject vote = load(teamId).getJSONObject("vote");
                if (vote == null) throw new ServiceException("当前没有投票");
                String voteId = vote.getString("id");
                mutate(teamId, s -> finishVote(s, teamId, members, voteId));
                break;
            default:
                throw new ServiceException("操作有误");
        }
        return directorView(actorMemberId, clubId, activityId);
    }

    // ==================== 状态变换(纯 JSON,在 mutate 里执行) ====================

    private void setImposter(JSONObject s, List<PlayTeamMember> members, boolean on, String by) {
        JSONObject imp = new JSONObject();
        imp.put("on", on);
        imp.put("by", by);
        if (on) {
            imp.put("target", members.get(random.nextInt(members.size())).getMemberId());
            imp.put("goal", DEFAULT_GOALS.get(random.nextInt(DEFAULT_GOALS.size())));
            imp.put("revealed", false);
        }
        s.put("imp", imp);
    }

    private void startVote(JSONObject s, Long teamId, List<PlayTeamMember> members, String kind, Long nodeId, JSONArray options) {
        JSONObject old = s.getJSONObject("vote");
        boolean open = old != null && !old.getBooleanValue("closed");
        // 同一种、同一站的投票还开着:连点 / 重试就是同一轮,已投的票不动
        if (open && kind.equals(old.getString("kind")) && Objects.equals(nodeId, old.getLong("node"))
                && old.getLongValue("closesAt") > clock.getAsLong()) return;
        if (open) finishVote(s, teamId, members, old.getString("id"));
        JSONObject vote = new JSONObject();
        long now = clock.getAsLong();
        vote.put("id", Long.toString(now, 36) + Integer.toString(random.nextInt(1296), 36));
        vote.put("kind", kind);
        if (nodeId != null) vote.put("node", nodeId);
        vote.put("options", options);
        vote.put("openedAt", now);
        vote.put("closesAt", now + VOTE_MS);
        vote.put("closed", false);
        s.put("vote", vote);
    }

    /** 收票公布:计票、平票不出结论;内鬼轮揭晓身份与目标,抓到 = 票数第一且唯一的人就是内鬼。 */
    private void finishVote(JSONObject s, Long teamId, List<PlayTeamMember> members, String voteId) {
        JSONObject vote = s.getJSONObject("vote");
        if (vote == null || voteId == null || !voteId.equals(vote.getString("id"))) throw new ServiceException("这轮投票已经结束");
        if (vote.getBooleanValue("closed")) return;
        JSONArray options = vote.getJSONArray("options");
        Map<String, String> cast = ballots(teamId, voteId, members);
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (int i = 0; i < options.size(); i++) counts.put(options.getJSONObject(i).getString("id"), 0);
        for (String choice : cast.values()) if (counts.containsKey(choice)) counts.put(choice, counts.get(choice) + 1);
        int top = 0;
        List<String> winners = new ArrayList<>();
        for (Map.Entry<String, Integer> e : counts.entrySet()) {
            if (e.getValue() > top) { top = e.getValue(); winners.clear(); }
            if (e.getValue() == top && top > 0) winners.add(e.getKey());
        }
        boolean tie = winners.size() != 1;
        JSONObject result = new JSONObject();
        JSONObject winner = tie ? null : findOption(options, winners.get(0));
        result.put("choice", winner == null ? null : winner.getString("id"));
        result.put("label", winner == null ? null : winner.getString("label"));
        result.put("tie", tie);
        JSONArray tally = new JSONArray();
        for (int i = 0; i < options.size(); i++) {
            JSONObject o = options.getJSONObject(i);
            JSONObject row = new JSONObject();
            row.put("id", o.getString("id"));
            row.put("label", o.getString("label"));
            row.put("count", counts.get(o.getString("id")));
            tally.add(row);
        }
        result.put("tally", tally);
        JSONArray recap = new JSONArray();
        for (PlayTeamMember m : members) {
            String choice = cast.get(String.valueOf(m.getMemberId()));
            JSONObject o = choice == null ? null : findOption(options, choice);
            if (o == null) continue;
            JSONObject row = new JSONObject();
            row.put("name", name(m));
            row.put("label", o.getString("label"));
            recap.add(row);
        }
        result.put("ballots", recap);
        result.put("votedCount", cast.size());
        result.put("total", members.size());
        if ("IMPOSTER".equals(vote.getString("kind"))) {
            JSONObject imp = obj(s, "imp");
            Long target = imp.getLong("target");
            JSONObject reveal = new JSONObject();
            reveal.put("name", nameOf(members, target));
            reveal.put("goal", imp.getString("goal"));
            reveal.put("caught", winner != null && target != null && target.equals(winner.getLong("m")));
            result.put("imposter", reveal);
            imp.put("revealed", true);
        }
        vote.put("closed", true);
        vote.put("result", result);
        JSONArray history = s.getJSONArray("history");
        if (history == null) history = new JSONArray();
        JSONObject entry = new JSONObject();
        entry.put("id", voteId);
        entry.put("kind", vote.getString("kind"));
        entry.put("result", result);
        history.add(0, entry);
        while (history.size() > HISTORY) history.remove(history.size() - 1);
        s.put("history", history);
    }

    // ==================== 视图 ====================

    private Map<String, Object> view(Ctx ctx, JSONObject st) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("available", true);
        out.put("teamId", ctx.team.getId());
        out.put("isLeader", ctx.memberId.equals(ctx.team.getLeaderMemberId()));
        out.put("memberCount", ctx.members.size());
        JSONObject imp = obj(st, "imp");
        Map<String, Object> impView = new LinkedHashMap<>();
        boolean imposterOn = imp.getBooleanValue("on") && imposterConfigured(ctx.activity);
        impView.put("on", imposterOn);
        impView.put("managed", "DIRECTOR".equals(imp.getString("by")));
        if (imposterOn) {
            boolean me = ctx.memberId.equals(imp.getLong("target"));
            impView.put("role", me ? "IMPOSTER" : "CREW");
            if (me) impView.put("goal", imp.getString("goal"));
            impView.put("revealed", imp.getBooleanValue("revealed"));
        }
        out.put("imposter", impView);
        JSONObject vote = st.getJSONObject("vote");
        if (vote != null) out.put("vote", voteView(ctx, vote));
        JSONArray history = st.getJSONArray("history");
        out.put("recap", history == null ? Collections.emptyList() : history);
        return out;
    }

    // ==================== 队友进度(只读) ====================

    /**
     * 每人一行:头像、名字、现在在哪一章哪一站、已到 / 在路上 / 未出发 / 已走完、完成几站。不下发成员 id。
     * 现在这一站 = 本局的当前站;没有局或当前站已做完时,取最近到店但没做完的站,再取游玩顺序里第一个没做的站。
     */
    private List<Map<String, Object>> progress(Ctx ctx) {
        Long topicId = ctx.activity == null ? null : ctx.activity.getTopicId();
        List<Long> ids = new ArrayList<>();
        for (PlayTeamMember m : ctx.members) ids.add(m.getMemberId());
        List<PlayerNodeProgress> rows = topicId == null || progressMapper == null ? null
                : progressMapper.selectTeamProgress(ctx.activity.getId(), topicId, ids);
        List<TopicRouteSession> runs = topicId == null || routeSessionMapper == null ? null
                : routeSessionMapper.selectTeamRuns(ctx.activity.getId(), topicId, ids);
        Map<Long, TopicRouteSession> runOf = new HashMap<>();
        for (TopicRouteSession r : runs == null ? Collections.<TopicRouteSession>emptyList() : runs) runOf.put(r.getMemberId(), r);
        Map<Long, String> chapters = new HashMap<>();
        List<CmsTopicNode> nodes = playOrder(topicId, chapters);
        List<Map<String, Object>> out = new ArrayList<>();
        for (PlayTeamMember m : ctx.members) {
            Set<Long> done = new HashSet<>();
            Map<Long, Long> arrived = new HashMap<>();
            boolean started = false;
            for (PlayerNodeProgress p : rows == null ? Collections.<PlayerNodeProgress>emptyList() : rows) {
                if (!m.getMemberId().equals(p.getMemberId())) continue;
                started |= !"SKIPPED".equals(p.getCompletionMode());   // 只跳过、没真的到过 = 没出发(业主 12-22 开局口径)
                if (Integer.valueOf(1).equals(p.getStatus())) done.add(p.getNodeId());
                else if (p.getCheckinTime() != null) arrived.put(p.getNodeId(), p.getCheckinTime().getTime());
            }
            TopicRouteSession run = runOf.get(m.getMemberId());
            boolean over = run != null && run.getStatus() != null && run.getStatus() != TopicRouteSession.STATUS_RUNNING;
            CmsTopicNode here = over ? null : currentStation(nodes, run == null ? null : run.getCurrentNodeId(), done, arrived);
            boolean finished = over || here == null && !nodes.isEmpty() && run == null;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("me", m.getMemberId().equals(ctx.memberId));
            row.put("leader", m.getMemberId().equals(ctx.team.getLeaderMemberId()));
            row.put("name", name(m));
            row.put("avatar", m.getMemberAvatar());
            row.put("status", finished ? "DONE" : !started ? "NOT_STARTED"
                    : here != null && arrived.containsKey(here.getId()) ? "ARRIVED" : "MOVING");
            if (started && !finished && here != null) {
                row.put("chapter", chapters.get(here.getChapterId()));
                row.put("station", here.getName());
            }
            row.put("done", done.size());
            out.add(row);
        }
        return out;
    }

    private static CmsTopicNode currentStation(List<CmsTopicNode> nodes, Long current, Set<Long> done, Map<Long, Long> arrived) {
        CmsTopicNode latest = null, next = null;
        for (CmsTopicNode n : nodes) {
            if (done.contains(n.getId())) continue;
            if (n.getId().equals(current)) return n;
            if (next == null) next = n;
            Long at = arrived.get(n.getId());
            if (at != null && (latest == null || at > arrived.get(latest.getId()))) latest = n;
        }
        return latest != null ? latest : next;
    }

    /** 已上线的站,按游玩顺序;顺带填章节名。 */
    private List<CmsTopicNode> playOrder(Long topicId, Map<Long, String> chapterNames) {
        if (topicId == null || topicNodeService == null) return Collections.emptyList();
        CmsTopicNode probe = new CmsTopicNode();
        probe.setTopicId(topicId);
        probe.setStatus(1L);
        CmsTopicChapter chapterProbe = new CmsTopicChapter();
        chapterProbe.setTopicId(topicId);
        List<CmsTopicChapter> chapters = topicChapterService == null ? null : topicChapterService.selectCmsTopicChapterList(chapterProbe);
        for (CmsTopicChapter c : chapters == null ? Collections.<CmsTopicChapter>emptyList() : chapters) chapterNames.put(c.getId(), c.getName());
        return RoutePlayOrder.sort(topicNodeService.selectCmsTopicNodeList(probe), chapters);
    }

    private Map<String, Object> voteView(Ctx ctx, JSONObject vote) {
        Map<String, Object> v = new LinkedHashMap<>();
        String id = vote.getString("id");
        v.put("id", id);
        v.put("kind", vote.getString("kind"));
        v.put("nodeId", vote.getLong("node"));
        List<Map<String, Object>> options = new ArrayList<>();
        JSONArray raw = vote.getJSONArray("options");
        for (int i = 0; raw != null && i < raw.size(); i++) {
            Map<String, Object> o = new LinkedHashMap<>();
            o.put("id", raw.getJSONObject(i).getString("id"));
            o.put("label", raw.getJSONObject(i).getString("label"));
            options.add(o);   // 内鬼轮的 m(成员 id)不下发
        }
        v.put("options", options);
        boolean closed = vote.getBooleanValue("closed");
        v.put("closed", closed);
        v.put("total", ctx.members.size());
        if (closed) {
            JSONObject result = vote.getJSONObject("result");
            v.put("voted", result == null ? 0 : result.getIntValue("votedCount"));
            v.put("result", result);
        } else {
            Map<String, String> cast = ballots(ctx.team.getId(), id, ctx.members);
            v.put("voted", cast.size());
            v.put("myChoice", cast.get(String.valueOf(ctx.memberId)));
            v.put("closesInSec", Math.max(0L, (vote.getLongValue("closesAt") - clock.getAsLong() + 999L) / 1000L));
        }
        return v;
    }

    private static Map<String, Object> unavailable() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("available", false);
        return out;
    }

    // ==================== 读时维护:超时收票、按配置指定内鬼、内鬼离队重抽 ====================

    private JSONObject maintain(Ctx ctx, boolean panelOpen) {
        JSONObject st = load(ctx.team.getId());
        JSONObject vote = st.getJSONObject("vote");
        boolean expired = vote != null && !vote.getBooleanValue("closed") && vote.getLongValue("closesAt") <= clock.getAsLong();
        JSONObject imp = obj(st, "imp");
        boolean lost = imp.getBooleanValue("on") && !imp.getBooleanValue("revealed")
                && ActivityTeamScope.indexOf(ctx.members, imp.getLong("target")) < 0;
        // 路线配了内鬼:开场后够人就由服务端指定,玩家没有开关;已指定过或导演台动过(imp 里有 by)就不再自动指定。
        // 身份只在队伍面板里看,所以打开面板时才查路线配置,平时的轮询不查
        boolean assign = panelOpen && imp.getString("by") == null && begun(ctx.activity) && imposterEligible(ctx);
        if (!expired && !lost && !assign) return st;
        return mutate(ctx.team.getId(), s -> {
            if (assign && obj(s, "imp").getString("by") == null) setImposter(s, ctx.members, true, "CONFIG");
            JSONObject v = s.getJSONObject("vote");
            if (v != null && !v.getBooleanValue("closed") && v.getLongValue("closesAt") <= clock.getAsLong()) {
                finishVote(s, ctx.team.getId(), ctx.members, v.getString("id"));
            }
            JSONObject i = obj(s, "imp");
            if (i.getBooleanValue("on") && !i.getBooleanValue("revealed")
                    && ActivityTeamScope.indexOf(ctx.members, i.getLong("target")) < 0 && !ctx.members.isEmpty()) {
                i.put("target", ctx.members.get(random.nextInt(ctx.members.size())).getMemberId());
            }
        });
    }

    // ==================== 存取 ====================

    private JSONObject load(Long teamId) {
        Object raw = redis().getCacheObject(KEY + teamId);
        if (raw == null) return new JSONObject();
        try {
            JSONObject parsed = JSON.parseObject(String.valueOf(raw));
            return parsed == null ? new JSONObject() : parsed;
        } catch (Exception broken) {
            return new JSONObject();
        }
    }

    /** 读-改-写,compareAndSet 失败(别人刚写过)就重读重做,最多 5 次。 */
    private JSONObject mutate(Long teamId, Consumer<JSONObject> change) {
        String key = KEY + teamId;
        for (int attempt = 0; attempt < 5; attempt++) {
            Object raw = redis().getCacheObject(key);
            JSONObject st;
            try {
                st = raw == null ? new JSONObject() : JSON.parseObject(String.valueOf(raw));
            } catch (Exception broken) {
                st = new JSONObject();
            }
            if (st == null) st = new JSONObject();
            change.accept(st);
            st.put("v", st.getIntValue("v") + 1);
            String next = st.toJSONString();
            boolean written = raw == null
                    ? Boolean.TRUE.equals(redis().setIfAbsent(key, next, TTL_HOURS, TimeUnit.HOURS))
                    : redis().compareAndSet(key, raw, next, TTL_HOURS, TimeUnit.HOURS);
            if (written) return st;
        }
        throw new ServiceException("队伍状态正忙，请稍后重试");
    }

    private Map<String, String> ballots(Long teamId, String voteId, List<PlayTeamMember> members) {
        Map<String, Object> raw = redis().getCacheMap(ballotKey(teamId, voteId));
        Map<String, String> out = new LinkedHashMap<>();
        if (raw == null) return out;
        for (PlayTeamMember m : members) {
            Object choice = raw.get(String.valueOf(m.getMemberId()));
            if (choice != null) out.put(String.valueOf(m.getMemberId()), String.valueOf(choice));
        }
        return out;   // 退出的人的票不算
    }

    private static String ballotKey(Long teamId, String voteId) {
        return BALLOT + teamId + ":" + voteId;
    }

    private RedisCache redis() {
        if (redisCache == null) throw new ServiceException("组队状态暂不可用");
        return redisCache;
    }

    // ==================== 上下文与校验 ====================

    private static final class Ctx {
        final Long memberId;
        final PlayTeam team;
        final List<PlayTeamMember> members;
        final CmsActivity activity;

        Ctx(Long memberId, PlayTeam team, List<PlayTeamMember> members, CmsActivity activity) {
            this.memberId = memberId;
            this.team = team;
            this.members = members;
            this.activity = activity;
        }
    }

    private Ctx ctx(Long memberId, Long activityId, boolean required) {
        if (memberId == null || memberId <= 0L || activityId == null || activityId <= 0L) {
            if (required) throw new ServiceException("参数有误");
            return null;
        }
        ActivityTeamScope scope = ActivityTeamScope.find(playTeamMapper, memberId, activityId);
        List<PlayTeamMember> members = scope.team == null ? Collections.<PlayTeamMember>emptyList() : active(scope.team.getId());
        if (scope.team == null || members.size() < 2 || ActivityTeamScope.indexOf(members, memberId) < 0) {
            if (required) throw new ServiceException("组队游玩时才能使用");
            return null;
        }
        return new Ctx(memberId, scope.team, members, activityMapper.selectCmsActivityById(activityId));
    }

    private Ctx requireLeader(Long memberId, Long activityId) {
        Ctx ctx = ctx(memberId, activityId, true);
        if (!memberId.equals(ctx.team.getLeaderMemberId())) throw new ServiceException("只有领队可以操作");
        return ctx;
    }

    private boolean begun(CmsActivity activity) {
        return activity != null && (activity.getStartDate() == null || activity.getStartDate().getTime() <= clock.getAsLong());
    }

    /** 主题作者开了内鬼模式才有;规则读不出来按没开。 */
    private boolean imposterConfigured(CmsActivity activity) {
        CmsTopic topic = activity == null || activity.getTopicId() == null || topicMapper == null ? null
                : topicMapper.selectCmsTopicById(activity.getTopicId());
        if (topic == null || topic.getJourneyRulesJson() == null || !topic.getJourneyRulesJson().contains("\"teamImposter\"")) return false;
        try {
            return Boolean.TRUE.equals(JourneyRules.parse(topic.getJourneyRulesJson()).getTeamImposter());
        } catch (IllegalArgumentException unusable) {
            return false;
        }
    }

    /** 这一站的指认配了全队投票:先看领队本局冻结的配置,没有局再看当前模板。 */
    private boolean accuseVoteConfigured(Ctx ctx, Long nodeId) {
        CmsTopicNode node = nodeId == null || topicNodeService == null ? null : topicNodeService.selectCmsTopicNodeById(nodeId);
        Long topicId = ctx.activity == null ? null : ctx.activity.getTopicId();
        if (node == null || topicId == null || !topicId.equals(node.getTopicId())) return false;
        JsonNode config = topicRouteRuntimeService == null ? null
                : topicRouteRuntimeService.nodeRuntimeConfig(ctx.memberId, topicId, nodeId, ctx.activity.getId());
        if (config == null && node.getTemplateId() != null && templateMapper != null) {
            CmsMemberTemplate template = templateMapper.selectCmsMemberTemplateById(node.getTemplateId());
            try {
                config = template == null || template.getAdvancedConfigJson() == null ? null
                        : CONFIG_JSON.readTree(template.getAdvancedConfigJson());
            } catch (Exception unusable) {
                return false;
            }
        }
        return AccusationTemplateSupport.teamVote(config);
    }

    /** 路线配了,且是熟人队(仅邀请加入)或俱乐部活动,在册 ≥3 人。公开招募的陌生人队不开(G4 r2:鹅鸭杀野排毒性)。 */
    private boolean imposterEligible(Ctx ctx) {
        boolean friends = ctx.team.getJoinMode() != null && ctx.team.getJoinMode() == JOIN_MODE_INVITE_ONLY;
        boolean club = ctx.activity != null && ctx.activity.getClubId() != null && ctx.activity.getClubId() > 0L;
        return (friends || club) && ctx.members.size() >= MIN_IMPOSTER_TEAM && imposterConfigured(ctx.activity);
    }

    private CmsActivity requireDirector(Long actorMemberId, Long clubId, Long activityId) {
        if (clubAccessService == null) throw new ServiceException("导演台暂不可用");
        clubAccessService.require(actorMemberId, clubId, activityId, ClubPermission.EVENT_OPERATE);
        CmsActivity activity = activityMapper.selectCmsActivityById(activityId);
        if (activity == null || activity.getClubId() == null || !activity.getClubId().equals(clubId)) {
            throw new ServiceException("场次不属于这家俱乐部");
        }
        return activity;
    }

    private List<PlayTeamMember> active(Long teamId) {
        List<PlayTeamMember> members = playTeamMapper.selectActiveMembers(teamId);
        return members == null ? Collections.<PlayTeamMember>emptyList() : members;
    }

    private static JSONArray memberOptions(List<PlayTeamMember> members) {
        JSONArray opts = new JSONArray();
        for (int i = 0; i < members.size(); i++) {
            JSONObject o = new JSONObject();
            o.put("id", "s" + i);
            o.put("label", name(members.get(i)));
            o.put("m", members.get(i).getMemberId());
            opts.add(o);
        }
        return opts;
    }

    private static JSONArray clientOptions(List<Map<String, Object>> options) {
        JSONArray opts = new JSONArray();
        java.util.Set<String> ids = new java.util.HashSet<>();
        for (Map<String, Object> raw : options == null ? Collections.<Map<String, Object>>emptyList() : options) {
            String id = raw == null || raw.get("id") == null ? "" : String.valueOf(raw.get("id")).trim();
            String label = raw == null || raw.get("label") == null ? "" : String.valueOf(raw.get("label")).trim();
            if (!OPTION_ID.matcher(id).matches() || label.isEmpty() || label.length() > MAX_LABEL || !ids.add(id)) {
                throw new ServiceException("选项有误");
            }
            JSONObject o = new JSONObject();
            o.put("id", id);
            o.put("label", label);
            opts.add(o);
        }
        if (opts.size() < 2 || opts.size() > MAX_OPTIONS) throw new ServiceException("选项须为 2 至 " + MAX_OPTIONS + " 个");
        return opts;
    }

    private static JSONObject findOption(JSONArray options, String id) {
        for (int i = 0; options != null && i < options.size(); i++) {
            JSONObject o = options.getJSONObject(i);
            if (o != null && id.equals(o.getString("id"))) return o;
        }
        return null;
    }

    private static JSONObject obj(JSONObject parent, String key) {
        JSONObject child = parent.getJSONObject(key);
        if (child == null) {
            child = new JSONObject();
            parent.put(key, child);
        }
        return child;
    }

    private static String name(PlayTeamMember m) {
        String n = m == null ? null : m.getMemberName();
        return n == null || n.trim().isEmpty() ? "队友" : n.trim();
    }

    private static String nameOf(List<PlayTeamMember> members, Long memberId) {
        if (memberId == null) return null;
        for (PlayTeamMember m : members) if (memberId.equals(m.getMemberId())) return name(m);
        return null;
    }
}
