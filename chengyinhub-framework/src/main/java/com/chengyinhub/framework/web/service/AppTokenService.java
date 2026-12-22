package com.chengyinhub.framework.web.service;

import com.chengyinhub.common.constant.CacheConstants;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.common.constant.Constants;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.domain.model.LoginUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.utils.ServletUtils;
import com.chengyinhub.common.utils.StringUtils;
import com.chengyinhub.common.utils.ip.AddressUtils;
import com.chengyinhub.common.utils.ip.IpUtils;
import com.chengyinhub.common.utils.uuid.IdUtils;
import com.chengyinhub.framework.web.service.session.AppSessionDeviceLabels;
import eu.bitwalker.useragentutils.UserAgent;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import jakarta.annotation.Resource;
import jakarta.servlet.http.HttpServletRequest;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * token验证处理
 *
 * @author ruoyi
 */
@Component
public class AppTokenService
{
    private static final Logger log = LoggerFactory.getLogger(AppTokenService.class);

    // 令牌自定义标识
    @Value("${token.header}")
    private String header;

    // 令牌秘钥
    @Value("${token.secret}")
    private String secret;

    // App 会话空闲有效期（分钟）
    @Value("${token.app.idleTime}")
    private int idleTime;

    // App 会话绝对有效期（分钟）
    @Value("${token.app.absoluteTime}")
    private int absoluteTime;

    // iPhone App 会话空闲有效期（分钟）
    @Value("${token.app.iphone.idleTime:43200}")
    private int iphoneIdleTime = 43200;

    // iPhone App 会话绝对有效期（分钟）
    @Value("${token.app.iphone.absoluteTime:259200}")
    private int iphoneAbsoluteTime = 259200;

    protected static final long MILLIS_SECOND = 1000;

    protected static final long MILLIS_MINUTE = 60 * MILLIS_SECOND;

    private static final Long MILLIS_MINUTE_TEN = 20 * 60 * 1000L;

    /** 同一会话两次续期写入的最小间隔 */
    private static final long RENEW_INTERVAL_MILLIS = 60 * MILLIS_MINUTE;

    @Resource
    private RedisCache redisCache;

    @Resource
    private IAppSessionRegistryService appSessionRegistryService;

    /**
     * 获取用户身份信息
     *
     * @return 用户信息
     */
    public LoginAppUser getLoginAppUser(HttpServletRequest request) {
        // 获取请求携带的令牌
        String token = getToken(request);
        if (StringUtils.isEmpty(token)) {
            log.warn("认证失败-无token: uri={}, headerName={}", request.getRequestURI(), header);
            return null;
        }
        try {
            Claims claims = parseToken(token);
            // 解析对应的权限以及用户信息
            String uuid = (String) claims.get(Constants.LOGIN_APP_USER_KEY);
            String userKey = getTokenKey(uuid);
            LoginAppUser loginAppUser = redisCache.getCacheObject(userKey);
            if (loginAppUser == null) {
                log.warn("认证失败-Redis找不到token: uri={}", request.getRequestURI());
            }
            return loginAppUser;
        } catch (Exception e) {
            // 客户端送来无法解析的 token 是客户端错误,不是服务端故障:记 WARN 且不带堆栈。
            // 堆栈全都落在 jjwt 内部与 servlet 调用链上,对定位零帮助,却是日志刷屏的主要来源
            // (2026-08-01 实测:20 万行样本里 1757 条 MalformedJwtException 堆栈,
            //  来源是开发版小程序把 'dev-token' 打到了生产)。
            log.warn("认证失败-JWT解析异常: uri={}, errorType={}",
                    request.getRequestURI(), e.getClass().getSimpleName());
        }
        return null;
    }

    /**
     * 设置用户身份信息
     */
    public void setLoginAppUser(LoginAppUser loginAppUser) {
        if (StringUtils.isNotNull(loginAppUser) && StringUtils.isNotEmpty(loginAppUser.getToken())) {
            refreshToken(loginAppUser);
        }
    }

