package com.chengyinhub.business.service;

import com.chengyinhub.business.service.support.TrustedPublisherPolicy;

/**
 * 可信发布者:公司自己的发布账号在手机上把收费自玩城市定向直接推到开售,不再等后台两道人工审核。
 *
 * <p>名单为空(默认)时两个方法都立刻返回 {@link Outcome#off()},不读库、不写库,行为与没有本功能完全一致。
 * 每个方法自成一个事务:失败整体回滚,审核单保持待审,原人工流程照常可走。
 */
public interface ITrustedPublisherService {

    /** 名单是否非空。 */
    boolean isEnabled();

    /**
     * 发布成功之后:条件全部成立时一步到位 —— 立项审核通过 → 开售审核(以已存自玩价自动提交)通过 → 开售。
     * 开售这一步被拒时整笔回滚并抛出,主题停在立项待审,立项单留给后台人工。
     */
    Outcome afterPublish(Long topicId, Long actorMemberId);

    /** 确认终价、开售审核已提交之后:条件全部成立时通过开售审核并开售(finalizeForSale)。与发布后同一个开售入口。 */
    Outcome afterPriceConfirm(Long topicId, Long actorMemberId);

    /**
     * 同一终价请求重发(双击 / 第二台设备 / 回包丢失):主题已由本人经可信发布开售、且请求的自玩价与在售价相同
     * ⇒ true,调用方回与首次相同的结果,不再走锁价。只读,不加锁。
     */
    boolean isTrustedSaleReplay(Long topicId, Long actorMemberId, java.math.BigDecimal selfPrice);

    /** 该主题最新一张 bizType 审核单是否已由本人经可信发布通过(发布请求重放时回同样的回执用)。只读。 */
    boolean approvedByTrustedPublisher(Long topicId, Long actorMemberId, String bizType);

    final class Outcome {
        /** 本次是否自动通过了一张审核单。 */
        private final boolean approved;
        /** 被哪条条件挡住(人工审核);approved 或功能关闭 / 无待审单时为 null。 */
        private final TrustedPublisherPolicy.Denial denial;
        private final Long taskId;

        private Outcome(boolean approved, TrustedPublisherPolicy.Denial denial, Long taskId) {
            this.approved = approved;
            this.denial = denial;
            this.taskId = taskId;
        }

        public static Outcome off() { return new Outcome(false, TrustedPublisherPolicy.Denial.FEATURE_OFF, null); }
        public static Outcome nothingPending() { return new Outcome(false, null, null); }
        public static Outcome manual(TrustedPublisherPolicy.Denial denial, Long taskId) { return new Outcome(false, denial, taskId); }
        public static Outcome approved(Long taskId) { return new Outcome(true, null, taskId); }

        public boolean isApproved() { return approved; }
        public TrustedPublisherPolicy.Denial getDenial() { return denial; }
        public Long getTaskId() { return taskId; }
    }
}
