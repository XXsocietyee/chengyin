package com.chengyinhub.business.service.impl;

import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.business.service.ISensorChallengeService;
import com.chengyinhub.business.service.IShopDayProofService;
import com.chengyinhub.business.service.support.SensorChallengePolicy;
import com.chengyinhub.common.constant.ValidationMethod;
import com.chengyinhub.system.service.ISysConfigService;

/**
 * vm=7 传感器上报是客户端自报、无设备证明的<b>未验证证据</b>。
 *
 * <p>sys_config {@value #CONFIG_TRUST_MODE}(键缺失或读取失败按 shadow):
 * <ul>
 *   <li>off:新完成一律拒绝,不评估第二信号;</li>
 *   <li>shadow(默认):结果同 off,但评估第二信号并打日志,供决定是否 enforce;</li>
 *   <li>enforce:有第二信号才接受为未验证完成(调用方只发 XP 与徽章),否则拒绝。</li>
 * </ul>
 * 第二信号 = 本站已有到店/扫码/到达事实,或本局已按定位开局(非 DESK 桌面开局)。
 */
@Service
public class SensorChallengeServiceImpl implements ISensorChallengeService
{
    public static final String CONFIG_TRUST_MODE = "play.sensor_result.trust.mode";
    static final String MISSING_PROOF = "传感器可信证明缺失，暂不能完成挑战";
    static final String SECOND_SIGNAL_REQUIRED = "请先到站或扫码确认，再完成传感器挑战";
    static final String SIGNAL_NODE_ARRIVAL = "NODE_ARRIVAL";
    static final String SIGNAL_RUN_START = "RUN_START";

    enum TrustMode { OFF, SHADOW, ENFORCE }

    private static final Logger logger = LoggerFactory.getLogger(SensorChallengeServiceImpl.class);

    @Autowired
    private IPlayerNodeProgressService playerNodeProgressService;

    @Autowired(required = false)
    private IShopDayProofService shopDayProofService;

    @Autowired(required = false)
    private ISysConfigService configService;

    @Override
    public String validateAndAcquire(Long memberId, Long activityId, CmsTopicNode node, CmsMemberTemplate template,
            String sensorType, Map<String, Object> payload)
    {
        if (template == null || template.getValidationMethod() == null
                || template.getValidationMethod() != ValidationMethod.APP_SENSOR) {
            return "该节点不是 App 传感器玩法";
        }

        try {
            SensorChallengePolicy.validateSubmissionAndFingerprint(sensorType, payload,
                    template.getSensorType(), template.getSensorConfig());
        } catch (IllegalArgumentException e) {
            return e.getMessage() == null ? "传感器数据无效" : e.getMessage();
        }

        try {
            if (alreadyCompleted(memberId, activityId, node)) return null;
            TrustMode mode = trustMode();
            if (mode == TrustMode.OFF) return MISSING_PROOF;
            String signal = secondSignal(memberId, activityId, node);
            if (mode == TrustMode.SHADOW) {
                logger.info("sensor-result 信任策略(shadow) wouldAccept={} signal={} memberId={} nodeId={}",
                        signal != null, signal, memberId, node.getId());
                return MISSING_PROOF;
            }
            return signal != null ? null : SECOND_SIGNAL_REQUIRED;
        } catch (Exception e) {
            return "上报服务暂不可用，请稍后重试";
        }
    }

    TrustMode trustMode()
    {
        if (configService == null) return TrustMode.SHADOW;
        try {
            String value = configService.selectConfigByKey(CONFIG_TRUST_MODE);
            if (value == null) return TrustMode.SHADOW;
            switch (value.trim().toLowerCase(Locale.ROOT)) {
                case "enforce": return TrustMode.ENFORCE;
                case "off": return TrustMode.OFF;
                default: return TrustMode.SHADOW;
            }
        } catch (RuntimeException e) {
            logger.error("sensor-result 信任策略开关读取失败,按 shadow 处理", e);
            return TrustMode.SHADOW;
        }
    }

    private String secondSignal(Long memberId, Long activityId, CmsTopicNode node)
    {
        if (shopDayProofService == null) return null;
        if (shopDayProofService.hasArrived(memberId, activityId, node.getId())) return SIGNAL_NODE_ARRIVAL;
        Long topicId = node.getTopicId();
        if (shopDayProofService.runStarted(memberId, activityId, topicId)
                && !shopDayProofService.deskRun(memberId, activityId, topicId)) return SIGNAL_RUN_START;
        return null;
    }

    private boolean alreadyCompleted(Long memberId, Long activityId, CmsTopicNode node)
    {
        PlayerNodeProgress probe = new PlayerNodeProgress();
        probe.setMemberId(memberId);
        probe.setActivityId(activityId);
        probe.setTopicId(node.getTopicId());
        probe.setNodeId(node.getId());
        List<PlayerNodeProgress> rows = playerNodeProgressService.selectPlayerNodeProgressList(probe);
        if (rows == null) return false;
        for (PlayerNodeProgress row : rows) {
            if (row != null && Integer.valueOf(1).equals(row.getStatus())) return true;
        }
        return false;
    }
}
