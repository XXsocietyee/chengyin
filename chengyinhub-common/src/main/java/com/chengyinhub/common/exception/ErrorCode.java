package com.chengyinhub.common.exception;

/**
 * 稳定的机器错误码(wave-1224 K4)。随错误响应以 {@code errorCode} 字段下发,客户端按它分支,
 * 不再解析中文文案。数字 {@code code} 字段保持原有取值不变(向后兼容),这里的 {@link #status}
 * 只是该机器码对应的 HTTP 语义,供新接口与文档使用。
 *
 * <p>枚举名即线上取值,只增不改;改名/删除会打断已发布客户端。完整合同见
 * {@code docs/contracts/error-envelope-1224.md}。</p>
 */
public enum ErrorCode
{
    /** 登录态缺失/过期/被吊销:客户端清会话并回登录页。 */
    AUTH_EXPIRED(401, false, "登录状态已失效，请重新登录"),
    /** 已登录但无权操作该对象。 */
    FORBIDDEN(403, false, "没有权限，请联系管理员授权"),
    /** 路由或业务对象不存在。 */
    NOT_FOUND(404, false, "请求的内容不存在"),
    /** 请求方法不被该路由支持。 */
    METHOD_NOT_ALLOWED(405, false, "请求方式不支持"),
    /** 参数校验失败;响应附 {@code fields:[{field,message}]}。 */
    VALIDATION_FAILED(400, false, "请求参数有误"),
    /** 状态冲突(版本过期、重复提交、状态机不允许)。 */
    CONFLICT(409, false, "当前状态已变化，请刷新后重试"),
    /** 已报名/已注册/已存在。 */
    ALREADY_REGISTERED(409, false, "已经报名或注册过了"),
    /** 名额/库存已售罄。 */
    SOLD_OUT(409, false, "已售罄"),
    /** 同一幂等键被用于不同的请求体。 */
    IDEMPOTENCY_KEY_REUSED(422, false, "同一请求标识不能用于不同的内容"),
    /** 同一幂等键的首个请求仍在处理中。 */
    IDEMPOTENCY_IN_PROGRESS(409, true, "请求正在处理中，请稍候"),
    /** 被限流。 */
    RATE_LIMITED(429, true, "访问过于频繁，请稍候再试"),
    /** 数据库/缓存/OSS/第三方暂时不可用或超时,可稍后重试。 */
    UPSTREAM_UNAVAILABLE(503, true, "服务暂时不可用，请稍后重试"),
    /** 业务规则拒绝(文案可直接展示)。 */
    BUSINESS_REJECTED(400, false, "操作未能完成"),
    /** 未预期的服务端错误。 */
    INTERNAL_ERROR(500, true, "系统繁忙，请稍后重试"),
    /** 报名单已保存,但其后的确认/支付准备未完成;响应附 {@code data.registrationId},同一 requestId 再发可续上。 */
    REGISTRATION_SAVED_UNCONFIRMED(500, true, "报名已保存，结果待确认，请稍后重试");

    private final int status;
    private final boolean retryable;
    private final String defaultMessage;

    ErrorCode(int status, boolean retryable, String defaultMessage)
    {
        this.status = status;
        this.retryable = retryable;
        this.defaultMessage = defaultMessage;
    }

    public int status()
    {
        return status;
    }

    public boolean retryable()
    {
        return retryable;
    }

    public String defaultMessage()
    {
        return defaultMessage;
    }

    /** 仅接受已知取值;未知/空返回 null(不抛),便于读取外部或历史数据。 */
    public static ErrorCode parse(Object raw)
    {
        if (raw instanceof ErrorCode) return (ErrorCode) raw;
        if (raw == null) return null;
        try
        {
            return ErrorCode.valueOf(String.valueOf(raw));
        }
        catch (IllegalArgumentException e)
        {
            return null;
        }
    }
}
