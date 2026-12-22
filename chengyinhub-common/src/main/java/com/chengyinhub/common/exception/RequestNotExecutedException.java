package com.chengyinhub.common.exception;

/**
 * r17 L23 / c7-P2-2:请求在进入方法体之前就被挡下(限流命中 / 限流依赖的 Redis 不可用),
 * 可证明没有产生任何业务副作用。全局处理器按 {@link #getCode()} 回 429/503,并带
 * {@code intentNotExecuted=true},客户端可让玩家安全地再点一次,不再把整屏锁成「结果待确认」。
 */
public class RequestNotExecutedException extends RuntimeException {
    private static final long serialVersionUID = 1L;
    public static final int TOO_MANY_REQUESTS = 429;
    public static final int UNAVAILABLE = 503;

    private final int code;
    private final String errorCode;

    public RequestNotExecutedException(String message, int code, String errorCode, Throwable cause) {
        super(message, cause);
        this.code = code;
        this.errorCode = errorCode;
    }

    public int getCode() { return code; }

    public String getErrorCode() { return errorCode; }
}
