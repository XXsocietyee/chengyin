package com.chengyinhub.common.core.domain;

import java.util.List;
import java.util.Map;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ErrorCode;
import com.chengyinhub.common.utils.LogCorrelation;

/**
 * 统一错误信封(K4-1224):在既有 {@code {code, msg, data?}} 上**只加字段**——
 * {@code errorCode}(机器码,见 {@link ErrorCode})、{@code message}(= msg 的别名)、
 * {@code requestId}(= X-Request-Id 响应头),校验失败再加 {@code fields}。
 *
 * <p>既有 {@code code}/{@code msg}/{@code data} 的取值一律不改,老客户端与小程序逐字兼容。</p>
 */
public final class ErrorEnvelope
{
    public static final String ERROR_CODE_TAG = "errorCode";
    public static final String MESSAGE_TAG = "message";
    public static final String REQUEST_ID_TAG = "requestId";
    public static final String FIELDS_TAG = "fields";
    public static final String RETRYABLE_TAG = "retryable";

    private ErrorEnvelope()
    {
    }

    /** 错误结果才装饰;成功/警告(200/601)原样返回。已有 errorCode 的(如短信专用码)保留不覆盖。 */
    public static AjaxResult decorate(AjaxResult result)
    {
        return decorate(result, null);
    }

    public static AjaxResult decorate(AjaxResult result, ErrorCode explicit)
    {
        if (result == null || !isError(result)) return result;
        Object existing = result.get(ERROR_CODE_TAG);
        ErrorCode code = ErrorCode.parse(existing);
        if (code == null) code = explicit != null ? explicit
                : classify(result.get(AjaxResult.CODE_TAG), result.get(AjaxResult.MSG_TAG));
        // 已有的 errorCode(含领域专用码如 SMS_RATE_LIMITED)保持原样,只在缺失时补。
        if (existing == null) result.put(ERROR_CODE_TAG, code.name());
        if (!result.containsKey(MESSAGE_TAG))
        {
            Object msg = result.get(AjaxResult.MSG_TAG);
            result.put(MESSAGE_TAG, msg == null ? code.defaultMessage() : msg);
        }
        if (!result.containsKey(REQUEST_ID_TAG))
        {
            String requestId = LogCorrelation.value(LogCorrelation.REQUEST_ID);
            if (!"-".equals(requestId)) result.put(REQUEST_ID_TAG, requestId);
        }
        if (code.retryable() && !result.containsKey(RETRYABLE_TAG)) result.put(RETRYABLE_TAG, Boolean.TRUE);
        return result;
    }

    public static AjaxResult validation(String message, List<Map<String, String>> fields)
    {
        return validation(HttpStatus.ERROR, message, fields);
    }

    /** 同上,但由调用方给数字 code(参数绑定失败回 400:进入方法体之前,客户端可判定为确定失败)。 */
    public static AjaxResult validation(int code, String message, List<Map<String, String>> fields)
    {
        AjaxResult result = AjaxResult.error(code, message);
        result.put(FIELDS_TAG, fields);
        return decorate(result, ErrorCode.VALIDATION_FAILED);
    }

    static boolean isError(AjaxResult result)
    {
        Object code = result.get(AjaxResult.CODE_TAG);
        if (!(code instanceof Number)) return false;
        int value = ((Number) code).intValue();
        return value != HttpStatus.SUCCESS && value != HttpStatus.WARN && (value < 200 || value >= 300);
    }

    /**
     * 历史调用点只给数字 code + 中文文案时的推断。数字码直接对应;笼统的 500 再按少量**稳定业务短语**
     * 细分(售罄/已报名/限流),否则视为业务拒绝或系统错误。
     */
    public static ErrorCode classify(Object rawCode, Object rawMsg)
    {
        int code = rawCode instanceof Number ? ((Number) rawCode).intValue() : HttpStatus.ERROR;
        String msg = rawMsg == null ? "" : String.valueOf(rawMsg);
        switch (code)
        {
            case HttpStatus.UNAUTHORIZED: return ErrorCode.AUTH_EXPIRED;
            case HttpStatus.FORBIDDEN: return ErrorCode.FORBIDDEN;
            case HttpStatus.NOT_FOUND: return ErrorCode.NOT_FOUND;
            case HttpStatus.BAD_METHOD: return ErrorCode.METHOD_NOT_ALLOWED;
            case 422:
            case HttpStatus.BAD_REQUEST: return ErrorCode.VALIDATION_FAILED;
            case 429: return ErrorCode.RATE_LIMITED;
            case 502:
            case 503:
            case 504: return ErrorCode.UPSTREAM_UNAVAILABLE;
            default: break;
        }
        ErrorCode phrase = byPhrase(msg);
        if (phrase != null) return phrase;
        if (code == HttpStatus.CONFLICT) return ErrorCode.CONFLICT;
        if (code == HttpStatus.ERROR && com.chengyinhub.common.utils.UserSafeMessage.GENERIC.equals(msg))
        {
            return ErrorCode.INTERNAL_ERROR;
        }
        return ErrorCode.BUSINESS_REJECTED;
    }

    private static ErrorCode byPhrase(String msg)
    {
        if (msg.isEmpty()) return null;
        if (msg.contains("售罄") || msg.contains("名额已满") || msg.contains("库存不足") || msg.contains("已抢完"))
        {
            return ErrorCode.SOLD_OUT;
        }
        if (msg.contains("已报名") || msg.contains("已注册") || msg.contains("已被注册") || msg.contains("已经注册"))
        {
            return ErrorCode.ALREADY_REGISTERED;
        }
        if (msg.contains("过于频繁")) return ErrorCode.RATE_LIMITED;
        if (msg.contains("登录状态已失效") || msg.contains("请先登录")) return ErrorCode.AUTH_EXPIRED;
        return null;
    }
}
