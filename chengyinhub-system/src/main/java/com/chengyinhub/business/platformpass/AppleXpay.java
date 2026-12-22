package com.chengyinhub.business.platformpass;

import com.alibaba.fastjson2.JSONObject;

import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 虚拟支付里由 Apple 收款的订单（iPhone）的共用判定：怎么认、退了多少、退款问询怎么答。
 * 官方规则：这类订单开发者不能主动退款，由用户在 App Store 向 Apple 申请，Apple 决定。
 */
final class AppleXpay {
    static final String REFUND_TEXT = "这笔订单由 Apple 收款，请在 App Store 的购买记录里选中它，点「报告问题」向 Apple 申请退款";
    static final String OPERATOR_TEXT = "这笔订单由 Apple 收款，平台无法退款，需买家自己在 App Store 向 Apple 申请";
    static final String UNCONFIRMED_TEXT = "暂时无法确认这笔订单的收款方，请稍后再试";
    /** 退款问询：微信推来的事件名。 */
    static final String REFUND_QUERY_EVENT = "xpay_subscribe_ios_refund_query_notify";
    /** 产品承诺：购买后 7 天内、没开始可全额退。 */
    static final long REFUND_WINDOW_MS = 7L * 86_400_000L;

    private AppleXpay() { }

    /** query_order 的 order.order_type：7 Apple 支付、8 Apple 退款。 */
    static boolean isApple(JSONObject remote) {
        int type = remote == null ? -1 : remote.getIntValue("order_type", -1);
        return type == 7 || type == 8;
    }

    /** 发货推送用 OutTradeNo，退款推送用 MchOrderId，都是我们的单号。 */
    static String orderNo(JSONObject event) {
        String no = event.getString("OutTradeNo");
        return no == null || no.isBlank() ? event.getString("MchOrderId") : no;
    }

    /**
     * 已退金额（分）；只在渠道状态已是「已退款」时调用，算不出返回 -1。
     * refund_fee 只在退款单上有值，支付单要用「实付 − left_fee」；Apple 单两者都没给时按整单（Apple 对一次性道具只整单退）。
     */
    static long refundedFen(JSONObject remote, long price) {
        long refund = remote.getLongValue("refund_fee", 0);
        if (refund > 0) return refund;
        Long left = remote.getLong("left_fee");
        if (left != null && left >= 0 && left < price) return price - left;
        return isApple(remote) ? price : -1;
    }

    /** 权益从未生效或已收回：没有可保留的，建议退。 */
    static Map<String, Object> answerNoEntitlement() {
        return answer(true, "权益未生效或已收回，建议退款");
    }

    /** 只按两件事实回答：开始了没有、是否还在可退期内。 */
    static Map<String, Object> answer(boolean started, Date deadline, Date now) {
        boolean inWindow = !now.after(deadline);
        return answer(!started && inWindow, (started ? "用户购买后已开始使用" : "用户购买后未开始使用")
                + (inWindow ? "，在购买后 7 天内" : "，已超过购买后 7 天") + (!started && inWindow ? "，建议退款" : "，不建议退款"));
    }

    private static Map<String, Object> answer(boolean refund, String evidence) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("result_code", refund ? 0 : 1);
        out.put("result_info", refund ? "建议退款" : "不建议退款");
        out.put("evidence", evidence);
        return out;
    }

    /** 问询里的订单时间（unix 秒）；本地没有支付时间时兜底。 */
    static Date orderTime(JSONObject event) {
        try {
            long seconds = Long.parseLong(event.getString("order_time"));
            return seconds > 0 ? new Date(seconds * 1000L) : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
