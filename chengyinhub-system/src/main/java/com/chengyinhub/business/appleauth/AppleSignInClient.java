package com.chengyinhub.business.appleauth;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.common.utils.apple.AppleClientSecret;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.LongSupplier;

/**
 * Sign in with Apple REST API 客户端：authorizationCode → refresh_token（/auth/token）与撤销（/auth/revoke）。
 *
 * 密钥材料只从配置/环境变量读取，绝不进仓库：
 *   chengyin.apple.signin.team-id     （缺省读环境变量 APPLE_TEAM_ID）
 *   chengyin.apple.signin.key-id      （缺省读环境变量 APPLE_SIGNIN_KEY_ID）
 *   chengyin.apple.signin.private-key （缺省读环境变量 APPLE_SIGNIN_KEY_P8，.p8 全文）
 * client_id 与登录验签同源：sys_config apple.clientId。
 * 未配齐时 {@link #isConfigured()} 为 false，调用方跳过换取/撤销（不拦登录、不拦注销）。
 */
@Component
public class AppleSignInClient {

    static final String TOKEN_URL = "https://appleid.apple.com/auth/token";
    static final String REVOKE_URL = "https://appleid.apple.com/auth/revoke";

    @Autowired
    private ISysConfigService configService;

    @Value("${chengyin.apple.signin.team-id:${APPLE_TEAM_ID:}}")
    private String teamId;
    @Value("${chengyin.apple.signin.key-id:${APPLE_SIGNIN_KEY_ID:}}")
    private String keyId;
    @Value("${chengyin.apple.signin.private-key:${APPLE_SIGNIN_KEY_P8:}}")
    private String privateKey;

    private AppleAuthHttp http = new JdkAppleAuthHttp();
    private LongSupplier clock = System::currentTimeMillis;

    /** code 换 token 的结果；ok=false 时 error 是 Apple 的 error 字段或本地原因（不含任何令牌）。 */
    public static final class TokenResult {
        private final boolean ok;
        private final String refreshToken;
        private final String subject;
        private final String error;

        private TokenResult(boolean ok, String refreshToken, String subject, String error) {
            this.ok = ok;
            this.refreshToken = refreshToken;
            this.subject = subject;
            this.error = error;
        }

        static TokenResult ok(String refreshToken, String subject) { return new TokenResult(true, refreshToken, subject, null); }
        static TokenResult fail(String error) { return new TokenResult(false, null, null, error); }

        public boolean isOk() { return ok; }
        public String getRefreshToken() { return refreshToken; }
        /** Apple 回传 id_token 的 sub（= appleId），用于核对是不是同一个 Apple ID。 */
        public String getSubject() { return subject; }
        public String getError() { return error; }
    }

    /** 撤销结果：REVOKED（200）、ALREADY_INVALID（invalid_grant，令牌已失效，无可撤销）、RETRY（其他，可重试）。 */
    public enum RevokeOutcome { REVOKED, ALREADY_INVALID, RETRY }

    public static final class RevokeResult {
        private final RevokeOutcome outcome;
        private final String detail;

        RevokeResult(RevokeOutcome outcome, String detail) {
            this.outcome = outcome;
            this.detail = detail;
        }

        public RevokeOutcome getOutcome() { return outcome; }
        public String getDetail() { return detail; }
    }

    public boolean isConfigured() {
        return notBlank(teamId) && notBlank(keyId) && notBlank(privateKey) && notBlank(clientId());
    }

    public TokenResult exchangeCode(String authorizationCode) {
        if (!notBlank(authorizationCode)) {
            return TokenResult.fail("missing_code");
        }
        if (!isConfigured()) {
            return TokenResult.fail("not_configured");
        }
        Map<String, String> form = new LinkedHashMap<>();
        form.put("client_id", clientId());
        form.put("client_secret", clientSecret());
        form.put("code", authorizationCode.trim());
        form.put("grant_type", "authorization_code");
        AppleAuthHttp.Response response;
        try {
            response = http.postForm(TOKEN_URL, form);
        } catch (RuntimeException e) {
            return TokenResult.fail("network");
        }
        JSONObject body = parse(response.body());
        if (response.status() != 200 || body == null) {
            return TokenResult.fail(errorOf(body, response.status()));
        }
        String refreshToken = body.getString("refresh_token");
        if (!notBlank(refreshToken)) {
            return TokenResult.fail("no_refresh_token");
        }
        return TokenResult.ok(refreshToken, subjectOf(body.getString("id_token")));
    }

    public RevokeResult revokeRefreshToken(String refreshToken) {
        if (!notBlank(refreshToken)) {
            return new RevokeResult(RevokeOutcome.ALREADY_INVALID, "empty_token");
        }
        if (!isConfigured()) {
            return new RevokeResult(RevokeOutcome.RETRY, "not_configured");
        }
        Map<String, String> form = new LinkedHashMap<>();
        form.put("client_id", clientId());
        form.put("client_secret", clientSecret());
        form.put("token", refreshToken);
        form.put("token_type_hint", "refresh_token");
        AppleAuthHttp.Response response;
        try {
            response = http.postForm(REVOKE_URL, form);
        } catch (RuntimeException e) {
            return new RevokeResult(RevokeOutcome.RETRY, "network");
        }
        if (response.status() == 200) {
            return new RevokeResult(RevokeOutcome.REVOKED, "200");
        }
        String error = errorOf(parse(response.body()), response.status());
        if ("invalid_grant".equals(error)) {
            return new RevokeResult(RevokeOutcome.ALREADY_INVALID, error);
        }
        return new RevokeResult(RevokeOutcome.RETRY, error);
    }

    private String clientSecret() {
        return AppleClientSecret.create(teamId, keyId, clientId(), privateKey, clock.getAsLong());
    }

    private String clientId() {
        String value = configService == null ? null : configService.selectConfigByKey("apple.clientId");
        return value == null ? "" : value.trim();
    }

    /** id_token 直接由 Apple 经 TLS 返回（非客户端转交），只取 payload.sub 做同一人核对。 */
    static String subjectOf(String idToken) {
        if (!notBlank(idToken)) {
            return null;
        }
        String[] parts = idToken.split("\\.");
        if (parts.length < 2) {
            return null;
        }
        try {
            JSONObject payload = JSON.parseObject(new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8));
            return payload == null ? null : payload.getString("sub");
        } catch (Exception e) {
            return null;
        }
    }

    private static JSONObject parse(String body) {
        try {
            return body == null || body.isEmpty() ? null : JSON.parseObject(body);
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Apple 的 error 字段会进日志和审计:只收 Apple 文档里那种短错误码(如 invalid_grant),
     * 其余一律折叠成 http_<status>,不把回包里的任意文本(可能回显 code / token)带进日志。
     */
    private static String errorOf(JSONObject body, int status) {
        String error = body == null ? null : body.getString("error");
        return error != null && SAFE_ERROR.matcher(error).matches() ? error : "http_" + status;
    }

    private static final java.util.regex.Pattern SAFE_ERROR = java.util.regex.Pattern.compile("[a-z_]{1,40}");

    private static boolean notBlank(String s) {
        return s != null && !s.trim().isEmpty();
    }

    // ---- 测试注入 ----
    void setHttpForTest(AppleAuthHttp http) { this.http = http; }
    void setClockForTest(LongSupplier clock) { this.clock = clock; }
}
