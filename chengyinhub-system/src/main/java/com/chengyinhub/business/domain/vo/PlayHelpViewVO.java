package com.chengyinhub.business.domain.vo;

import com.chengyinhub.business.service.support.PlayHelpUsagePolicy.LevelView;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;
import java.util.Map;

/**
 * GET /api/play/help 的回包:本局(原局)可用的帮助层级、每层免费/代价与不可用原因。
 *
 * <p>★ 不含任何提示正文、答案文本或答案表;内容只能由 POST /api/play/help/use 在获准使用后返回。
 * {@code enabled=false}(层级列表为空)表示该原局冻结配置里没有 {@code hintLadder},继续走既有
 * hint1/hint2 与揭示入口 —— BE-16「无阶梯配置即保持旧行为」。
 */
public record PlayHelpViewVO(
        long runId,
        long nodeId,
        boolean enabled,
        List<LevelView> layers,
        Integer remainingFreeUses,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        Map<String, Object> hintChallenge,
        /* r17 #10 提示梯 v2(只增不改,旧端忽略):阶梯版本、ANSWER 门槛、入口脉动阈值、找不到地方(方向,免费)。 */
        @JsonInclude(JsonInclude.Include.NON_NULL)
        Integer ladderVersion,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        Map<String, Object> answerGate,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        Map<String, Object> hintReady,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        Map<String, Object> direction) {

    public PlayHelpViewVO(long runId, long nodeId, boolean enabled, List<LevelView> layers,
            Integer remainingFreeUses, Map<String, Object> hintChallenge) {
        this(runId, nodeId, enabled, layers, remainingFreeUses, hintChallenge, null, null, null, null);
    }

    /**
     * {@code remainingFreeUses}:整局共享免费次数的剩余值(UG-06「本局剩余免费 N 次」),只读投影。
     * 旧局没有整局 N(逐层 freeQuota 老口径)时为 {@code null} —— 端上不显示计数器,不把未知当 0。
     */
    public PlayHelpViewVO(long runId, long nodeId, boolean enabled, List<LevelView> layers) {
        this(runId, nodeId, enabled, layers, null, null);
    }

    public PlayHelpViewVO(long runId, long nodeId, boolean enabled, List<LevelView> layers,
            Integer remainingFreeUses) {
        this(runId, nodeId, enabled, layers, remainingFreeUses, null);
    }
}
