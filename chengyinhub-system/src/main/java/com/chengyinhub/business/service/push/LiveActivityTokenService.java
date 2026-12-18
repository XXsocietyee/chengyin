package com.chengyinhub.business.service.push;

import com.chengyinhub.business.domain.AppLiveActivityToken;
import com.chengyinhub.business.mapper.AppLiveActivityTokenMapper;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * POST /api/live-activity/token 的业务(契约见 docs/api/live-activity-token.md,iOS 端
 * Core/QuestPlanActivityTokenService.swift + QuestPlanActivityTokenRequest)。
 *
 * <p>幂等键 (会员, scope, attributesType, planKey, activityId, environment, bundleId),新令牌覆盖旧令牌;
 * ENDED 只把本人对应 ACTIVITY 令牌标为结束。会员只取登录态。开关 feature.flag.liveActivityToken 关时拒收、不写库。
 */
@Service
public class LiveActivityTokenService
{
    public static final String FLAG_KEY = "feature.flag.liveActivityToken";
    public static final String PUSH_TO_START = "PUSH_TO_START";
    public static final String ACTIVITY = "ACTIVITY";
    public static final String ENDED = "ENDED";
    public static final String ATTRIBUTES_TYPE = "QuestPlanActivityAttributes";
    /** 单个会员同时有效的令牌上限(含 push-to-start 与各活动令牌)。 */
    public static final int MAX_ACTIVE_PER_MEMBER = 50;

    private static final Set<String> KEYS = Set.of("scope", "token", "attributesType", "planKey", "activityId",
            "environment", "bundleId", "locale");
    private static final Pattern TOKEN = Pattern.compile("^[0-9a-f]{32,512}$");
    private static final Pattern PRINTABLE = Pattern.compile("^[\\x21-\\x7e]+$");
    private static final Pattern LOCALE = Pattern.compile("^[A-Za-z0-9_@=-]{0,35}$");

    @Autowired
    private AppLiveActivityTokenMapper mapper;

    @Autowired
    private ISysConfigService configService;

    /** 业务拒绝:code 与 reasonCode 原样回给客户端。 */
    public static class Rejected extends RuntimeException
    {
        private final int code;
        private final String reasonCode;

        public Rejected(int code, String reasonCode, String message)
        {
            super(message);
            this.code = code;
            this.reasonCode = reasonCode;
        }

        public int getCode() { return code; }
        public String getReasonCode() { return reasonCode; }
    }

    /** 返回给控制器的结果:登记的那一行,或 ENDED 时结束的行数。 */
    public static class Outcome
    {
        private final String scope;
        private final int ended;

        Outcome(String scope, int ended)
        {
            this.scope = scope;
            this.ended = ended;
        }

        public String getScope() { return scope; }
        public int getEnded() { return ended; }
    }

    public boolean enabled()
    {
        String v = configService.selectConfigByKey(FLAG_KEY);
        return "true".equalsIgnoreCase(v) || "1".equals(v);
    }

    private static String text(Map<String, Object> body, String key, int max, Pattern pattern, String reason)
    {
        Object v = body.get(key);
        if (v == null) return null;
        if (!(v instanceof String) || ((String) v).length() > max || !pattern.matcher((String) v).matches())
        {
            throw new Rejected(400, reason, "字段不合法:" + key);
        }
        return (String) v;
    }

    /** 与 QuestPlanActivityTokenRequest.isValid 对齐:注册类必须有 token;ACTIVITY/ENDED 必须有 planKey;PUSH_TO_START 不得有 planKey。 */
    public static AppLiveActivityToken parse(Map<String, Object> body)
    {
        if (body == null || !KEYS.containsAll(body.keySet()))
        {
            throw new Rejected(400, "INVALID_BODY", "请求字段不合法");
        }
        Object scope = body.get("scope");
        if (!PUSH_TO_START.equals(scope) && !ACTIVITY.equals(scope) && !ENDED.equals(scope))
        {
            throw new Rejected(400, "INVALID_SCOPE", "scope 不合法");
        }
        if (!ATTRIBUTES_TYPE.equals(body.get("attributesType")))
        {
            throw new Rejected(400, "INVALID_ATTRIBUTES_TYPE", "attributesType 不合法");
        }
        Object env = body.get("environment");
        if (!"SANDBOX".equals(env) && !"PRODUCTION".equals(env))
        {
            throw new Rejected(400, "INVALID_ENVIRONMENT", "推送环境不合法");
        }
        String bundle = text(body, "bundleId", 255, PRINTABLE, "INVALID_BUNDLE_ID");
        if (bundle == null)
        {
            throw new Rejected(400, "INVALID_BUNDLE_ID", "应用标识不合法");
        }
        String token = text(body, "token", 512, TOKEN, "INVALID_TOKEN");
        String planKey = text(body, "planKey", 128, PRINTABLE, "INVALID_PLAN_KEY");
        String activityId = text(body, "activityId", 128, PRINTABLE, "INVALID_ACTIVITY_ID");
        String locale = text(body, "locale", 35, LOCALE, "INVALID_LOCALE");
        if (PUSH_TO_START.equals(scope) && (token == null || planKey != null || activityId != null))
        {
            throw new Rejected(400, "INVALID_BODY", "PUSH_TO_START 需要 token,不带 planKey/activityId");
        }
        if (ACTIVITY.equals(scope) && (token == null || planKey == null))
        {
            throw new Rejected(400, "INVALID_BODY", "ACTIVITY 需要 token 与 planKey");
        }
        if (ENDED.equals(scope) && (token != null || planKey == null))
        {
            throw new Rejected(400, "INVALID_BODY", "ENDED 需要 planKey,不带 token");
        }
        AppLiveActivityToken row = new AppLiveActivityToken();
        row.setScope((String) scope);
        row.setAttributesType(ATTRIBUTES_TYPE);
        row.setEnvironment((String) env);
        row.setBundleId(bundle);
        row.setToken(token);
        row.setPlanKey(planKey == null ? "" : planKey);
        row.setActivityId(activityId == null ? "" : activityId);
        row.setLocale(locale == null ? "" : locale);
        return row;
    }

    public Outcome register(Long memberId, Map<String, Object> body)
    {
        if (memberId == null || memberId <= 0)
        {
            throw new Rejected(401, "UNAUTHORIZED", "请先登录");
        }
        if (!enabled())
        {
            throw new Rejected(403, "FEATURE_DISABLED", "功能未开放");
        }
        AppLiveActivityToken row = parse(body);
        row.setMemberId(memberId);
        if (ENDED.equals(row.getScope()))
        {
            int n = mapper.endActivity(memberId, row.getAttributesType(), row.getPlanKey(), row.getActivityId(),
                    row.getEnvironment(), row.getBundleId());
            return new Outcome(ENDED, n);
        }
        AppLiveActivityToken existing = mapper.selectOne(row);
        boolean known = existing != null && "ACTIVE".equals(existing.getStatus());
        if (!known && mapper.countActiveByMember(memberId) >= MAX_ACTIVE_PER_MEMBER)
        {
            throw new Rejected(429, "TOO_MANY_TOKENS", "登记的令牌过多");
        }
        mapper.upsert(row);
        AppLiveActivityToken readback = mapper.selectOne(row);
        if (readback == null || !memberId.equals(readback.getMemberId()) || !"ACTIVE".equals(readback.getStatus())
                || !row.getToken().equals(readback.getToken()))
        {
            throw new Rejected(500, "READBACK_FAILED", "登记未生效,请稍后重试");
        }
        return new Outcome(row.getScope(), 0);
    }
}
