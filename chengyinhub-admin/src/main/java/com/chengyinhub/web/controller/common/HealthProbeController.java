package com.chengyinhub.web.controller.common;

import java.sql.Connection;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import javax.sql.DataSource;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.connection.RedisConnection;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.chengyinhub.common.utils.file.FileOssUploadUtils;
import com.chengyinhub.framework.web.health.ReadinessProbe;

/**
 * 公开健康探针(K4-1224),挂在既有匿名前缀 {@code /api/common/**} 下,不改鉴权配置:
 * <ul>
 *   <li>{@code GET /api/common/health/live}:进程存活,恒 200,不碰任何依赖;</li>
 *   <li>{@code GET /api/common/health/ready}:DB/Redis 各 2s 硬超时、结果缓存 2s;未就绪 503。</li>
 * </ul>
 * 只回组件名 + 枚举状态,不回主机/库名/异常文案;{@code /actuator/health} 详情仍仅授权可见。
 */
@RestController
@RequestMapping("/api/common/health")
public class HealthProbeController
{
    private final ReadinessProbe probe;

    /** 有两个构造器时 Spring 需要显式标注注入入口;另一个包级构造器只给单测注入探针。 */
    @Autowired
    public HealthProbeController(ObjectProvider<DataSource> dataSource, ObjectProvider<StringRedisTemplate> redis)
    {
        this(new ReadinessProbe(
                () -> databaseUp(dataSource.getIfAvailable()),
                () -> redisUp(redis.getIfAvailable()),
                FileOssUploadUtils::isConfigured,
                Duration.ofSeconds(2), Duration.ofSeconds(2), System::nanoTime));
    }

    HealthProbeController(ReadinessProbe probe)
    {
        this.probe = probe;
    }

    @GetMapping("/live")
    public Map<String, Object> live()
    {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", "UP");
        return body;
    }

    @GetMapping("/ready")
    public ResponseEntity<Map<String, Object>> ready()
    {
        ReadinessProbe.Result result = probe.check();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", result.ready ? "UP" : "DOWN");
        body.put("checks", result.checks);
        return ResponseEntity.status(result.ready ? 200 : 503)
                .header("Cache-Control", "no-store")
                .body(body);
    }

    static boolean databaseUp(DataSource dataSource)
    {
        if (dataSource == null) return false;
        try (Connection connection = dataSource.getConnection())
        {
            return connection.isValid(2);
        }
        catch (Exception e)
        {
            return false;
        }
    }

    static boolean redisUp(StringRedisTemplate redis)
    {
        if (redis == null) return false;
        String pong = redis.execute((RedisCallback<String>) RedisConnection::ping);
        return "PONG".equalsIgnoreCase(pong);
    }
}
