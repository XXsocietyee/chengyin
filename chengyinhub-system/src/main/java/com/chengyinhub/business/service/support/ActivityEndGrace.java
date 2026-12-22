package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.system.service.ISysConfigService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;

import java.util.Date;
import java.util.List;

/**
 * r17 D8:活动 {@code end_date} 宽限期的读侧(判定见 {@link ActivityEndGracePolicy})。
 *
 * <p>sys_config {@value #CONFIG_KEY}:宽限分钟数,键缺失 = 0(默认关闭,业主执行 SQL 草稿后才开),夹在 [0, 120];0 = 关闭宽限(回到一刀切)。
 *
 * <p>「开局时间」只认服务端事实:本人本场的路线会话建局时间;没有路线会话的普通线性路线,
 * 取本人本场最早一条节点进度的时间。都没有 = 没开局,不给宽限。读失败一律按没开局处理
 * (回到原规则,不因宽限读侧故障放宽)。
 */
@Component
public class ActivityEndGrace {

    public static final String CONFIG_KEY = "play.activity.end_grace_minutes";

    private static final Logger log = LoggerFactory.getLogger(ActivityEndGrace.class);

    @Autowired(required = false)
    private ISysConfigService configService;

    @Autowired(required = false)
    private TopicRouteSessionMapper routeSessions;

    @Autowired(required = false)
    @Lazy
    private IPlayerNodeProgressService progress;

    public int graceMinutes() {
        if (configService == null) return ActivityEndGracePolicy.DEFAULT_MINUTES;
        try {
            return ActivityEndGracePolicy.clampMinutes(configService.selectConfigByKey(CONFIG_KEY));
        } catch (RuntimeException e) {
            log.warn("活动宽限配置读取失败,按关闭处理({} 分钟)", ActivityEndGracePolicy.DEFAULT_MINUTES, e);
            return ActivityEndGracePolicy.DEFAULT_MINUTES;
        }
    }

    /** 本人本场本局的开局时间;没开局或读不到 = null。 */
    public Date runStartedAt(Long memberId, Long activityId, Long topicId) {
        if (memberId == null || memberId <= 0 || activityId == null || activityId <= 0) return null;
        try {
            if (routeSessions != null && topicId != null) {
                TopicRouteSession session = routeSessions.selectCurrentByOwner(activityId, topicId, memberId);
                if (session != null && session.getCreateTime() != null
                        && Integer.valueOf(TopicRouteSession.STATUS_RUNNING).equals(session.getStatus())) {
                    return session.getCreateTime();
                }
                if (session != null) return null; // 本局已结束 / 已通关:没有要「继续」的局
            }
            if (progress != null) {
                PlayerNodeProgress probe = new PlayerNodeProgress();
                probe.setMemberId(memberId);
                probe.setActivityId(activityId);
                List<PlayerNodeProgress> rows = progress.selectPlayerNodeProgressList(probe);
                Date earliest = null;
                if (rows != null) for (PlayerNodeProgress row : rows) {
                    if (row == null || !memberId.equals(row.getMemberId())) continue;
                    Date at = row.getCheckinTime() != null ? row.getCheckinTime() : row.getCreateTime();
                    if (at != null && (earliest == null || at.before(earliest))) earliest = at;
                }
                return earliest;
            }
        } catch (RuntimeException e) {
            log.warn("活动宽限开局时间读取失败,按未开局处理 memberId={} activityId={}", memberId, activityId, e);
        }
        return null;
    }

    /** 本局可以玩到什么时候(活动无结束时间 = null)。 */
    public Date playUntil(CmsActivity activity, Long memberId, Long topicId) {
        if (activity == null || activity.getEndDate() == null) return null;
        int minutes = graceMinutes();
        if (minutes <= 0) return activity.getEndDate();
        return ActivityEndGracePolicy.playUntil(activity.getEndDate(),
                runStartedAt(memberId, activity.getId(), topicId != null ? topicId : activity.getTopicId()), minutes);
    }

    /** 活动已过结束时间但本局仍在宽限内 ⇒ true。未过结束时间返回 false(由原闸放行)。 */
    public boolean allowsAfterEnd(CmsActivity activity, Long memberId, Long topicId, Date now) {
        if (activity == null || activity.getEndDate() == null || now == null || now.before(activity.getEndDate())) return false;
        Date until = playUntil(activity, memberId, topicId);
        return until != null && now.before(until);
    }
}
