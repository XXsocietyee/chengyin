package com.chengyinhub.business.service;

import com.chengyinhub.business.service.support.reactive.ReactiveLineRequest;

import java.util.Map;

/**
 * 反应式内容系统(RCS)对外的唯一服务入口:NPC、陪伴、提示框架、答错回复、终章、分享文案都问这里。
 * 合同见 docs/design/reactive-content-api.md。
 *
 * <p>已经持有本局 state 并要在自己的 CAS 里提交的运行期(提示 / 答错回复),不要调这个方法,
 * 改用纯函数 {@code ReactiveLineEngine.select} + {@code commit},与回执同一次 {@code updateStateCas}。
 */
public interface IReactiveLineService {

    /**
     * 选一句话。本主题没有该 concept×channel 的规则、或没有一条命中时返回 null,调用方保留自己原来的文案。
     * 返回的 map 就是下发给客户端的 {@code reactiveLine} 形状:text / speaker? / channel / concept / ruleId / lineId / voice? / remembered。
     */
    Map<String, Object> query(ReactiveLineRequest request);

    /** 该主题(按本人当前局的冻结快照,没有局时读主题实时配置)有没有这个出口的规则。 */
    boolean hasRules(Long memberId, Long activityId, Long topicId, String concept, String channel);
}
