package com.chengyinhub.business.service.push;

import com.chengyinhub.business.domain.AppDevicePushToken;
import com.chengyinhub.business.mapper.AppDevicePushTokenMapper;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.regex.Pattern;

/**
 * POST /api/device/push-token 的业务:校验 iOS 上报的 APNs 设备令牌并幂等登记到当前会员。
 *
 * <p>会员只取自登录态,请求体里不收会员号(无 IDOR)。同一令牌被另一账号登记时改挂到新账号,
 * 旧账号不再收到这台设备的推送。功能开关 feature.flag.devicePushToken 关时一律拒收、不写库。
 */
@Service
public class DevicePushTokenService
{
    public static final String FLAG_KEY = "feature.flag.devicePushToken";
    public static final String SANDBOX = "SANDBOX";
    public static final String PRODUCTION = "PRODUCTION";
    /** 单个会员同时有效的设备上限,防止刷写。 */
    public static final int MAX_ACTIVE_PER_MEMBER = 20;

    private static final Pattern TOKEN = Pattern.compile("^[0-9a-f]{64}$");
    private static final Pattern BUNDLE = Pattern.compile("^[\\x21-\\x7e]{1,255}$");

    @Autowired
    private AppDevicePushTokenMapper mapper;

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

    public boolean enabled()
    {
        String v = configService.selectConfigByKey(FLAG_KEY);
        return "true".equalsIgnoreCase(v) || "1".equals(v);
    }

    /** 只接受 iOS 客户端的三个字段;多一个、少一个、类型不对都拒(与 DevicePushTokenUploadRequest 对齐)。 */
    public static AppDevicePushToken parse(Map<String, Object> body)
    {
        if (body == null || body.size() != 3 || !body.containsKey("token") || !body.containsKey("environment")
                || !body.containsKey("bundleId"))
        {
            throw new Rejected(400, "INVALID_BODY", "请求字段不合法");
        }
        Object token = body.get("token");
        Object env = body.get("environment");
        Object bundle = body.get("bundleId");
        if (!(token instanceof String) || !TOKEN.matcher((String) token).matches())
        {
            throw new Rejected(400, "INVALID_TOKEN", "设备令牌不合法");
        }
        if (!SANDBOX.equals(env) && !PRODUCTION.equals(env))
        {
            throw new Rejected(400, "INVALID_ENVIRONMENT", "推送环境不合法");
        }
        if (!(bundle instanceof String) || !BUNDLE.matcher((String) bundle).matches())
        {
            throw new Rejected(400, "INVALID_BUNDLE_ID", "应用标识不合法");
        }
        AppDevicePushToken row = new AppDevicePushToken();
        row.setPlatform("IOS");
        row.setToken((String) token);
        row.setEnvironment((String) env);
        row.setBundleId((String) bundle);
        return row;
    }

    /**
     * 退出登录:撤销本会员名下这一个令牌(请求体与登记相同)。不看功能开关 —— 撤销只会减少数据。
     * 别人名下的同一令牌不动,也不告诉调用方它存不存在。
     */
    public boolean revoke(Long memberId, Map<String, Object> body)
    {
        if (memberId == null || memberId <= 0)
        {
            throw new Rejected(401, "UNAUTHORIZED", "请先登录");
        }
        AppDevicePushToken row = parse(body);
        return mapper.revokeOwn(memberId, row.getToken(), row.getEnvironment(), row.getBundleId()) > 0;
    }

    /** 登记并回读;回读与写入不一致时视为失败,不对客户端谎报成功。 */
    public AppDevicePushToken register(Long memberId, Map<String, Object> body)
    {
        if (memberId == null || memberId <= 0)
        {
            throw new Rejected(401, "UNAUTHORIZED", "请先登录");
        }
        if (!enabled())
        {
            throw new Rejected(403, "FEATURE_DISABLED", "功能未开放");
        }
        AppDevicePushToken row = parse(body);
        row.setMemberId(memberId);
        AppDevicePushToken existing = mapper.selectByToken(row.getToken(), row.getEnvironment(), row.getBundleId());
        boolean alreadyMine = existing != null && memberId.equals(existing.getMemberId()) && "ACTIVE".equals(existing.getStatus());
        if (!alreadyMine && mapper.countActiveByMember(memberId) >= MAX_ACTIVE_PER_MEMBER)
        {
            throw new Rejected(429, "TOO_MANY_DEVICES", "登记的设备过多");
        }
        mapper.upsert(row);
        AppDevicePushToken readback = mapper.selectByToken(row.getToken(), row.getEnvironment(), row.getBundleId());
        if (readback == null || !memberId.equals(readback.getMemberId()) || !"ACTIVE".equals(readback.getStatus()))
        {
            throw new Rejected(500, "READBACK_FAILED", "登记未生效，请稍后重试");
        }
        return readback;
    }
}
