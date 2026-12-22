package com.chengyinhub.framework.web.service.session;

import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.common.constant.CacheConstants;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.framework.web.service.AppTokenService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import jakarta.annotation.Resource;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * 会员查看自己的登录设备、下线某台设备或其它全部设备。
 *
 * <p>数据就是现有的会话缓存 login_app_tokens:* 与会员索引 login_app_member_tokens:*，不另建存储；
 * 会话过期后缓存自然消失，列表顺手把索引里的残留移除。</p>
 *
 * <p>设备 id 是 token 的 HMAC 截断值，只能由服务端从 token 算出，不能反推 token。
 * 下线只在本人索引里查找，并再核对会话缓存的 userId 是本人。
 * 下线即删会话缓存；续期只用 SET XX 覆盖仍存在的缓存（见 AppTokenService.verifyToken），
 * 所以与下线并发的续期不能把会话写回来。</p>
 */
@Service
public class AppSessionDeviceService
{
    /** 与登录、退出记录同一份用户日志；只写会员 id、范围与数量，不写 token、设备 id 或地址。 */
    private static final Logger userLog = LoggerFactory.getLogger("sys-user");

    public static final String CLIENT_APP = "APP";
    public static final String CLIENT_MINI_PROGRAM = "MINI_PROGRAM";
    public static final String CLIENT_UNKNOWN = "UNKNOWN";

    public static final String ERROR_NOT_FOUND = "SESSION_DEVICE_NOT_FOUND";
    public static final String ERROR_IS_CURRENT = "SESSION_DEVICE_IS_CURRENT";
    public static final String ERROR_RATE_LIMITED = "SESSION_DEVICES_RATE_LIMITED";

    public static final int RATE_LIMITED_CODE = 429;

    /** 每会员每分钟：查看 30 次；下线（单台与其它全部合计）10 次。 */
    static final int LIST_PER_MINUTE = 30;
    static final int REVOKE_PER_MINUTE = 10;

    /** 列表最多返回的条数；小程序静默重登会留下多条短会话，超出部分按最近使用保留。 */
    static final int MAX_LISTED = 100;

    private static final long HOUR_MILLIS = TimeUnit.HOURS.toMillis(1);
    private static final long MINUTE_MILLIS = TimeUnit.MINUTES.toMillis(1);
    private static final int DEVICE_ID_BYTES = 16;
    private static final Pattern DEVICE_ID = Pattern.compile("^[A-Za-z0-9_-]{22}$");
    private static final byte[] DEVICE_ID_CONTEXT = "chengyin/app-session-device-id/v1".getBytes(StandardCharsets.UTF_8);

    @Value("${token.secret}")
    private String secret;

    @Resource
    private AppTokenService appTokenService;

    @Resource
    private IAppSessionRegistryService appSessionRegistryService;

    @Resource
    private RedisCache redisCache;

    private volatile byte[] deviceIdKey;

