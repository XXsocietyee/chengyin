package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.common.utils.StringUtils;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Date;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * r17 #8 storyGrants → player_badge 桥。
 *
 * <p>作者在路线效果里写的 {@code GRANT_BADGE} 只进本局 state.storyGrants(TopicRouteEngine.applyStoryEffect)。
 * 本桥在路线状态 CAS 写入成功后、同一事务内,把台账里的 BADGE 项落成玩家持久徽章:
 * <ul>
 *   <li>徽章码 = {@code STORY_<作者代码>},来源类型 6(剧情),来源 id = 主题 id;</li>
 *   <li>幂等键 = 既有唯一键 uk_member_badge(member, badge_code, source_id),即「同一成员、同一主题来源、同一代码」只发一枚:
 *       重放、重复提交、同代码在多站重复发放都不会二记;不同成员各自独立;</li>
 *   <li>只写徽章快照,不发积分/券/XP(GRANT_XP 继续只留台账,另立项),不收回。</li>
 * </ul>
 * 路线状态 CAS 失败时整笔事务回滚,不会出现「徽章已发、进度没走」。
 */
@Service
public class StoryGrantBadgeBridge {
    public static final int SOURCE_TYPE_STORY = 6;
    public static final String CODE_PREFIX = "STORY_";
    private static final ObjectMapper JSON = new ObjectMapper();

    private final PlayerBadgeMapper badges;
    private final CmsTopicMapper topics;

    @Autowired
    public StoryGrantBadgeBridge(PlayerBadgeMapper badges, CmsTopicMapper topics) {
        this.badges = badges;
        this.topics = topics;
    }

    /** 台账里的 BADGE 代码(按出现顺序去重)。快路径:state 里没有 "BADGE: 键就不解析。 */
    static List<String> badgeCodes(String stateJson) {
        List<String> out = new ArrayList<>();
        if (stateJson == null || !stateJson.contains("\"BADGE:")) return out;
        JsonNode grants;
        try { grants = JSON.readTree(stateJson).path("storyGrants"); }
        catch (Exception unreadable) { return out; }
        if (!grants.isObject()) return out;
        Set<String> seen = new LinkedHashSet<>();
        for (Iterator<Map.Entry<String, JsonNode>> it = grants.fields(); it.hasNext(); ) {
            JsonNode grant = it.next().getValue();
            if (!"BADGE".equals(grant.path("kind").asText())) continue;
            String code = grant.path("code").asText("");
            // 与 StoryVocabulary.BADGE 同一格式;不合格的代码不落库(徽章码列 64 字符)。
            if (code.matches("^[a-z][a-z0-9_]{0,47}$")) seen.add(code);
        }
        out.addAll(seen);
        return out;
    }

    /**
     * 发放本局台账里尚未落库的剧情徽章。返回本次新发的徽章(重放 / 已有返回空)。
     * 必须在调用方事务内调用(与路线状态写入同一事务)。
     */
    public List<PlayerBadge> deliver(Long memberId, Long topicId, String stateJson, Date at) {
        List<PlayerBadge> granted = new ArrayList<>();
        if (memberId == null || memberId <= 0 || topicId == null || topicId <= 0) return granted;
        List<String> codes = badgeCodes(stateJson);
        if (codes.isEmpty()) return granted;
        String topicName = null;
        Date factTime = at == null ? new Date() : at;
        for (String code : codes) {
            String badgeCode = CODE_PREFIX + code;
            if (badges.selectOne(memberId, badgeCode, topicId) != null) continue;
            if (topicName == null) topicName = topicName(topicId);
            PlayerBadge badge = new PlayerBadge();
            badge.setMemberId(memberId);
            badge.setBadgeCode(badgeCode);
            badge.setBadgeName(topicName + " · " + code);
            badge.setSourceType(SOURCE_TYPE_STORY);
            badge.setSourceId(topicId);
            badge.setObtainTime(factTime);
            badge.setCreateTime(factTime);
            badge.setDelFlag(0);
            try {
                if (badges.insertPlayerBadge(badge) == 1) granted.add(badge);
            } catch (DuplicateKeyException concurrent) {
                // 并发同一 (member, code, topic):对方已发,本次即重放。
            }
        }
        return granted;
    }

    private String topicName(Long topicId) {
        CmsTopic topic = topics == null ? null : topics.selectCmsTopicById(topicId);
        return topic != null && StringUtils.isNotBlank(topic.getName()) ? topic.getName().trim() : "剧情徽章";
    }
}
