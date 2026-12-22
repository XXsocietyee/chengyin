package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;

/**
 * 同场路线(TeamTrailServiceImpl)与队内大致位置(TeamAreaShareServiceImpl)共用的场内资格:
 * 已登录、这一场已付费、场次已开始未结束、作者没在主题配置里关掉 teamTrail。
 * 从 TeamTrailServiceImpl.eligibleTtl 原样抽出,判断次序不变。
 */
final class TeamEventEligibility {

    private TeamEventEligibility() {
    }

    /**
     * 还能用多少毫秒:不能用返回 0;有结束时间时为「结束时间 + afterEndMs - now」,没有结束时间返回 Long.MAX_VALUE。
     * 作者关掉时先执行 onAuthorOff(调用方删除本人已存的数据)再返回 0。
     */
    static long remainingMs(CmsActivityMapper activityMapper, CmsTopicMapper topicMapper, PlayTeamMapper playTeamMapper,
                            Long memberId, Long activityId, long afterEndMs, long now, Runnable onAuthorOff) {
        if (memberId == null || memberId <= 0L || activityId == null || activityId <= 0L) return 0L;
        CmsActivity activity = activityMapper.selectCmsActivityById(activityId);
        if (activity == null || (activity.getDelFlag() != null && !"0".equals(String.valueOf(activity.getDelFlag())))) return 0L;
        if (activity.getTopicId() == null) return 0L;
        CmsTopic topic = topicMapper.selectCmsTopicById(activity.getTopicId());
        if (topic == null) return 0L;
        if (!TeamTrailServiceImpl.authorAllows(topic.getPublishedThemeRuntimeConfigJson())) {
            if (onAuthorOff != null) onAuthorOff.run();
            return 0L;
        }
        if (activity.getStartDate() != null && now < activity.getStartDate().getTime()) return 0L;
        long left = Long.MAX_VALUE;
        if (activity.getEndDate() != null) {
            left = activity.getEndDate().getTime() + afterEndMs - now;
            if (left <= 0) return 0L;
        }
        if (playTeamMapper.hasPaidRegistration(memberId, 2, activityId) <= 0) return 0L;
        return left;
    }
}
