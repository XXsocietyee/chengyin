package com.chengyinhub.web.controller.api;

import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.enums.LimitType;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.PostMapping;

import java.lang.reflect.Method;
import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** K3-1224:匿名登录/注册/找回密码入口必须按 IP 限频,否则可被脚本批量撞库、刷新号或打满微信/Apple 校验。 */
class ApiLoginRateLimitTest {

    @Test
    void everyAnonymousCredentialEndpointIsLimitedPerIp() {
        for (String path : new String[] {"/login", "/login/code", "/login/phone", "/login/wechat/app",
                "/login/apple", "/register", "/register/web", "/findpass"}) {
            RateLimiter limiter = byPath(path).getAnnotation(RateLimiter.class);
            assertNotNull(limiter, path + " 缺少 @RateLimiter");
            assertEquals(LimitType.IP, limiter.limitType(), path);
            assertTrue(limiter.count() <= 30 && limiter.time() >= 60, path + " 限频过宽");
        }
    }

    @Test
    void passwordResetAndRegistrationAreTighterThanLogin() {
        assertTrue(byPath("/findpass").getAnnotation(RateLimiter.class).count() <= 10);
        assertTrue(byPath("/register").getAnnotation(RateLimiter.class).count() <= 10);
        assertTrue(byPath("/register/web").getAnnotation(RateLimiter.class).count() <= 10);
    }

    private static Method byPath(String path) {
        return Arrays.stream(ApiLoginController.class.getDeclaredMethods())
                .filter(m -> m.isAnnotationPresent(PostMapping.class))
                .filter(m -> Arrays.asList(m.getAnnotation(PostMapping.class).value()).contains(path))
                .findFirst().orElseThrow(() -> new AssertionError("no endpoint " + path));
    }
}
