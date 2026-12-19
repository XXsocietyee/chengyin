package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayArriveReading;
import com.chengyinhub.business.mapper.PlayArriveGuardLogMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Date;

/**
 * L05:把 /api/play/arrive 带定位的请求读数写入 play_arrive_reading(不落玩家原始坐标)。
 *
 * <p>只留痕、不判定。表不可用(迁移未落库、库抖动)时打 warn 日志并放行:留痕故障不能拦到达。
 */
@Component
public class ArriveLocationReadingRecorder
{
    private static final Logger logger = LoggerFactory.getLogger(ArriveLocationReadingRecorder.class);

    @Autowired
    private PlayArriveGuardLogMapper readingMapper;

    public void record(Long memberId, Long activityId, Long topicId, Long nodeId,
                       Double accuracyM, Long locationAtMillis, ArrivalClientSignals signals)
    {
        ArrivalClientSignals s = signals == null ? ArrivalClientSignals.NONE : signals;
        PlayArriveReading row = new PlayArriveReading();
        row.setMemberId(memberId);
        row.setActivityId(activityId);
        row.setTopicId(topicId);
        row.setNodeId(nodeId);
        row.setAccuracyM(accuracyM == null ? null : BigDecimal.valueOf(accuracyM));
        row.setLocationAt(locationAtMillis == null ? null : new Date(locationAtMillis));
        row.setIsSimulated(s.simulated() == null ? null : s.simulated() ? 1 : 0);
        row.setCoordSystem(s.coordSystem());
        row.setCreatedAt(new Date());
        try {
            readingMapper.insertReading(row);
        } catch (RuntimeException e) {
            logger.warn("arrive 定位读数留痕失败,放行 memberId={} nodeId={}", memberId, nodeId, e);
        }
    }
}
