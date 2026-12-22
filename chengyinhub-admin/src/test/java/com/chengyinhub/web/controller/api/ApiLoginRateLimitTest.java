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
            RateLimiter limiter = limiter(path);
            assertEquals(LimitType.IP, limiter.limitType(), path);
            assertEquals(60, limiter.time(), path);
        }
    }

    /**
     * 12-22 复审:按 IP 计数会把同一场地 Wi-Fi / 运营商 NAT 后的所有玩家合并。
     * 静默会话入口与第三方登录只做洪泛兜底,上下界都钉住,防止被改回会误伤真实玩家的紧限额。
     */
    @Test
    void silentAndThirdPartySignInAreOnlyFloodBackstops() {
        assertBetween("/login/code", 300, 1000);
        assertBetween("/login/wechat/app", 100, 300);
        assertBetween("/login/apple", 100, 300);
    }

    @Test
    void passwordAndSmsRoutesKeepTheirTightLimits() {
        assertTrue(limiter("/login").count() <= 30, "/login 限频过宽");
        assertTrue(limiter("/login/phone").count() <= 20, "/login/phone 限频过宽");
        assertTrue(limiter("/findpass").count() <= 10, "/findpass 限频过宽");
        assertTrue(limiter("/register").count() <= 10, "/register 限频过宽");
        assertTrue(limiter("/register/web").count() <= 10, "/register/web 限频过宽");
    }

    private static void assertBetween(String path, int min, int max) {
        int count = limiter(path).count();
        assertTrue(count >= min, path + " 限频过紧,共享网络下会误伤真实玩家: " + count);
        assertTrue(count <= max, path + " 限频过宽: " + count);
    }

    private static RateLimiter limiter(String path) {
        RateLimiter limiter = byPath(path).getAnnotation(RateLimiter.class);
        assertNotNull(limiter, path + " 缺少 @RateLimiter");
        return limiter;
    }

    private static Method byPath(String path) {
        return Arrays.stream(ApiLoginController.class.getDeclaredMethods())
                .filter(m -> m.isAnnotationPresent(PostMapping.class))
                .filter(m -> Arrays.asList(m.getAnnotation(PostMapping.class).value()).contains(path))
                .findFirst().orElseThrow(() -> new AssertionError("no endpoint " + path));
    }
}
