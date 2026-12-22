package com.chengyinhub.framework.web.service;

/** 契约里的一种失败。只带错误码、可公开的提示和等待秒数，绝不带密码、验证码或哈希。 */
public class PasswordSignInException extends RuntimeException {
    private static final long serialVersionUID = 1L;

    private final PasswordSignInError error;
    private final long retryAfterSeconds;

    PasswordSignInException(PasswordSignInError error) {
        this(error, error.getMessage(), 0L);
    }

    PasswordSignInException(PasswordSignInError error, String message, long retryAfterSeconds) {
        super(message, null, false, false);
        this.error = error;
        this.retryAfterSeconds = retryAfterSeconds;
    }

    public PasswordSignInError getError() {
        return error;
    }

    /** 仅 PASSWORD_LOCKED 大于 0。 */
    public long getRetryAfterSeconds() {
        return retryAfterSeconds;
    }
}
