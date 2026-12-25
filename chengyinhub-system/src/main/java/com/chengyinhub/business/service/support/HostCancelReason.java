package com.chengyinhub.business.service.support;

import com.chengyinhub.business.service.IWxContentSecurityService;

import java.util.function.Supplier;

/**
 * 主办方取消原因的送检口径。取消会给玩家退款,不能因为文字机审没结论就取消不了:
 * <ul>
 *   <li>固定文案(客户端「我的项目」发的就是它):不是用户写的,不送检;</li>
 *   <li>机审没结论(繁忙 / 不可用 / 需人工复核):照常取消,原话不展示,改用固定文案;</li>
 *   <li>判定违规:拒绝,主办方改写后再取消。</li>
 * </ul>
 * 取消回执按原因比对同一次请求。首次退回固定文案、重试时机审恢复的,用固定文案重试即命中原回执。
 */
public final class HostCancelReason {
    public static final String ACTIVITY = "主办方取消活动";
    public static final String TOPIC = "主办方取消主题";

    private final String text;
    private final String refusal;

    private HostCancelReason(String text, String refusal) {
        this.text = text;
        this.refusal = refusal;
    }

    /** @param check 送检:null = 放行,其余为 {@link IWxContentSecurityService#checkText} 的拦截文案;固定文案不调用 */
    public static HostCancelReason resolve(String reason, String fixed, Supplier<String> check) {
        String own = reason.trim();
        if (fixed.equals(own)) return new HostCancelReason(fixed, null);
        String verdict = check.get();
        if (verdict == null) return new HostCancelReason(own, null);
        if (IWxContentSecurityService.isDetectionUnavailable(verdict)
                || IWxContentSecurityService.REVIEW_REQUIRED.equals(verdict)) {
            return new HostCancelReason(fixed, null);
        }
        return new HostCancelReason(null, verdict);
    }

    /** 写入并展示给玩家的原因;被拒时为 null。 */
    public String getText() { return text; }

    /** 判定违规时给主办方的提示;null = 可以取消。 */
    public String getRefusal() { return refusal; }
}
