package com.chengyinhub.business.accountlink;

/** 账号关联结论；失败项的 errorCode 是接口契约（docs/api/account-link.md），同一原因不换值。 */
public enum AccountLinkOutcome {
    LINKED(null, "手机号已绑定"),
    JOINED(null, "账号已合并"),
    ALREADY_LINKED(null, "该手机号已绑定当前账号"),
    DISABLED("ACCOUNT_LINK_DISABLED", "功能暂未开放"),
    PHONE_INVALID("ACCOUNT_LINK_PHONE_INVALID", "手机号格式不正确"),
    CODE_INVALID("ACCOUNT_LINK_CODE_INVALID", "验证码错误或已过期"),
    CONFIRM_REQUIRED("ACCOUNT_LINK_CONFIRM_REQUIRED", "该手机号已有账号，确认后可合并为一个账号"),
    TICKET_INVALID("ACCOUNT_LINK_TICKET_INVALID", "确认已过期，请重新验证手机号"),
    REVIEW_REQUIRED("ACCOUNT_LINK_REVIEW_REQUIRED", "两个账号都有数据，请联系客服处理"),
    IDENTIFIER_CONFLICT("ACCOUNT_LINK_IDENTIFIER_CONFLICT", "账号已绑定其他登录方式，请联系客服处理"),
    ACCOUNT_UNAVAILABLE("ACCOUNT_LINK_ACCOUNT_UNAVAILABLE", "账号当前不可用，请联系客服处理"),
    BUSY("ACCOUNT_LINK_BUSY", "操作正在处理，请稍后重试");

    private final String errorCode;
    private final String message;

    AccountLinkOutcome(String errorCode, String message) {
        this.errorCode = errorCode;
        this.message = message;
    }

    public String getErrorCode() { return errorCode; }
    public String getMessage() { return message; }
}
