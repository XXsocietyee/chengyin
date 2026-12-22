package com.chengyinhub.framework.web.service;

/** 名称就是对外的 errorCode，见 docs/api/password-sign-in.md；改名等于改契约。 */
public enum PasswordSignInError {
    PASSWORD_SIGN_IN_DISABLED("密码登录暂未开放"),
    PASSWORD_INCORRECT("手机号或密码错误"),
    PASSWORD_LOCKED("尝试次数过多，请稍后再试"),
    PASSWORD_SIGN_IN_UNAVAILABLE("暂时无法使用密码登录，请稍后重试或使用验证码登录"),
    ACCOUNT_FROZEN("账号已被冻结"),
    ACCOUNT_DELETED("账号已删除"),
    PASSWORD_PHONE_REQUIRED("请先绑定手机号"),
    SMS_NOT_SENT("验证码发送失败"),
    SMS_CODE_INCORRECT("验证码错误或已过期"),
    PASSWORD_INVALID("密码需为 8 到 64 个字符，且不能是手机号、重复字符或常见密码");

    private final String message;

    PasswordSignInError(String message) {
        this.message = message;
    }

    public String getMessage() {
        return message;
    }
}
