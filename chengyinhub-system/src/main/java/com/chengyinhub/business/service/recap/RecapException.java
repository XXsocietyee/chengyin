package com.chengyinhub.business.service.recap;

import com.chengyinhub.common.core.domain.AjaxResult;

import java.util.Map;

/** 回顾接口的业务拒绝:errorCode 是客户端分支用的稳定机器码(docs/api/recap.md),message 只是展示文案。 */
public class RecapException extends RuntimeException {
    private final String errorCode;
    private final transient Map<String, Object> data;

    public RecapException(String errorCode, String message) {
        this(errorCode, message, null);
    }

    public RecapException(String errorCode, String message, Map<String, Object> data) {
        super(message);
        this.errorCode = errorCode;
        this.data = data;
    }

    public String getErrorCode() { return errorCode; }

    public Map<String, Object> getData() { return data; }

    public AjaxResult toResult() {
        AjaxResult result = AjaxResult.error(getMessage());
        result.put("errorCode", errorCode);
        if (data != null) result.put("data", data);
        return result;
    }
}
