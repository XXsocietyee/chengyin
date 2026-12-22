package com.chengyinhub.business.accountlink;

/** memberId 仅在 LINKED / JOINED 时有值，表示应重新签发登录的账号；linkTicket 仅在短信验证后的待确认结果里有值。 */
public record AccountLinkResult(AccountLinkOutcome outcome, Long memberId, String linkTicket) {
    static AccountLinkResult of(AccountLinkOutcome outcome) {
        return new AccountLinkResult(outcome, null, null);
    }
}
