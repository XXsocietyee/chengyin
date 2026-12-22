package com.chengyinhub.business.service.monopoly;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;

/**
 * 城市大富翁服务端时钟(上海时区)。「游戏秒」即服务端时钟秒;测试注入固定时钟。
 */
@Component
public class MonopolyClock
{
    public static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");

    private volatile Clock clock = Clock.system(ZONE);

    public LocalDateTime now()
    {
        return LocalDateTime.now(clock).withNano(0);
    }

    public LocalDate today()
    {
        return LocalDate.now(clock);
    }

    public long epochMillis(LocalDateTime t)
    {
        return t.atZone(ZONE).toInstant().toEpochMilli();
    }

    /** 仅测试使用。 */
    public void setClock(Clock clock)
    {
        this.clock = clock;
    }
}