    /**
     * 删除用户身份信息
     */
    public void delLoginAppUser(String token) {
        if (StringUtils.isNotEmpty(token)) {
            String userKey = getTokenKey(token);
            LoginAppUser loginAppUser = redisCache.getCacheObject(userKey);
            redisCache.deleteObject(userKey);
            if (loginAppUser != null) {
                appSessionRegistryService.unregisterToken(loginAppUser.getUserId(), token);
            }
        }
    }

    /** 撤销指定会员的全部 App/小程序会话。 */
    public void revokeAllMemberSessions(Long memberId) {
        appSessionRegistryService.revokeAll(memberId);
    }

    /**
     * 结束该会员的其他 App/小程序会话，保留 current：同一 token 继续有效，时限不变。
     */
    public void endOtherSessions(LoginAppUser current) {
        // 请求里的是进入时的副本；以 Redis 里的为准，已退出或已撤销的会话不能写回来。
        LoginAppUser stored = redisCache.getCacheObject(getTokenKey(current.getToken()));
        if (stored == null || !appSessionRegistryService.endOtherSessions(stored)) {
            throw new com.chengyinhub.common.exception.ServiceException("登录状态已变更，请重新登录",
                    com.chengyinhub.common.constant.HttpStatus.UNAUTHORIZED);
        }
        current.setSessionEpoch(stored.getSessionEpoch());
    }

    /**
     * 创建令牌
     *
     * @param loginAppUser 用户信息
     * @return 令牌
     */
    public String createAppToken(LoginAppUser loginAppUser) {
        Long credentialEpoch = loginAppUser.getSessionEpoch();
        if (credentialEpoch == null) {
            throw new com.chengyinhub.common.exception.ServiceException("登录状态已变更，请重新登录");
        }
        String token = IdUtils.fastUUID();
        loginAppUser.setToken(token);
        setUserAgent(loginAppUser);
        setDevice(loginAppUser, ServletUtils.getRequest());
        loginAppUser.setFirstLoginTime(System.currentTimeMillis());
        long epoch = appSessionRegistryService.currentOrCreateEpoch(loginAppUser.getUserId());
        if (credentialEpoch.longValue() != epoch) {
            throw new com.chengyinhub.common.exception.ServiceException("登录状态已变更，请重新登录");
        }
        loginAppUser.setSessionEpoch(epoch);
        loginAppUser.setAbsoluteExpireTime(System.currentTimeMillis() + absoluteMinutes(loginAppUser) * MILLIS_MINUTE);
        refreshToken(loginAppUser);
        long registryTtl = loginAppUser.getAbsoluteExpireTime() - System.currentTimeMillis();
        boolean registered = false;
        try {
            appSessionRegistryService.registerToken(loginAppUser.getUserId(), token, registryTtl);
            registered = true;
            if (!appSessionRegistryService.isCurrentEpoch(loginAppUser.getUserId(), epoch)) {
                throw new com.chengyinhub.common.exception.ServiceException("登录状态已变更，请重新登录");
            }
        } catch (RuntimeException e) {
            redisCache.deleteObject(getTokenKey(token));
            if (registered) {
                appSessionRegistryService.unregisterToken(loginAppUser.getUserId(), token);
            }
            throw e;
        }

        Map<String, Object> claims = new HashMap<>();
        claims.put(Constants.LOGIN_APP_USER_KEY, token);
        return createToken(claims);
    }

    /**
     * 验证令牌有效期；会话有使用即顺延空闲期，每小时最多写一次缓存，且不超过绝对有效期
     *
     * @param loginAppUser
     * @return 当前会话是否仍在绝对有效期内
     */
    public boolean verifyToken(LoginAppUser loginAppUser) {
        long currentTime = System.currentTimeMillis();
        if (loginAppUser.getAbsoluteExpireTime() == null
                || loginAppUser.getAbsoluteExpireTime() <= currentTime) {
            delLoginAppUser(loginAppUser.getToken());
            return false;
        }
        if (!isCurrentSession(loginAppUser)) {
            delLoginAppUser(loginAppUser.getToken());
            return false;
        }
        long expireTime = loginAppUser.getExpireTime();
        if (expireTime <= currentTime) {
            delLoginAppUser(loginAppUser.getToken());
            return false;
        }
        // 可顺延的时长即距上次写入的时长；已顶到绝对有效期时为 0，不再写。
        long extension = idleDeadline(loginAppUser, currentTime) - expireTime;
        if (extension >= RENEW_INTERVAL_MILLIS
                || extension > 0 && expireTime - currentTime <= MILLIS_MINUTE_TEN) {
            // 只覆盖仍存在的会话：并发退出/撤销已删除的会话不能被续期写回来。
            return writeSession(loginAppUser, currentTime, true);
        }
        return true;
    }

