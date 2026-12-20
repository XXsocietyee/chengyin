package com.chengyinhub.business.service.passport;

import com.chengyinhub.common.core.domain.AjaxResult;

import java.util.Map;

/**
 * 护照 / 回顾接口的业务拒绝。errorCode 是给客户端分支用的稳定机器码(docs/api/passport.md),
 * message 只是展示文案。data 可带上下文(例如 TOO_FAR 的距离)。
 */
public class PassportException extends RuntimeException {
    private final String errorCode;
    private final transient Map<String, Object> data;

    public PassportException(String errorCode, String message) {
        this(errorCode, message, null);
    }

    public PassportException(String errorCode, String message, Map<String, Object> data) {
        super(message);
        this.errorCode = errorCode;
        this.data = data;
    }

    public String getErrorCode() { return errorCode; }

    public Map<String, Object> getData() { return data; }

    /** 统一错误包:{code:500,msg,errorCode[,data]}。 */
    public AjaxResult toResult() {
        AjaxResult result = AjaxResult.error(getMessage());
        result.put("errorCode", errorCode);
        if (data != null) result.put("data", data);
        return result;
    }
}
