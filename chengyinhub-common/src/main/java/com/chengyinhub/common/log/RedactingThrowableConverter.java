package com.chengyinhub.common.log;

import ch.qos.logback.classic.pattern.ThrowableProxyConverter;
import ch.qos.logback.classic.spi.IThrowableProxy;

/**
 * logback {@code %redactedEx}:堆栈照常输出,但异常消息里的手机号/令牌/坐标经 {@link LogRedactor} 脱敏。
 * pattern 里显式写了它,logback 就不再自动追加未脱敏的 {@code %ex}。
 */
public class RedactingThrowableConverter extends ThrowableProxyConverter
{
    @Override
    protected String throwableProxyToString(IThrowableProxy tp)
    {
        try
        {
            return LogRedactor.redact(super.throwableProxyToString(tp));
        }
        catch (RuntimeException e)
        {
            return "[throwable redaction failed] " + tp.getClassName() + "\n";
        }
    }
}
