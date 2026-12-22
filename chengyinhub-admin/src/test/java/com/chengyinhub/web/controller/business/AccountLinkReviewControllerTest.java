package com.chengyinhub.web.controller.business;

import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;

import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/** 客服合并接口：每个动作各自的权限点，与迁移登记的一致；没有任何入口接收会员号。 */
class AccountLinkReviewControllerTest {
    private static final Path SQL = Path.of(Files.isDirectory(Path.of("sql")) ? "sql" : "chengyinhub-admin/sql")
            .resolve("migration_20261222_account_link_support_permission.sql");

    @Test
    void everyEndpointHasItsOwnRegisteredPermission() throws Exception {
        Map<String, String> permissions = endpoints().stream().collect(Collectors.toMap(Method::getName,
                method -> method.getAnnotation(PreAuthorize.class).value()));
        assertEquals(Map.of("list", permission("list"), "preview", permission("list"), "prepare", permission("prepare"),
                "approve", permission("approve"), "reject", permission("reject")), permissions);
        String sql = Files.readString(SQL);
        for (String action : List.of("list", "prepare", "approve", "reject")) {
            assertTrue(sql.contains("'business:accountLink:" + action + "'"), action);
        }
    }

    @Test
    void noEndpointAcceptsAMemberId() {
        for (Method method : endpoints()) {
            // 唯一的编号是申请编号
            assertTrue(Arrays.stream(method.getParameterTypes()).filter(Long.class::equals).count() <= 1, method.getName());
        }
        for (Class<?> body : AccountLinkReviewController.class.getDeclaredClasses()) {
            for (var part : body.getRecordComponents()) {
                assertEquals(String.class, part.getType(), body.getSimpleName() + "." + part.getName());
                assertFalse(part.getName().toLowerCase().contains("member"));
            }
        }
    }

    private static String permission(String action) {
        return "@ss.hasPermi('business:accountLink:" + action + "')";
    }

    private static List<Method> endpoints() {
        return Arrays.stream(AccountLinkReviewController.class.getDeclaredMethods())
                .filter(method -> java.lang.reflect.Modifier.isPublic(method.getModifiers()) && !method.isSynthetic()).toList();
    }
}
