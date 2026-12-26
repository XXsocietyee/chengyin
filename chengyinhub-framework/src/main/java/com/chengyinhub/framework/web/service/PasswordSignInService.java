package com.chengyinhub.framework.web.service;

import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.loginpassword.LoginPasswordRules;
import com.chengyinhub.business.loginpassword.mapper.MemberLoginPasswordMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.SecurityUtils;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * 手机号 + 自设密码登录，契约见 docs/api/password-sign-in.md。
 *
 * <p>只认 member_login_password；ums_member.password（网页注册、找回密码、/api/login）既不读也不写。</p>
 */
@Service
public class PasswordSignInService {
    /** 没有密码可比时用它跑一次同等耗时的 BCrypt。原文是随机数，已丢弃。 */
    private static final String DUMMY_HASH = "$2a$10$nHLOc261xtdsj5dtng5w7.J8c/BRVbeSw6XeveDNnbzylL9IScfKy";
    private static final String PHONE = "^1\\d{10}$";

    private final boolean enabled;
    private final MemberLoginPasswordMapper passwords;
    private final IUmsMemberService members;
    private final UmsMemberMapper memberMapper;
    private final PasswordSignInLimiter limiter;
    private final SmsVerificationService sms;
    private final AppLoginService appLogin;
    private final AppTokenService appTokens;
    private final IAppSessionRegistryService sessions;
    private final TransactionTemplate transaction;

