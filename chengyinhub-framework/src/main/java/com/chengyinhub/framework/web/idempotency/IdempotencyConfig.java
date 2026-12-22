package com.chengyinhub.framework.web.idempotency;

import java.util.Arrays;
import java.util.List;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.domain.model.LoginUser;

/**
 * 注册 {@link IdempotencyKeyFilter}:排在 Spring Security 过滤链(-100)之后,才能按登录主体隔离幂等键。
 * {@code chengyin.idempotency.enabled=false} 可整体关闭;路由列表可用 {@code chengyin.idempotency.paths} 覆盖。
 */
@Configuration
@ConditionalOnProperty(prefix = "chengyin.idempotency", name = "enabled", havingValue = "true", matchIfMissing = true)
public class IdempotencyConfig
{
    @Bean
    public FilterRegistrationBean<IdempotencyKeyFilter> idempotencyKeyFilter(ObjectProvider<StringRedisTemplate> redis,
            @Value("${chengyin.idempotency.paths:}") String paths)
    {
        List<String> routes = paths == null || paths.isBlank() ? IdempotencyKeyFilter.DEFAULT_PATHS
                : Arrays.stream(paths.split(",")).map(String::trim).filter(p -> !p.isEmpty()).toList();
        StringRedisTemplate template = redis.getIfAvailable();
        FilterRegistrationBean<IdempotencyKeyFilter> registration = new FilterRegistrationBean<>(
                new IdempotencyKeyFilter(new RedisIdempotencyStore(template), routes, IdempotencyConfig::subject));
        // 无 Redis(极简测试上下文)时不挂载;生产与测试 VPS 均有 Redis。
        registration.setEnabled(template != null);
        registration.setName("idempotencyKeyFilter");
        registration.addUrlPatterns("/api/*");
        registration.setOrder(Ordered.LOWEST_PRECEDENCE - 100);
        return registration;
    }

    /** 主体只用于隔离键空间:App 会员 m:<id>,后台用户 u:<id>,未登录 anon。 */
    static String subject(HttpServletRequest request)
    {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        Object principal = authentication == null ? null : authentication.getPrincipal();
        if (principal instanceof LoginAppUser && ((LoginAppUser) principal).getUserId() != null)
        {
            return "m:" + ((LoginAppUser) principal).getUserId();
        }
        if (principal instanceof LoginUser && ((LoginUser) principal).getUserId() != null)
        {
            return "u:" + ((LoginUser) principal).getUserId();
        }
        return "anon";
    }
}
