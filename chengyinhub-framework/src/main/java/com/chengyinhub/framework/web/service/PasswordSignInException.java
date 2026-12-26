package com.chengyinhub.framework.web.service;

/** 契约里的一种失败。只带错误码、可公开的提示和等待秒数，绝不带密码、验证码或哈希。 */
public class PasswordSignInException extends RuntimeException {
    private static final long serialVersionUID = 1L;

    private final PasswordSignInError error;
    private final long retryAfterSeconds;
    /** 下发的 errorCode;为 null 时就是 error.name()。只有发验证码时短信服务自己的拒绝原因会填它。 */
    private final String errorCode;

    PasswordSignInException(PasswordSignInError error) {
        this(error, error.getMessage(), 0L);
    }

    PasswordSignInException(PasswordSignInError error, String message, long retryAfterSeconds) {
        this(error, message, retryAfterSeconds, null);
    }

    PasswordSignInException(PasswordSignInError error, String message, long retryAfterSeconds, String errorCode) {
        super(message, null, false, false);
        this.error = error;
        this.retryAfterSeconds = retryAfterSeconds;
        this.errorCode = errorCode;
    }

    public PasswordSignInError getError() {
        return error;
    }

    /** 对外的 errorCode:默认是 {@link #getError()} 的名字。 */
    public String getErrorCode() {
        return errorCode == null ? error.name() : errorCode;
    }

    /** 仅 PASSWORD_LOCKED 大于 0。 */
    public long getRetryAfterSeconds() {
        return retryAfterSeconds;
    }
}
