package com.chengyinhub.framework.aspectj;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Date;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.common.annotation.AgeGated;
import com.chengyinhub.common.core.age.AgeGatePolicy;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.enums.AgeGatedFeature;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.SecurityUtils;
import org.aspectj.lang.JoinPoint;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Before;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 服务端年龄门禁(镜像 App 端 Core AgePolicy 的功能门禁)。标了 {@link AgeGated} 的接口:
 * 成年人(含一期未记录年龄段的存量账号)不受影响;未成年年龄段按 {@link AgeGatePolicy} 拒绝。
 *
 * <p>teen access 只由经评审的部署配置打开(chengyin.age-policy.teen-access-enabled,默认 false),不接受用户输入。
 */
@Aspect
@Component
public class AgeGateAspect
{
    public static final String DENIED_MESSAGE = "该功能暂不对未满 18 周岁的用户开放";

    /** 延迟取:只装配了部分组件的测试上下文没有 Mapper 时不阻断启动。 */
    @Autowired
    private ObjectProvider<UmsMemberMapper> umsMemberMapper;

    @Value("${chengyin.age-policy.teen-access-enabled:false}")
    private boolean teenAccessEnabled;

    public AgeGateAspect()
    {
    }

    AgeGateAspect(ObjectProvider<UmsMemberMapper> umsMemberMapper, boolean teenAccessEnabled)
    {
        this.umsMemberMapper = umsMemberMapper;
        this.teenAccessEnabled = teenAccessEnabled;
    }

    @Before("@annotation(gated)")
    public void beforeGated(JoinPoint point, AgeGated gated)
    {
        checkCurrentMember(gated.value());
    }

    /** 同一接口内按参数才知道是否触发门禁时(如 /api/im/send 隐式开单聊)在方法内调用;与注解同一判定。 */
    public void checkCurrentMember(AgeGatedFeature feature)
    {
        check(feature, currentMemberId());
    }

    /** 未登录交给接口自身的鉴权处理;这里只拦已登录的未成年年龄段。 */
    public void check(AgeGatedFeature feature, Long memberId)
    {
        if (memberId == null || memberId <= 0)
        {
            return;
        }
        UmsMemberMapper mapper = umsMemberMapper == null ? null : umsMemberMapper.getIfAvailable();
        if (mapper == null)
        {
            // 无 Mapper 的上下文(部分组件测试)不做判断;生产上下文总有 Mapper。
            return;
        }
        UmsMember record = mapper.selectAgeRecordById(memberId);
        String band = record == null ? null : record.getAgeBand();
        LocalDate adultFrom = record == null ? null : toUtcDate(record.getAdultFrom());
        if (!AgeGatePolicy.allows(feature, band, adultFrom, LocalDate.now(ZoneOffset.UTC), teenAccessEnabled))
        {
            throw new ServiceException(DENIED_MESSAGE);
        }
    }

    protected Long currentMemberId()
    {
        try
        {
            LoginAppUser login = SecurityUtils.getLoginAppUser();
            return login == null || login.getAppUser() == null ? null : login.getAppUser().getUserId();
        }
        catch (ServiceException notAppUser)
        {
            return null;
        }
    }

    static LocalDate toUtcDate(Date date)
    {
        if (date == null)
        {
            return null;
        }
        if (date instanceof java.sql.Date)
        {
            return ((java.sql.Date) date).toLocalDate();
        }
        // MyBatis 把 DATE 列读成 JVM 时区当天 00:00 的 java.util.Date;按 JVM 时区取回原来的日历日期。
        return date.toInstant().atZone(ZoneId.systemDefault()).toLocalDate();
    }
}
