package com.chengyinhub.business.it;

import com.chengyinhub.common.constant.CacheConstants;
import com.chengyinhub.common.core.domain.entity.SysUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.utils.SecurityUtils;
import com.chengyinhub.system.service.ISysUserService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationContext;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Only for the empty, loopback-only studio-login job. The zero-data HTTP bootstrap omits the
 * canonical business menu and role seeds. Replay them once, then create two non-admin reviewers
 * through the user service. No injected principal, grant, permission set or moderation decision.
 */
final class StudioReviewerFixture {
    private static final ObjectMapper JSON = new ObjectMapper();

    static List<String> login(ApplicationContext application, StudioStoryPlayProbe.Http http) throws Exception {
        assertEquals("github-hosted", System.getenv("CHENGYIN_HTTP_E2E_PROFILE"));
        assertEquals("studio-login", System.getenv("HTTP_SCOPE"));
        assertEquals("StudioLoginHttpIT", System.getenv("CHENGYIN_HTTP_E2E_TESTS"));
        assertEquals("XXsocietyee/chengyin", System.getenv("GITHUB_REPOSITORY"));
        String name = System.getenv("CHENGYIN_HTTP_E2E_DATABASE");
        assertTrue(name != null && name.matches("cy_e2e_w1_http_[0-9_]+"));
        var db = application.getBean(JdbcTemplate.class);
        assertTrue(db.execute((org.springframework.jdbc.core.ConnectionCallback<Boolean>) connection ->
                connection.getMetaData().getURL().startsWith("jdbc:mysql://127.0.0.1:" + MybatisItDatabase.port() + "/" + name + "?")
                        && name.equals(connection.getCatalog())));
        assertEquals(name, db.queryForObject("SELECT DATABASE()", String.class));
        for (var table : List.of("sys_user", "sys_user_role", "sys_role_menu"))
            assertEquals(0, db.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class));

        var menu = reviewed("migration_20261012_missing_business_menu.sql",
                "036bf7c8b1c7ce33f7df1a8d2118feebc64e42b0a3421222510932bf6a595daa");
        var matrix = reviewed("migration_20261013_admin_role_page_grants.sql",
                "1f147a2136e999b6fd87a7e0a865d8fde5b0c332170d561b28e415b9fccaf56e");
        var passwords = List.of(password(), password());
        var users = List.of(auditor(71001L, 8, passwords.getFirst()), auditor(71002L, 9, passwords.getLast()));
        var tx = new TransactionTemplate(application.getBean(PlatformTransactionManager.class));
        tx.executeWithoutResult(status -> {
            for (String sql : menu) db.execute(sql);
            int checked = 0;
            for (String sql : matrix) {
                if (sql.startsWith("SELECT ")) {
                    assertEquals(1, db.queryForObject(sql, Integer.class), "role seed precondition");
                    checked++;
                } else db.execute(sql);
            }
            assertEquals(3, checked);
            Long role = db.queryForObject("SELECT role_id FROM sys_role WHERE role_key='cy_auditor' "
                    + "AND status='0' AND del_flag='0'", Long.class);
            assertTrue(role != null && role > 1);
            for (var user : users) {
                long assigned = user.getUserId();
                user.setRoleIds(new Long[]{role});
                assertEquals(1, application.getBean(ISysUserService.class).insertUser(user));
                assertTrue(user.getUserId() == assigned && !user.isAdmin());
            }
        });
        return List.of(authenticate(application, http, users.getFirst(), passwords.getFirst()),
                authenticate(application, http, users.getLast(), passwords.getLast()));
    }

    private static String password() { return UUID.randomUUID().toString().substring(0, 15) + "A!2"; }

    private static SysUser auditor(long id, int suffix, String password) {
        // An explicit non-admin id avoids the very first auto-increment value on the empty schema.
        var user = new SysUser(id);
        user.setUserName("audit" + UUID.randomUUID().toString().substring(0, 8));
        user.setNickName("隔离测试审核员");
        user.setPhonenumber("13" + "0".repeat(8) + suffix);
        user.setPassword(SecurityUtils.encryptPassword(password));
        user.setPwdUpdateDate(new java.util.Date());
        user.setStatus("0");
        return user;
    }

    private static String authenticate(ApplicationContext application, StudioStoryPlayProbe.Http http,
                                       SysUser user, String password) throws Exception {
        // As in the existing isolated restore test, the private test cache supplies only this
        // fixture's own single-use challenge. Both issuance and verification run through HTTP.
        var challenge = http.request(HttpMethod.GET, "/captchaImage", null, null, null, 200);
        assertTrue(challenge.path("captchaEnabled").asBoolean() && !challenge.path("img").asText().isBlank());
        String id = challenge.path("uuid").asText();
        assertTrue(id.matches("[A-Fa-f0-9]{32}"));
        String key = CacheConstants.CAPTCHA_CODE_KEY + id;
        var cache = application.getBean(RedisCache.class);
        String code = cache.getCacheObject(key);
        assertTrue(code != null && !code.isBlank());
        byte[] credentials = JSON.writeValueAsBytes(Map.of("username", user.getUserName(), "password", password,
                "uuid", id, "code", code));
        String token = http.request(HttpMethod.POST, "/login", null, MediaType.APPLICATION_JSON, credentials, 200)
                .path("token").asText();
        assertTrue(!token.isBlank() && cache.getCacheObject(key) == null);
        var info = http.request(HttpMethod.GET, "/getInfo", token, null, null, 200);
        assertTrue(info.at("/user/userId").asLong() == user.getUserId());
        assertEquals(1, info.path("roles").size());
        assertTrue("cy_auditor".equals(info.at("/roles/0").asText()));
        var permissions = JSON.treeToValue(info.path("permissions"), String[].class);
        assertTrue(List.of(permissions).containsAll(List.of("business:audit:list", "business:audit:review")));
        assertFalse(List.of(permissions).contains("*:*:*"));
        return token;
    }

    private static List<String> reviewed(String filename, String expectedDigest) throws Exception {
        byte[] bytes = Files.readAllBytes(Path.of("sql", filename));
        assertEquals(expectedDigest, HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)));
        return ItSchema.splitStatements(ItSchema.stripComments(new String(bytes, java.nio.charset.StandardCharsets.UTF_8)));
    }
}
