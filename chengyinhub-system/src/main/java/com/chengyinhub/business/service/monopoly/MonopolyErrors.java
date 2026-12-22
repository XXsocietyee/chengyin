package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.common.exception.ServiceException;

/**
 * 城市大富翁错误:HTTP 风格 code + 稳定 errorCode(客户端按 errorCode 分支,文案可改)。
 * 全部错误码见 docs/city-monopoly/API.md。
 */
public final class MonopolyErrors
{
    private MonopolyErrors()
    {
    }

    public static ServiceException of(int code, String errorCode, String message)
    {
        return new ServiceException(message, code).setDetailMessage(errorCode);
    }

    public static ServiceException bad(String errorCode, String message)
    {
        return of(400, errorCode, message);
    }

    public static ServiceException forbidden(String errorCode, String message)
    {
        return of(403, errorCode, message);
    }

    public static ServiceException notFound(String errorCode, String message)
    {
        return of(404, errorCode, message);
    }

    public static ServiceException conflict(String errorCode, String message)
    {
        return of(409, errorCode, message);
    }
}