    /**
     * 代次是否仍有效。读出会话之后、核对代次之前，endOtherSessions 可能刚把这个会话换到新代次：
     * 不符时复读，代次变了就用新的再核对，避免误踢保留的会话。
     */
    private boolean isCurrentSession(LoginAppUser loginAppUser) {
        while (loginAppUser.getSessionEpoch() == null
                || !appSessionRegistryService.isCurrentEpoch(loginAppUser.getUserId(), loginAppUser.getSessionEpoch())) {
            LoginAppUser stored = redisCache.getCacheObject(getTokenKey(loginAppUser.getToken()));
            if (stored == null || java.util.Objects.equals(stored.getSessionEpoch(), loginAppUser.getSessionEpoch())) {
                return false;
            }
            loginAppUser.setSessionEpoch(stored.getSessionEpoch());
        }
        return true;
    }

    private long idleDeadline(LoginAppUser loginAppUser, long currentTime) {
        return Math.min(currentTime + idleMinutes(loginAppUser) * MILLIS_MINUTE,
                loginAppUser.getAbsoluteExpireTime());
    }

    private int idleMinutes(LoginAppUser loginAppUser) {
        return isIphoneSession(loginAppUser) ? iphoneIdleTime : idleTime;
    }

    private int absoluteMinutes(LoginAppUser loginAppUser) {
        return isIphoneSession(loginAppUser) ? iphoneAbsoluteTime : absoluteTime;
    }

    private boolean isIphoneSession(LoginAppUser loginAppUser) {
        return LoginAppUser.CHANNEL_IOS_APP.equals(loginAppUser.getLoginChannel());
    }

    /**
     * 刷新令牌有效期
     *
     * @param loginAppUser 登录信息
     */
    public void refreshToken(LoginAppUser loginAppUser) {
        long currentTime = System.currentTimeMillis();
        if (loginAppUser.getAbsoluteExpireTime() == null) {
            delLoginAppUser(loginAppUser.getToken());
            return;
        }
        writeSession(loginAppUser, currentTime, false);
    }

    /** @return 会话是否已写入 Redis */
    private boolean writeSession(LoginAppUser loginAppUser, long currentTime, boolean onlyIfPresent) {
        loginAppUser.setLoginTime(currentTime);
        loginAppUser.setExpireTime(idleDeadline(loginAppUser, currentTime));
        long remainingMillis = loginAppUser.getExpireTime() - currentTime;
        if (remainingMillis <= 0) {
            delLoginAppUser(loginAppUser.getToken());
            return false;
        }
        // 根据uuid将loginUser缓存
        String userKey = getTokenKey(loginAppUser.getToken());
        // int 毫秒最多约 24.8 天，装不下 30 天空闲期；超出时改用秒，否则 Redis 会早于 expireTime 过期。
        boolean fitsMillis = remainingMillis <= Integer.MAX_VALUE;
        int ttl = (int) (fitsMillis ? remainingMillis : remainingMillis / MILLIS_SECOND);
        TimeUnit unit = fitsMillis ? TimeUnit.MILLISECONDS : TimeUnit.SECONDS;
        if (onlyIfPresent) {
            return Boolean.TRUE.equals(redisCache.setIfPresent(userKey, loginAppUser, ttl, unit));
        }
        redisCache.setCacheObject(userKey, loginAppUser, ttl, unit);
        return true;
    }

