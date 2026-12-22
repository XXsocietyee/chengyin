package com.chengyinhub.common.exception;

/**
 * 业务异常
 * 
 * @author ruoyi
 */
public final class ServiceException extends RuntimeException
{
    private static final long serialVersionUID = 1L;

    /**
     * 错误码
     */
    private Integer code;

    /**
     * 错误提示
     */
    private String message;

    /**
     * 错误明细，内部调试错误
     *
     * 和 {@link CommonResult#getDetailMessage()} 一致的设计
     */
    private String detailMessage;

    /**
     * 随错误一起下发的当前世界(R14-R18 回执化):冲突时让客户端免再一次 GET 就能重同步。
     * 与 {@link com.chengyinhub.common.core.domain.AjaxResult#DATA_TAG} 同键输出,普通业务错误为 null。
     */
    private Object data;

    /**
     * 空构造方法，避免反序列化问题
     */
    public ServiceException()
    {
    }

    public ServiceException(String message)
    {
        this.message = message;
    }

    public ServiceException(String message, Integer code)
    {
        this.message = message;
        this.code = code;
    }

    /**
     * 可选机器错误码(K4-1224)。只加字段:数字 code 与文案保持原样,全局异常处理器把它下发为 errorCode。
     */
    private ErrorCode errorCode;

    public ErrorCode getErrorCode()
    {
        return errorCode;
    }

    public ServiceException withErrorCode(ErrorCode errorCode)
    {
        this.errorCode = errorCode;
        return this;
    }

    public String getDetailMessage()
    {
        return detailMessage;
    }

    public Object getData()
    {
        return data;
    }

    public ServiceException setData(Object data)
    {
        this.data = data;
        return this;
    }

    @Override
    public String getMessage()
    {
        return message;
    }

    public Integer getCode()
    {
        return code;
    }

    public ServiceException setMessage(String message)
    {
        this.message = message;
        return this;
    }

    public ServiceException setDetailMessage(String detailMessage)
    {
        this.detailMessage = detailMessage;
        return this;
    }
}