package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.common.utils.StringUtils;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * r17 #8 storyGrants → player_badge 桥。
 *
 * <p>作者在路线效果里写的 {@code GRANT_BADGE} 只进本局 state.storyGrants(TopicRouteEngine.applyStoryEffect)。
 * 本桥在路线状态 CAS 写入<b>之前</b>、同一事务内,把台账里<b>尚未落库</b>的 BADGE 项落成玩家持久徽章:
 * <ul>
 *   <li>徽章码 = {@code STORY_<作者代码>},来源类型 6(剧情),来源 id = 主题 id;幂等靠既有唯一键
 *       uk_member_badge(member, badge_code, source_id),撞键视为重放;</li>
 *   <li>徽章名给玩家看,不露代码:「主题名 · 发放站名」(作者没有为徽章配名字字段;站名取不到时用「主题名 · 剧情徽章」);</li>
 *   <li>组队:本局属于某场活动且本人在该场的有效队伍里 ⇒ 队伍里每个有效成员各发一枚(不只发给本局归属人);</li>
 *   <li>落库成功的台账项就地标 {@code "saved":true} 并随这次 CAS 一起写回,以后的写入看到标记即跳过 ——
 *       平时的每次路线写入零查库(round-2:原来每次写入每个代码一次 selectOne);</li>
 *   <li>任何一枚徽章写失败只记日志,不抛、不影响站点写入(round-2:原来非撞键异常会把整笔站点写入回滚);
 *       失败的项不标 saved,下一次路线写入自动补发;</li>
 *   <li>CAS 失败调用方抛 409,整笔事务(含本次插入)回滚,不会「徽章已发、进度没走」。</li>
 * </ul>
 * 只写徽章快照,不发积分/券/XP(GRANT_XP 继续只留台账,另立项),不收回。
 */
@Service
public class StoryGrantBadgeBridge {
    private static final Logger log = LoggerFactory.getLogger(StoryGrantBadgeBridge.class);
    public static final int SOURCE_TYPE_STORY = 6;
    public static final String CODE_PREFIX = "STORY_";
    static final String SAVED = "saved";
    private static final ObjectMapper JSON = new ObjectMapper();

    private final PlayerBadgeMapper badges;
    private final CmsTopicMapper topics;
    @Autowired(required = false)
    private CmsTopicNodeMapper nodes;
    @Autowired(required = false)
    private PlayTeamMapper teams;

    @Autowired
    public StoryGrantBadgeBridge(PlayerBadgeMapper badges, CmsTopicMapper topics) {
        this.badges = badges;
        this.topics = topics;
    }

    StoryGrantBadgeBridge(PlayerBadgeMapper badges, CmsTopicMapper topics, CmsTopicNodeMapper nodes, PlayTeamMapper teams) {
        this(badges, topics);
        this.nodes = nodes;
        this.teams = teams;
    }

    /** 台账里尚未落库的 BADGE 代码(按出现顺序去重)→ 首次发放的站 id。快路径:state 里没有 "BADGE: 键就不解析。 */
    static Map<String, String> pendingCodes(JsonNode grants) {
        Map<String, String> out = new LinkedHashMap<>();
        if (grants == null || !grants.isObject()) return out;
        for (Iterator<Map.Entry<String, JsonNode>> it = grants.fields(); it.hasNext(); ) {
            JsonNode grant = it.next().getValue();
            if (!"BADGE".equals(grant.path("kind").asText()) || grant.path(SAVED).asBoolean(false)) continue;
            String code = grant.path("code").asText("");
            // 与 StoryVocabulary.BADGE 同一格式;不合格的代码不落库(徽章码列 64 字符)。
            if (code.matches("^[a-z][a-z0-9_]{0,47}$")) out.putIfAbsent(code, grant.path("node").asText(""));
        }
        return out;
    }

    /** 台账里的 BADGE 代码(不论是否已落库,按出现顺序去重)。 */
    static List<String> badgeCodes(String stateJson) {
        List<String> out = new ArrayList<>();
        JsonNode grants = grants(stateJson);
        if (grants == null) return out;
        Set<String> seen = new LinkedHashSet<>();
        for (Iterator<JsonNode> it = grants.elements(); it.hasNext(); ) {
            JsonNode grant = it.next();
            String code = grant.path("code").asText("");
            if ("BADGE".equals(grant.path("kind").asText()) && code.matches("^[a-z][a-z0-9_]{0,47}$")) seen.add(code);
        }
        out.addAll(seen);
        return out;
    }

    private static JsonNode grants(String stateJson) {
        if (stateJson == null || !stateJson.contains("\"BADGE:")) return null;
        try {
            JsonNode grants = JSON.readTree(stateJson).path("storyGrants");
            return grants.isObject() ? grants : null;
        } catch (Exception unreadable) {
            return null;
        }
    }

    /**
     * 写入前调用:发放本局台账里未落库的剧情徽章,并把成功的台账项标 saved 写回返回的 state。
     * 永不抛异常;没有待发项时原样返回 stateJson(不重新序列化、不查库)。
     *
     * @return 应写入的 stateJson(可能带新的 saved 标记)
     */
    public String deliverBeforeWrite(Long memberId, Long activityId, Long topicId, String stateJson, Date at) {
        return deliverBeforeWrite(memberId, activityId, topicId, stateJson, at, null);
    }