    /**
     * 设置用户代理信息
     *
     * @param loginAppUser 登录信息
     */
    public void setUserAgent(LoginAppUser loginAppUser) {
        UserAgent userAgent = UserAgent.parseUserAgentString(ServletUtils.getRequest().getHeader("User-Agent"));
        String ip = IpUtils.getIpAddr();
        loginAppUser.setIpaddr(ip);
        loginAppUser.setLoginLocation(AddressUtils.getRealAddressByIP(ip));
        loginAppUser.setBrowser(userAgent.getBrowser().getName());
        loginAppUser.setOs(userAgent.getOperatingSystem().getName());
    }

    /**
     * 记录登录设备的展示信息：优先取登录请求的可选字段 deviceName / systemVersion（表单字段，或 JSON 登录接口放进的请求属性），
     * 其次解析小程序 UA。都没有就留空（列表显示为未知设备），旧客户端照常登录。
     */
    private void setDevice(LoginAppUser loginAppUser, HttpServletRequest request) {
        if (request == null) {
            return;
        }
        String deviceName = AppSessionDeviceLabels.cleanDeviceName(AppSessionDeviceLabels.fromRequest(request,
                AppSessionDeviceLabels.FIELD_DEVICE_NAME, AppSessionDeviceLabels.ATTR_DEVICE_NAME));
        String version = AppSessionDeviceLabels.cleanVersion(AppSessionDeviceLabels.fromRequest(request,
                AppSessionDeviceLabels.FIELD_SYSTEM_VERSION, AppSessionDeviceLabels.ATTR_SYSTEM_VERSION));
        String system = version == null ? null : (isIphoneSession(loginAppUser) ? "iOS " + version : version);
        String[] fromUserAgent = AppSessionDeviceLabels.fromMiniProgramUserAgent(request.getHeader("User-Agent"));
        loginAppUser.setDeviceName(deviceName != null ? deviceName : fromUserAgent[0]);
        loginAppUser.setSystemVersion(system != null ? system : fromUserAgent[1]);
    }

    /** 读取会话缓存；不存在（已退出、已撤销或已过期）时返回 null。 */
    public LoginAppUser readSession(String token) {
        if (StringUtils.isEmpty(token)) {
            return null;
        }
        return redisCache.getCacheObject(getTokenKey(token));
    }

    /**
     * 会话建立时间。新会话取 firstLoginTime；本功能上线前建立的会话没有该字段，
     * 由绝对过期时间减去该渠道的绝对有效期推出（建会话时正是这样算出绝对过期时间的）。
     */
    public Long sessionStartedAt(LoginAppUser loginAppUser) {
        if (loginAppUser.getFirstLoginTime() != null) {
            return loginAppUser.getFirstLoginTime();
        }
        if (loginAppUser.getAbsoluteExpireTime() == null) {
            return null;
        }
        return loginAppUser.getAbsoluteExpireTime() - absoluteMinutes(loginAppUser) * MILLIS_MINUTE;
    }

    /**
     * 从数据声明生成令牌
     *
     * @param claims 数据声明
     * @return 令牌
     */
    private String createToken(Map<String, Object> claims) {
        String token = Jwts.builder()
                .setClaims(claims)
                .signWith(SignatureAlgorithm.HS512, secret).compact();
        return token;
    }

    /**
     * 从令牌中获取数据声明
     *
     * @param token 令牌
     * @return 数据声明
     */
    private Claims parseToken(String token) {
        return Jwts.parser()
                .setSigningKey(secret)
                .parseClaimsJws(token)
                .getBody();
    }

    /**
     * 从令牌中获取用户名
     *
     * @param token 令牌
     * @return 用户名
     */
    public String getUsernameFromToken(String token) {
        Claims claims = parseToken(token);
        return claims.getSubject();
    }

    /**
     * 获取请求token
     *
     * @param request
     * @return token
     */
    private String getToken(HttpServletRequest request) {
        String token = request.getHeader(header);
        if (StringUtils.isNotEmpty(token) && token.startsWith(Constants.TOKEN_PREFIX)) {
            token = token.replace(Constants.TOKEN_PREFIX, "");
        }
        return token;
    }

    private String getTokenKey(String uuid) {
        return CacheConstants.LOGIN_APP_TOKEN_KEY + uuid;
    }
}
