package com.chengyinhub.business.accountlink;

import com.chengyinhub.business.accountlink.mapper.AccountLinkReviewMapper;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.support.MakerCheckerGuard;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.StringUtils;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.regex.Pattern;

/**
 * 两个账号都有内容时的客服申请。只有 {@link AccountLinkService} 在本人短信验证之后才会新建，
 * 后台没有任何按会员号新建的入口。
 */
@Service
public class AccountLinkReviewService {
    /** 本人在未结申请里验证过的号码与传入号码的关系。 */
    public enum PhoneProof { NO_REVIEW, MATCH, DIFFERENT }

    static final int VALID_DAYS = 30;
    private static final int MAX_REASON = 200;
    private static final Pattern LONG_NUMBER = Pattern.compile("\\d{7,}");

    private final AccountLinkReviewMapper mapper;
    private final PiiCryptoService crypto;
    private final boolean enabled;

    public AccountLinkReviewService(AccountLinkReviewMapper mapper, PiiCryptoService crypto,
                                    @Value("${chengyin.account-link.enabled:false}") boolean enabled) {
        this.mapper = mapper;
        this.crypto = crypto;
        this.enabled = enabled;
    }

    /** 调用方必须刚用短信证明 requesterId 持有该号码。已有未结申请则沿用。 */
    void open(Long requesterId, Long otherId, String phone) {
        requireEnabled();
        mapper.expire(requesterId, otherId);
        mapper.open(requesterId, otherId, AccountLinkReview.BOTH_HAVE_DATA, crypto.blindIndex(phone), VALID_DAYS);
    }

    /** 等待客服处理期间购票用：号码必须是本人在未结申请里验证过的那一个。开关关闭时没有任何例外。 */
    public PhoneProof proofOf(Long memberId, String phone) {
        if (!enabled || memberId == null) {
            return PhoneProof.NO_REVIEW;
        }
        List<String> proved = mapper.selectOpenPhoneHashes(memberId);
        if (proved.isEmpty()) {
            return PhoneProof.NO_REVIEW;
        }
        return StringUtils.isNotEmpty(phone) && proved.contains(crypto.blindIndex(phone.trim()))
                ? PhoneProof.MATCH : PhoneProof.DIFFERENT;
    }

    public List<AccountLinkReview> list(String status) {
        requireEnabled();
        return mapper.selectList(status);
    }

    public void reject(Long id, String operator, String reason) {
        requireEnabled();
        MakerCheckerGuard.requireActor(operator, "operator");
        String text = StringUtils.trim(reason);
        if (StringUtils.isEmpty(text) || text.length() > MAX_REASON) {
            throw new ServiceException("请填写驳回原因，最多 200 字");
        }
        if (LONG_NUMBER.matcher(text).find()) {
            throw new ServiceException("驳回原因不能包含手机号等长号码");
        }
        if (mapper.reject(id, operator, text) != 1) {
            throw new ServiceException("申请不存在或已关闭");
        }
    }

    void requireEnabled() {
        if (!enabled) {
            throw new ServiceException(AccountLinkOutcome.DISABLED.getMessage());
        }
    }
}
