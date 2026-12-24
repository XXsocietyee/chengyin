package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayCrewOpen;
import com.chengyinhub.business.domain.PlayPresenceCandidate;
import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayCrewMapper;
import com.chengyinhub.business.mapper.PlayPresenceMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.impl.PlayPresenceRefCodec;
import com.chengyinhub.business.service.impl.PlayPresenceRules;
import com.chengyinhub.business.service.impl.PlayPresenceServiceImpl;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.StringUtils;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 一起玩·公开队伍:游戏频道页上能看到这个游戏里还有空位的免费队,点一下加入。合同见 docs/api/play-open-teams.md。
 *
 * <p>谁能看到哪支队:{@link PlayPresenceRules#team}(在场名单同一套判据,不另写一份)。列表读一次,加入时在
 * {@link PlayCrewService#joinListed} 的事务里、锁住队伍行之后再判一次。teamRef 与 personRef 同样做法
 * ({@link PlayPresenceRefCodec#teamRef}),不存任何东西;认 teamRef 时把这个游戏里公开的队重算一遍去对。
 */
@Service
public class PlayOpenTeamService {
    public static final int MAX_TEAMS = 20;
    /** 一次最多看这个游戏里最新的这么多支公开队(过滤后最多回 {@link #MAX_TEAMS})。 */
    public static final int CANDIDATE_LIMIT = 100;
    public static final String FRIEND = PlayPresenceRules.FRIEND;
    public static final String NONE = PlayPresenceRules.NONE;

    private final PlayCrewService crews;
    private final PlayCrewMapper rows;
    private final PlayTeamMapper teams;
    private final PlayPresenceMapper facts;
    private final PlayPresenceRefCodec refs;
    private final boolean teenAccessEnabled;
    private Clock clock = Clock.systemUTC();
    private int candidateLimit = CANDIDATE_LIMIT;

    public PlayOpenTeamService(PlayCrewService crews, PlayCrewMapper rows, PlayTeamMapper teams,
                               PlayPresenceMapper facts, PlayPresenceRefCodec refs,
                               @Value("${chengyin.age-policy.teen-access-enabled:false}") boolean teenAccessEnabled) {
        this.crews = crews;
        this.rows = rows;
        this.teams = teams;
        this.facts = facts;
        this.refs = refs;
        this.teenAccessEnabled = teenAccessEnabled;
    }

    /** 测试拨钟用(teamRef 的 10 分钟窗口)。 */
    void setClock(Clock clock) {
        this.clock = clock;
    }

    /** 测试用小上限。 */
    void setCandidateLimit(int limit) {
        this.candidateLimit = limit;
    }

    /** 建队。不带 scope、open=false 时原样走 {@link PlayCrewService#create(Long, UUID)}。 */
    public PlayCrewService.View create(Long member, UUID request, Object rawScope, Boolean open) {
        boolean wantOpen = Boolean.TRUE.equals(open);
        if (rawScope == null && !wantOpen) return crews.create(member, request);
        crews.requireOn();
        PlayPresenceScope scope = scope(rawScope);
        return crews.create(member, request, scope, wantOpen);
    }

    /** 这个游戏里公开、进行中、还有空位、我能看到的队,最多 20 支:有好友的在前,再按新到旧。 */
    @Transactional(readOnly = true, isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Map<String, Object> list(Long member, Object rawScope) {
        long viewer = requireMember(member);
        crews.requireOn();
        PlayPresenceScope scope = scope(rawScope);
        Date now = new Date(clock.millis());
        List<PlayCrewOpen> open = rows.openTeams(scope.getKind().name(), scope.getId(), city(scope), viewer, now,
                true, candidateLimit);
        List<Map<String, Object>> out = new ArrayList<>();
        if (open != null && !open.isEmpty()) {
            Map<Long, List<Long>> members = members(open.stream().map(PlayCrewOpen::getTeamId).toList());
            Map<Long, PlayPresenceCandidate> people = people(viewer, scope, members.values().stream()
                    .flatMap(List::stream).toList());
            PlayPresenceCandidate me = people.get(viewer);
            long window = PlayPresenceRefCodec.window(clock.millis());
            List<Map.Entry<Boolean, Map<String, Object>>> shown = new ArrayList<>();
            for (PlayCrewOpen team : open) {
                List<Long> ids = members.getOrDefault(team.getTeamId(), List.of());
                PlayPresenceRules.TeamSight sight = PlayPresenceRules.team(viewer, me,
                        ids.stream().map(people::get).toList(), today(), teenAccessEnabled);
                if (!sight.visible || ids.isEmpty() || ids.size() >= PlayCrewService.LIMIT) continue;
                List<Map<String, Object>> named = new ArrayList<>();
                for (PlayPresenceCandidate person : sight.named) {
                    Map<String, Object> one = new LinkedHashMap<>();
                    one.put("nickname", StringUtils.isBlank(person.getNickname())
                            ? PlayPresenceServiceImpl.NICKNAME_FALLBACK : person.getNickname());
                    one.put("avatar", StringUtils.isBlank(person.getAvatar()) ? null : person.getAvatar());
                    named.add(one);
                }
                Map<String, Object> entry = new LinkedHashMap<>();
                entry.put("teamRef", refs.teamRef(viewer, team.getTeamId(), scope.listKey(), window));
                entry.put("count", ids.size());
                entry.put("relation", sight.friend ? FRIEND : NONE);
                entry.put("members", named);
                shown.add(Map.entry(sight.friend, entry));
            }
            // 已按新到旧;稳定排序只把有好友的提前。
            shown.sort(Comparator.comparing((Map.Entry<Boolean, Map<String, Object>> e) -> !e.getKey()));
            for (var e : shown) {
                if (out.size() >= MAX_TEAMS) break;
                out.add(e.getValue());
            }
        }
        return Map.of("teams", out);
    }

    /**
     * 用列表里的 teamRef 加入。回答与错误码同 /crew/join。不公开了、结束了、teamRef 过期或不是给我的、我看不到的队:
     * 一律 CREW_GONE。
     */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public PlayCrewService.View joinOpen(Long member, Object rawScope, String teamRef) {
        long viewer = requireMember(member);
        crews.requireOn();
        PlayPresenceScope scope = scope(rawScope);
        if (StringUtils.isBlank(teamRef)) throw invalid();
        Long id = resolve(viewer, scope, teamRef.trim());
        if (id == null) throw gone();
        return crews.joinListed(viewer, id, scope.listKey(), ids -> {
            Map<Long, PlayPresenceCandidate> people = people(viewer, scope, ids);
            return PlayPresenceRules.team(viewer, people.get(viewer), ids.stream().map(people::get).toList(),
                    today(), teenAccessEnabled).visible;
        });
    }

    /** 队长移出一个人。personRef 是队长在这支队的游戏名单里拿到的那个(在场名单里队友那一栏)。 */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Map<String, Boolean> remove(Long member, Long teamId, String personRef) {
        long leader = requireMember(member);
        if (teamId == null || teamId <= 0 || StringUtils.isBlank(personRef)) throw invalid();
        // 先不加锁认人(拿到对方 id 才能按 id 升序锁两个账号);PlayCrewService.remove 锁住后全部重查。
        PlayTeam team = teams.selectPlayTeamById(teamId);
        if (!PlayCrewService.live(team) || !teamId.equals(team.getId()) || !crews.permits(team, leader)) throw gone();
        if (!Long.valueOf(leader).equals(team.getLeaderMemberId())) {
            throw new ServiceException("只有队长可以这样做", 403).setDetailMessage(PlayCrewService.NOT_LEADER);
        }
        PlayCrewOpen row = rows.openRow(teamId);
        if (row == null) throw gone();
        Long target = null;
        long now = clock.millis();
        long window = PlayPresenceRefCodec.window(now);
        String ref = personRef.trim();
        List<Long> ever = rows.everMemberIds(teamId);
        for (Long id : ever == null ? List.<Long>of() : ever) {
            if (id == null || id == leader) continue;
            if (refs.matches(ref, leader, id, row.listKey(), window)
                    || refs.matches(ref, leader, id, row.listKey(), window - 1)) {
                target = id;
                break;
            }
        }
        if (target == null) throw gone();
        return crews.remove(leader, teamId, target);
    }

    /**
     * 先在列表同一个查询(有空位、我没进过)里找,保证列表里的每支队都认得出;再看我现在的队(连点回自己的视图,
     * 不受上限影响);最后看更宽的集合(含满员),为了回 CREW_FULL。列表与宽集合都只在最新 candidateLimit 支里找。
     */
    private Long resolve(long viewer, PlayPresenceScope scope, String ref) {
        long now = clock.millis();
        Long mine = rows.currentTeam(viewer, new Date(now));
        for (boolean listing : new boolean[] { true, false }) {
            if (!listing && mine != null && refs.matchesTeam(ref, viewer, mine, scope.listKey(), now)) return mine;
            List<PlayCrewOpen> open = rows.openTeams(scope.getKind().name(), scope.getId(), city(scope), viewer,
                    new Date(now), listing, candidateLimit);
            for (PlayCrewOpen team : open == null ? List.<PlayCrewOpen>of() : open) {
                if (refs.matchesTeam(ref, viewer, team.getTeamId(), scope.listKey(), now)) return team.getTeamId();
            }
        }
        return null;
    }

    private Map<Long, List<Long>> members(List<Long> teamIds) {
        Map<Long, List<Long>> out = new HashMap<>();
        List<PlayTeamMember> found = rows.activeMembers(teamIds);
        for (PlayTeamMember m : found == null ? List.<PlayTeamMember>of() : found) {
            if (m.getTeamId() != null && m.getMemberId() != null)
                out.computeIfAbsent(m.getTeamId(), k -> new ArrayList<>()).add(m.getMemberId());
        }
        return out;
    }

    /** 一条 SQL:观看者 + 这些人相对观看者的拉黑 / 好友 / 年龄 / 账号状态(在场名单的 selectCandidates)。 */
    private Map<Long, PlayPresenceCandidate> people(long viewer, PlayPresenceScope scope, List<Long> ids) {
        Set<Long> all = new LinkedHashSet<>(ids);
        all.add(viewer);
        Map<Long, PlayPresenceCandidate> out = new HashMap<>();
        List<PlayPresenceCandidate> found = facts.selectCandidates(viewer, all, scope.getKind().name(), scope.getId(),
                null, LocalDate.now(clock.withZone(ZoneOffset.UTC)).toString());
        for (PlayPresenceCandidate row : found == null ? List.<PlayPresenceCandidate>of() : found) {
            if (row.getMemberId() != null) out.put(row.getMemberId(), row);
        }
        return out;
    }

    private LocalDate today() {
        return LocalDate.now(clock.withZone(ZoneOffset.UTC));
    }

    /** 与在场名单同一个 scope 对象。EVENT 不行:活动有自己的活动队,免费队不挂在活动上。主题必须还开着。 */
    private PlayPresenceScope scope(Object raw) {
        PlayPresenceScope scope = PlayPresenceScope.parse(raw);
        if (scope == null || scope.getKind() == PlayPresenceScope.Kind.EVENT) throw invalid();
        if (scope.getKind() == PlayPresenceScope.Kind.TOPIC && facts.countOpenTopic(scope.numericId()) <= 0)
            throw invalid();
        return scope;
    }

    private static String city(PlayPresenceScope scope) {
        return scope.getCity() == null ? "" : scope.getCity();
    }

    private static long requireMember(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
        return member;
    }

    private static ServiceException invalid() {
        return new ServiceException("请检查邀请码或队伍编号", 400).setDetailMessage(PlayCrewService.BAD_REQUEST);
    }

    private static ServiceException gone() {
        return new ServiceException("队伍不存在或已结束", 404).setDetailMessage(PlayCrewService.GONE);
    }
}