    /** 本人的全部有效会话；当前会话排第一，其余按最近使用倒序。 */
    public AjaxResult list(LoginAppUser current)
    {
        if (!withinRate(current.getUserId(), "list", LIST_PER_MINUTE))
        {
            return rateLimited();
        }
        List<Entry> entries = new ArrayList<>();
        for (String token : appSessionRegistryService.listTokens(current.getUserId()))
        {
            LoginAppUser session = ownSession(current.getUserId(), token);
            if (session != null)
            {
                entries.add(new Entry(token, session));
            }
        }
        long now = System.currentTimeMillis();
        List<Map<String, Object>> devices = new ArrayList<>();
        entries.stream()
                .map(entry -> view(entry, current.getToken(), now))
                .sorted(Comparator.<Map<String, Object>, Boolean>comparing(view -> !(Boolean) view.get("current"))
                        .thenComparing(view -> (Long) view.get("lastActiveAt"), Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(view -> (Long) view.get("signedInAt"), Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(MAX_LISTED)
                .forEach(devices::add);
        AjaxResult ajax = AjaxResult.success();
        ajax.put("devices", devices);
        return ajax;
    }

    /** 下线本人的另一台设备；当前设备请走 /api/logout。 */
    public AjaxResult revoke(LoginAppUser current, String deviceId)
    {
        if (!withinRate(current.getUserId(), "revoke", REVOKE_PER_MINUTE))
        {
            return rateLimited();
        }
        if (deviceId == null || !DEVICE_ID.matcher(deviceId).matches())
        {
            return notFound();
        }
        if (matches(deviceId, current.getToken()))
        {
            return AjaxResult.error("这是你正在使用的设备，请使用退出登录").put("errorCode", ERROR_IS_CURRENT);
        }
        for (String token : appSessionRegistryService.listTokens(current.getUserId()))
        {
            if (matches(deviceId, token))
            {
                LoginAppUser session = ownSession(current.getUserId(), token);
                if (session == null)
                {
                    break;
                }
                appTokenService.delLoginAppUser(token);
                userLog.info("会员下线登录设备: member={}, scope=ONE, client={}, ended=1",
                        current.getUserId(), clientType(session));
                return AjaxResult.success("已下线该设备").put("revoked", 1);
            }
        }
        return notFound();
    }

    /** 下线本人除当前设备外的全部会话。 */
    public AjaxResult revokeOthers(LoginAppUser current)
    {
        if (!withinRate(current.getUserId(), "revoke", REVOKE_PER_MINUTE))
        {
            return rateLimited();
        }
        int ended = 0;
        for (String token : appSessionRegistryService.listTokens(current.getUserId()))
        {
            if (token.equals(current.getToken()))
            {
                continue;
            }
            if (ownSession(current.getUserId(), token) != null)
            {
                appTokenService.delLoginAppUser(token);
                ended++;
            }
        }
        userLog.info("会员下线登录设备: member={}, scope=OTHERS, ended={}", current.getUserId(), ended);
        return AjaxResult.success(ended == 0 ? "没有其它登录设备" : "已下线其它设备").put("revoked", ended);
    }

    /**
     * 只认本人仍有效的会话：缓存不存在（过期/已退出）就把索引残留移除；
     * 缓存的 userId 不是本人（索引被串写等异常）或代次已失效，则既不展示也不下线。
     */
    private LoginAppUser ownSession(Long memberId, String token)
    {
        LoginAppUser session = appTokenService.readSession(token);
        if (session == null)
        {
            appSessionRegistryService.unregisterToken(memberId, token);
            return null;
        }
        if (!Objects.equals(memberId, session.getUserId()))
        {
            return null;
        }
        // 代次已推进（改密码结束其他会话、撤销全部）的旧会话即使缓存还在也已失效：不展示，也不算在下线数里。
        return appSessionRegistryService.isCurrentEpoch(memberId, session.getSessionEpoch()) ? session : null;
    }

    private Map<String, Object> view(Entry entry, String currentToken, long now)
    {
        LoginAppUser session = entry.session;
        boolean current = entry.token.equals(currentToken);
        Long lastWrite = current ? Long.valueOf(now) : session.getLoginTime();
        Long started = appTokenService.sessionStartedAt(session);
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("deviceId", deviceId(entry.token));
        view.put("deviceName", session.getDeviceName());
        view.put("clientType", clientType(session));
        view.put("system", session.getSystemVersion());
        view.put("signedInAt", started == null ? null : started - started % MINUTE_MILLIS);
        view.put("lastActiveAt", lastWrite == null ? null : lastWrite - lastWrite % HOUR_MILLIS);
        view.put("current", current);
        return view;
    }

    static String clientType(LoginAppUser session)
    {
        if (LoginAppUser.CHANNEL_IOS_APP.equals(session.getLoginChannel()))
        {
            return CLIENT_APP;
        }
        if (LoginAppUser.CHANNEL_MINI_PROGRAM.equals(session.getLoginChannel()))
        {
            return CLIENT_MINI_PROGRAM;
        }
        return CLIENT_UNKNOWN;
    }

    String deviceId(String token)
    {
        try
        {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(deviceIdKey(), "HmacSHA256"));
            byte[] digest = mac.doFinal(token.getBytes(StandardCharsets.UTF_8));
            byte[] truncated = new byte[DEVICE_ID_BYTES];
            System.arraycopy(digest, 0, truncated, 0, DEVICE_ID_BYTES);
            return Base64.getUrlEncoder().withoutPadding().encodeToString(truncated);
        }
        catch (GeneralSecurityException e)
        {
            throw new IllegalStateException("HmacSHA256 unavailable", e);
        }
    }

    private boolean matches(String deviceId, String token)
    {
        return token != null && MessageDigest.isEqual(
                deviceId.getBytes(StandardCharsets.US_ASCII), deviceId(token).getBytes(StandardCharsets.US_ASCII));
    }

    /** 设备 id 专用子密钥，与 JWT 签名用途分开。 */
    private byte[] deviceIdKey() throws GeneralSecurityException
    {
        byte[] key = deviceIdKey;
        if (key == null)
        {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            key = mac.doFinal(DEVICE_ID_CONTEXT);
            deviceIdKey = key;
        }
        return key;
    }

    private boolean withinRate(Long memberId, String action, int perMinute)
    {
        Long count = redisCache.incrementWithinWindow(
                CacheConstants.LOGIN_APP_DEVICES_RATE_KEY + action + ":" + memberId, 1, TimeUnit.MINUTES);
        // 计数失败按超限处理，不放行。
        return count != null && count <= perMinute;
    }

    private static AjaxResult rateLimited()
    {
        return AjaxResult.error(RATE_LIMITED_CODE, "操作太频繁，请稍后再试").put("errorCode", ERROR_RATE_LIMITED);
    }

    private static AjaxResult notFound()
    {
        return AjaxResult.error("该设备已下线或不存在，请刷新列表").put("errorCode", ERROR_NOT_FOUND);
    }

    private static final class Entry
    {
        private final String token;
        private final LoginAppUser session;

        private Entry(String token, LoginAppUser session)
        {
            this.token = token;
            this.session = session;
        }
    }
}
