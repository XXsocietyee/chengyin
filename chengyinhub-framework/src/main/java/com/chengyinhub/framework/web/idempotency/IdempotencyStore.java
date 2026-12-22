package com.chengyinhub.framework.web.idempotency;

import java.time.Duration;

/** 幂等记录存储。实现必须原子地「不存在才写入」,失败时抛异常(过滤器据此放行,不阻断下单)。 */
public interface IdempotencyStore
{
    /** 不存在则写入 value 并返回 null;已存在返回现值(不改写)。 */
    String putIfAbsent(String key, String value, Duration ttl);

    /** 无条件覆盖(首个请求处理完毕后写入最终响应)。 */
    void put(String key, String value, Duration ttl);

    /** 仅当现值等于 expected 时删除(首个请求失败/可重试时释放键)。 */
    void removeIfEquals(String key, String expected);
}
