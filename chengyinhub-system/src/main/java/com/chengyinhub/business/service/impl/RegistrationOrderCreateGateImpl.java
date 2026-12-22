package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.accountlink.AccountLinkReviewService;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.MemberCapability;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.UmsMemberAddress;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.mapper.UmsMemberAddressMapper;
import com.chengyinhub.business.domain.dto.RegistrationQuoteResult;
import com.chengyinhub.business.domain.dto.RegistrationRequest;
import com.chengyinhub.business.service.ICapabilityService;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IMerchantBusinessStatusService;
import com.chengyinhub.business.service.IRegistrationOrderCreateGate;
import com.chengyinhub.business.platformpass.SelfPlayXpayService;
import com.chengyinhub.business.service.IWechatPayService;
import com.chengyinhub.business.service.RegistrationCheckoutException;
import com.chengyinhub.business.service.support.PaymentPlatformGuard;
import com.chengyinhub.common.constant.PurchaseKind;
import com.chengyinhub.common.utils.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;

/** 新建报名的实时门禁；幂等重放由持久化订单证明，不依赖实时规则或支付可用性。 */
@Service
public class RegistrationOrderCreateGateImpl implements IRegistrationOrderCreateGate {

    /** 拍板 2026-10-22:商家可以加入俱乐部,但不能报名俱乐部活动。前端「商家不能报名」同源。 */
    public static final String MERCHANT_CLUB_SIGNUP_MESSAGE = "商家不能报名俱乐部活动";

    private static final String PHONE_REQUIRED_MESSAGE = "请先绑定手机号，再购买";

    /** 不留姓名和电话的自玩开局。默认关。 */
    @Value("${self-play.contactless.enabled:false}")
    private boolean contactlessEnabled;

    @Autowired
    private ICmsRegistrationService registrationService;
    @Autowired
    private ICmsTopicService topicService;
    @Autowired
    private IWechatPayService wechatPayService;
    @Autowired
    private IMerchantBusinessStatusService merchantBusinessStatusService;
    @Autowired
    private ICmsActivityService activityService;
    @Autowired
    private ICapabilityService capabilityService;
    @Autowired
    private UmsMemberMapper umsMemberMapper;
    @Autowired
    private UmsMemberAddressMapper umsMemberAddressMapper;
    @Autowired(required = false)
    private SelfPlayXpayService selfPlayXpay;
    @Autowired(required = false)
    private AccountLinkReviewService accountLinkReviews;

    @Override
    public void validate(Long memberId, RegistrationRequest request) {
        if (request.startsWithoutContact()) {
            // 不收联系方式,所以不查绑定手机号和参与人姓名;0 元单也不看微信支付是否可用。
            // 价格只在建单事务的锁内判一次(SELF_PLAY_NOT_FREE),这里不预判。
            if (!contactlessEnabled) {
                throw new RegistrationCheckoutException(403, "暂不支持免填信息开始", "SELF_PLAY_CONTACTLESS_DISABLED");
            }
            validateBuyer(memberId, request);
            return;
        }
        validateBuyer(memberId, request);
        validatePurchaseProfile(memberId, request.getRealName(), request.getPhone());
        if (Integer.valueOf(1).equals(request.getOwnerType())) {
            CmsTopic topic = topicService.selectCmsTopicById(request.getOwnerId());
            if (topic != null && positive(topic.getSelfPlayPrice())) {
                if (!wechatPayService.isReady()) {
                    throw new RegistrationCheckoutException(503, "支付服务暂不可用，请稍后再试");
                }
                BigDecimal payAmount = topic.getSelfPlayPrice();
                if (StringUtils.isNotBlank(request.getQuoteSign())) {
                    RegistrationQuoteResult current = validateQuote(memberId, request);
                    payAmount = current == null ? null : current.getPayAmount();
                }
                if (positive(payAmount)) {
                    rejectIosVirtual(request.getClientPlatform(), selfPlayReady(request.getOwnerId(), payAmount));
                }
            }
            return;
        }
        validateQuote(memberId, request);
    }

    @Override
    public void validateBuyer(Long memberId, RegistrationRequest request) {
        // 拍板 2026-09-16 #10:商家已打烊/临时闭店时,与其相关的新报名/购票不可下单(已售不受影响,
        // 幂等重放也不走本门禁)。文案与前端入口提示同源,见 IMerchantBusinessStatusService。
        if (merchantBusinessStatusService.isTargetMerchantClosed(
                request.getOwnerType(), request.getOwnerId())) {
            throw new RegistrationCheckoutException(423, IMerchantBusinessStatusService.MERCHANT_CLOSED_MESSAGE);
        }
        if (isClubOwned(request) && capabilityService.hasCapability(memberId, MemberCapability.CAP_MERCHANT)) {
            throw new RegistrationCheckoutException(403, MERCHANT_CLUB_SIGNUP_MESSAGE);
        }
    }

