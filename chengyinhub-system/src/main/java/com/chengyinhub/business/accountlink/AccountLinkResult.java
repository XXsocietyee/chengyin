package com.chengyinhub.business.accountlink;

/** memberId 仅在 LINKED / JOINED 时有值，表示应重新签发登录的账号；linkTicket 仅在短信验证后的待确认结果里有值。 */
public record AccountLinkResult(AccountLinkOutcome outcome, Long memberId, String linkTicket, Review review) {
    /** 两边都有内容时的客服申请：NEEDS_SMS 还没用短信证明号码，OPEN 已有未结申请。 */
    public enum Review { NONE, NEEDS_SMS, OPEN }

    public AccountLinkResult(AccountLinkOutcome outcome, Long memberId, String linkTicket) {
        this(outcome, memberId, linkTicket, Review.NONE);
    }

    static AccountLinkResult of(AccountLinkOutcome outcome) {
        return new AccountLinkResult(outcome, null, null);
    }
}