    String deliverBeforeWrite(Long memberId, Long activityId, Long topicId, String stateJson, Date at, List<PlayerBadge> granted) {
        if (memberId == null || memberId <= 0 || topicId == null || topicId <= 0) return stateJson;
        try {
            if (stateJson == null || !stateJson.contains("\"BADGE:")) return stateJson;
            JsonNode root = JSON.readTree(stateJson);
            JsonNode grantsNode = root.path("storyGrants");
            Map<String, String> pending = pendingCodes(grantsNode);
            if (pending.isEmpty()) return stateJson;
            List<Long> recipients = recipients(memberId, activityId);
            Date factTime = at == null ? new Date() : at;
            String topicName = topicName(topicId);
            Map<String, String> nodeNames = new HashMap<>();
            Set<String> saved = new LinkedHashSet<>();
            for (Map.Entry<String, String> entry : pending.entrySet()) {
                String code = entry.getKey();
                String station = nodeNames.computeIfAbsent(entry.getValue(), n -> nodeName(n, topicId));
                String name = topicName.equals(station) ? station : topicName + " · " + station;
                boolean all = true;
                for (Long recipient : recipients) all &= insert(recipient, code, topicId, name, factTime, granted);
                if (all) saved.add(code);
            }
            if (saved.isEmpty()) return stateJson;
            for (Iterator<JsonNode> it = grantsNode.elements(); it.hasNext(); ) {
                JsonNode grant = it.next();
                if (grant instanceof ObjectNode && "BADGE".equals(grant.path("kind").asText())
                        && saved.contains(grant.path("code").asText(""))) ((ObjectNode) grant).put(SAVED, true);
            }
            return JSON.writeValueAsString(root);
        } catch (Exception e) {
            log.warn("剧情徽章发放跳过(不影响路线写入) topic={}", topicId, e);
            return stateJson;
        }
    }

    /** true = 已有(撞键重放)或新插入;false = 写失败,留待下次补发。 */
    private boolean insert(Long memberId, String code, Long topicId, String name, Date at, List<PlayerBadge> granted) {
        PlayerBadge badge = new PlayerBadge();
        badge.setMemberId(memberId);
        badge.setBadgeCode(CODE_PREFIX + code);
        badge.setBadgeName(name);
        badge.setSourceType(SOURCE_TYPE_STORY);
        badge.setSourceId(topicId);
        badge.setObtainTime(at);
        badge.setCreateTime(at);
        badge.setDelFlag(0);
        try {
            if (badges.insertPlayerBadge(badge) == 1 && granted != null) granted.add(badge);
            return true;
        } catch (DuplicateKeyException replay) {
            return true; // 唯一键 uk_member_badge:已发过(重放 / 并发),不二发。
        } catch (RuntimeException e) {
            log.warn("剧情徽章写入失败,下次路线写入补发 topic={} code={}", topicId, code, e);
            return false;
        }
    }

    /** 本人 + 本场有效队伍里的其他有效成员。查不到队伍 / 非活动场次 = 只发本人。 */
    List<Long> recipients(Long memberId, Long activityId) {
        Set<Long> out = new LinkedHashSet<>(Collections.singletonList(memberId));
        if (teams == null || activityId == null || activityId <= 0) return new ArrayList<>(out);
        try {
            List<PlayTeam> mine = teams.selectMyTeams(memberId);
            if (mine != null) for (PlayTeam team : mine) {
                if (!Integer.valueOf(2).equals(team.getOwnerType()) || !activityId.equals(team.getOwnerId())
                        || team.getStatus() == null || team.getStatus() > PlayTeam.STATUS_STARTED) continue;
                if (teams.selectActiveMember(team.getId(), memberId) == null) continue;
                List<PlayTeamMember> members = teams.selectActiveMembers(team.getId());
                if (members != null) for (PlayTeamMember m : members) {
                    if (m != null && m.getMemberId() != null && m.getMemberId() > 0) out.add(m.getMemberId());
                }
            }
        } catch (RuntimeException e) {
            log.warn("剧情徽章队伍成员读取失败,只发本人 activity={}", activityId, e);
        }
        return new ArrayList<>(out);
    }

    private String topicName(Long topicId) {
        try {
            CmsTopic topic = topics == null ? null : topics.selectCmsTopicById(topicId);
            if (topic != null && StringUtils.isNotBlank(topic.getName())) return topic.getName().trim();
        } catch (RuntimeException ignored) {
            // 名字只是展示,读不到用兜底。
        }
        return "剧情徽章";
    }

    private String nodeName(String node, Long topicId) {
        try {
            if (nodes != null && node != null && node.matches("^\\d{1,18}$")) {
                CmsTopicNode n = nodes.selectCmsTopicNodeById(Long.valueOf(node));
                if (n != null && topicId.equals(n.getTopicId()) && StringUtils.isNotBlank(n.getName())) return n.getName().trim();
            }
        } catch (RuntimeException ignored) {
            // 同上。
        }
        return "剧情徽章";
    }
}