    @Override
    public void validatePurchaseProfile(Long memberId, String realName, String phone) {
        UmsMember member = memberId == null ? null : umsMemberMapper.selectUmsMemberById(memberId);
        if (member == null) {
            throw new RegistrationCheckoutException(400, PHONE_REQUIRED_MESSAGE);
        }
        if (StringUtils.isBlank(member.getPhone())) {
            requireProvedPhone(memberId, phone);
        }
        // 姓名沿用结算页的参与人记录；昵称和自动生成的会员姓名不能证明已补全。
        if (StringUtils.isNotBlank(realName)) {
            java.util.List<UmsMemberAddress> participants = umsMemberAddressMapper.selectOwnedAddressList(memberId);
            if (participants != null) {
                for (UmsMemberAddress participant : participants) {
                    if (participant != null && memberId.equals(participant.getMemberId())
                            && Integer.valueOf(0).equals(participant.getDelFlag())
                            && realName.trim().equals(StringUtils.trim(participant.getFullName()))) {
                        return;
                    }
                }
            }
        }
        throw new RegistrationCheckoutException(400, "请先补全参与人姓名，再购买");
    }

    /** 两个账号等待客服合并期间可以继续购买，但只能用本人在申请里验证过的号码。 */
    private void requireProvedPhone(Long memberId, String phone) {
        AccountLinkReviewService.PhoneProof proof = accountLinkReviews == null
                ? AccountLinkReviewService.PhoneProof.NO_REVIEW : accountLinkReviews.proofOf(memberId, phone);
        if (proof == AccountLinkReviewService.PhoneProof.DIFFERENT) {
            throw new RegistrationCheckoutException(400, "请使用刚才短信验证过的手机号购买",
                    "ACCOUNT_LINK_REVIEW_PHONE_REQUIRED");
        }
        if (proof != AccountLinkReviewService.PhoneProof.MATCH) {
            throw new RegistrationCheckoutException(400, PHONE_REQUIRED_MESSAGE);
        }
    }

    private RegistrationQuoteResult validateQuote(Long memberId, RegistrationRequest request) {
        if (StringUtils.isBlank(request.getQuoteSign())) {
            throw new RegistrationCheckoutException(400, "缺少报价签名，请重新进入报名页");
        }
        // ⚠️ 必须用**完整请求**重算:6 参版本读不到 offerCode,带组合包/礼品价的单会被
        // 算成另一个 quoteSign ⇒ 每次下单都 409。走同一入口也保证促销窗口/资格在建单时刻重判。
        RegistrationQuoteResult current = registrationService.quoteRegistration(memberId, request);
        if (!request.getQuoteSign().equals(current.getQuoteSign())) {
            throw new RegistrationCheckoutException(409, "价格已更新，请重新确认");
        }
        if (positive(current.getPayAmount()) && !wechatPayService.isReady()) {
            throw new RegistrationCheckoutException(503, "支付服务暂不可用，请稍后再试");
        }
        return current;
    }

    private void rejectIosVirtual(String platform, boolean xpayReady) {
        try {
            PaymentPlatformGuard.rejectIosVirtualJsapi(platform, xpayReady);
        } catch (PaymentPlatformGuard.IosVirtualPayRejected rejected) {
            throw new RegistrationCheckoutException(403, rejected.getMessage());
        }
    }

    /** 与路由同一判定（SelfPlayXpayService#eligibleForNewOrder）：ownerType=1 建单恒为自玩通行证。 */
    private boolean selfPlayReady(Long topicId, BigDecimal price) {
        if (selfPlayXpay != null && selfPlayXpay.isIosJsapiAllowed()) return true;
        return selfPlayXpay != null
                && selfPlayXpay.eligibleForNewOrder(PurchaseKind.SELF_PLAY_PASS, 1L, topicId, price);
    }

    /** 报名标的(主题/活动)是否归属某个俱乐部:主题看 cms_topic.club_id,活动看 cms_activity.club_id。 */
    private boolean isClubOwned(RegistrationRequest request) {
        if (request.getOwnerId() == null) return false;
        Long clubId = null;
        if (Integer.valueOf(1).equals(request.getOwnerType())) {
            CmsTopic topic = topicService.selectCmsTopicById(request.getOwnerId());
            clubId = topic == null ? null : topic.getClubId();
        } else if (Integer.valueOf(2).equals(request.getOwnerType())) {
            CmsActivity activity = activityService.selectCmsActivityById(request.getOwnerId());
            clubId = activity == null ? null : activity.getClubId();
        }
        return clubId != null && clubId > 0;
    }

    private boolean positive(BigDecimal amount) {
        return amount != null && amount.compareTo(BigDecimal.ZERO) > 0;
    }
}