    public PasswordSignInService(@Value("${chengyin.password-sign-in.enabled:false}") boolean enabled,
                                 MemberLoginPasswordMapper passwords, IUmsMemberService members,
                                 UmsMemberMapper memberMapper, PasswordSignInLimiter limiter,
                                 SmsVerificationService sms, AppLoginService appLogin, AppTokenService appTokens,
                                 IAppSessionRegistryService sessions, PlatformTransactionManager transactionManager) {
        this.enabled = enabled;
        this.passwords = passwords;
        this.members = members;
        this.memberMapper = memberMapper;
        this.limiter = limiter;
        this.sms = sms;
        this.appLogin = appLogin;
        this.appTokens = appTokens;
        this.sessions = sessions;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    public record SignedIn(String token, UmsMember member) {
    }

    public record Status(boolean enabled, boolean available, boolean set, String phoneMasked) {
    }

    public SignedIn signIn(String phone, String password, String address) {
        requireEnabled();
        try {
            requireNotLocked(limiter.takeForAddress(address));
            boolean validPhone = phone != null && phone.matches(PHONE);
            if (validPhone) {
                requireNotLocked(limiter.takeForPhone(phone));
            }
            UmsMember member = validPhone ? pickMember(phone) : null;
            // 会员不存在也照样查一次、比一次，耗时不透露号码是否注册过。
            String hash = passwords.selectHash(member == null ? 0L : member.getId());
            boolean usable = member != null && hash != null && LoginPasswordRules.withinLimits(password);
            boolean matched = SecurityUtils.matchesPassword(usable ? password : "unused",
                    usable ? hash : DUMMY_HASH);
            if (!usable || !matched) {
                throw new PasswordSignInException(PasswordSignInError.PASSWORD_INCORRECT);
            }
            return openSession(member, phone, hash);
        } catch (PasswordSignInLimiter.Unavailable failure) {
            throw new PasswordSignInException(PasswordSignInError.PASSWORD_SIGN_IN_UNAVAILABLE);
        }
    }

    private SignedIn openSession(UmsMember member, String phone, String verifiedHash) {
        // 先取会话代次再复读哈希：改密码在同一事务里先写哈希、再推进代次，两步之间无论怎样交错，旧密码都换不到有效会话。
        long epoch;
        try {
            epoch = sessions.currentOrCreateEpoch(member.getId());
        } catch (ServiceException changing) {
            throw new PasswordSignInException(PasswordSignInError.PASSWORD_SIGN_IN_UNAVAILABLE);
        }
        if (!verifiedHash.equals(passwords.selectHashForUpdate(member.getId()))) {
            throw new PasswordSignInException(PasswordSignInError.PASSWORD_INCORRECT);
        }
        limiter.clearPhone(phone);
        if (Long.valueOf(2L).equals(member.getStatus())) {
            throw new PasswordSignInException(PasswordSignInError.ACCOUNT_FROZEN);
        }
        if (Integer.valueOf(2).equals(member.getDelFlag())) {
            throw new PasswordSignInException(PasswordSignInError.ACCOUNT_DELETED);
        }
        try {
            return new SignedIn(appLogin.loginByMember(member, "phone", phone, null,
                    LoginAppUser.CHANNEL_IOS_APP, epoch), member);
        } catch (ServiceException changing) {
            throw new PasswordSignInException(PasswordSignInError.PASSWORD_SIGN_IN_UNAVAILABLE);
        }
    }

    public Status status(Long memberId) {
        String phone = usablePhone(memberId);
        return new Status(enabled, phone != null, enabled && passwords.selectHash(memberId) != null, mask(phone));
    }

    public String sendCode(Long memberId, String address) {
        requireEnabled();
        SmsVerificationService.SendResult sent = sms.send(requirePhone(memberId), address);
        if (!sent.isSuccess()) {
            throw new PasswordSignInException(PasswordSignInError.SMS_NOT_SENT, sent.getMessage(), 0L,
                    smsRefusalCode(sent.getErrorCode()));
        }
        return sent.getMessage();
    }

    /**
     * 2026-12-26 审计#20:短信服务自己的拒绝(发得太勤、今日已达上限)原样转给 App,让它显示对应状态;
     * 其余没发出去的原因仍是 SMS_NOT_SENT。号码只取本人已绑定的,没有号码可填,也就无从探测别人是否注册。
     */
    static String smsRefusalCode(String smsErrorCode) {
        return SmsVerificationService.ERROR_RATE_LIMITED.equals(smsErrorCode)
                || SmsVerificationService.ERROR_DAILY_LIMIT.equals(smsErrorCode) ? smsErrorCode : null;
    }

    /** 设置或修改密码；成功后只剩 current 这一个会话有效。 */
    public Status set(LoginAppUser current, String code, String password, String address) {
        requireEnabled();
        Long memberId = current.getUserId();
        String phone = requirePhone(memberId);
        if (!LoginPasswordRules.acceptable(password, phone)) {
            throw new PasswordSignInException(PasswordSignInError.PASSWORD_INVALID);
        }
        if (!sms.verify(phone, code, address)) {
            throw new PasswordSignInException(PasswordSignInError.SMS_CODE_INCORRECT);
        }
        byte[] hash = SecurityUtils.encryptPassword(password).getBytes(StandardCharsets.US_ASCII);
        transaction.executeWithoutResult(status -> {
            // 与注销、账号合并同一把会员行锁：它们先完成时，这里不能再给已停用的账号写密码。
            memberMapper.lockMemberById(memberId);
            if (!phone.equals(usablePhone(memberId))) {
                throw new PasswordSignInException(PasswordSignInError.PASSWORD_PHONE_REQUIRED);
            }
            passwords.save(memberId, hash);
            // 放在提交前：其他会话结束不了，密码也不改。
            appTokens.endOtherSessions(current);
        });
        return new Status(true, true, true, mask(phone));
    }

    /** 与 /api/login/phone 选人的方式相同。 */
    private UmsMember pickMember(String phone) {
        UmsMember query = new UmsMember();
        query.setPhone(phone);
        List<UmsMember> found = members.selectUmsMemberList(query);
        return found.isEmpty() ? null : found.get(0);
    }

    private String requirePhone(Long memberId) {
        String phone = usablePhone(memberId);
        if (phone == null) {
            throw new PasswordSignInException(PasswordSignInError.PASSWORD_PHONE_REQUIRED);
        }
        return phone;
    }

    /** 未注销会员绑定的、能收短信验证码的号码；没有则为 null。 */
    private String usablePhone(Long memberId) {
        UmsMember member = members.selectUmsMemberById(memberId);
        return member != null && !Integer.valueOf(2).equals(member.getDelFlag())
                && member.getPhone() != null && member.getPhone().matches(PHONE) ? member.getPhone() : null;
    }

    private void requireEnabled() {
        if (!enabled) {
            throw new PasswordSignInException(PasswordSignInError.PASSWORD_SIGN_IN_DISABLED);
        }
    }

    private static void requireNotLocked(long retryAfterSeconds) {
        if (retryAfterSeconds > 0) {
            throw new PasswordSignInException(PasswordSignInError.PASSWORD_LOCKED,
                    PasswordSignInError.PASSWORD_LOCKED.getMessage(), retryAfterSeconds);
        }
    }

    private static String mask(String phone) {
        return phone == null ? null : phone.substring(0, 3) + "****" + phone.substring(7);
    }
}
