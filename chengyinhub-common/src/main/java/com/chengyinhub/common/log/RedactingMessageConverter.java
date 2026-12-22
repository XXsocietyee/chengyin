package com.chengyinhub.common.log;

import ch.qos.logback.classic.pattern.MessageConverter;
import ch.qos.logback.classic.spi.ILoggingEvent;

/**
 * logback {@code %redactedMsg}:与 {@code %msg} 相同,但输出前经 {@link LogRedactor} 脱敏。
 * 在 logback.xml 用 {@code <conversionRule conversionWord="redactedMsg" converterClass="..."/>} 注册。
 */
public class RedactingMessageConverter extends MessageConverter
{
    @Override
    public String convert(ILoggingEvent event)
    {
        try
        {
            return LogRedactor.redact(super.convert(event));
        }
        catch (RuntimeException e)
        {
            // 脱敏失败不能吞掉日志,也不能回退到原文:只留下事件已发生的事实。
            return "[log message redaction failed]";
        }
    }
}
