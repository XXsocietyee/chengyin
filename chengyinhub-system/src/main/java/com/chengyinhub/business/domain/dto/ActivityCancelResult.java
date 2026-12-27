package com.chengyinhub.business.domain.dto;

/**
 * 主办方取消活动的结果。
 *
 * <p>为什么不是一个 int:原先只返回「退了几单」,含已核销票的单被静默 continue 掉 ——
 * 于是全部单都被跳过时 refundedOrders=0,回执打印「活动已取消(无已付款报名)」,
 * 而实际上有已付款报名、只是一笔都没退。**返回类型表达不了的事,文案就只能撒谎**。
 * 把「待人工处置」提到返回值里,回执才有可能说真话。
 */
public class ActivityCancelResult {

    /** 已自动全额退款的订单数(多票同父订单算一单)。 */
    private final int refundedOrders;

    /** 含已核销票、无法自动退款、留待人工处置的订单数(多票同父订单算一单)。 */
    private final int manualOrders;

    /** 活动取消时同步关闭的待支付报名数；这些订单不再允许支付回调转成成功。 */
    private final int closedPendingOrders;

    /**
     * refundedOrders 里真正退回了钱或积分的订单数(免费单不算)。只用于回给主办方的那句话,
     * 不进取消回执、不进回执哈希;null = 不知道(按已存回执重放的旧结果),文案不得据此说「N 笔全额退款」。
     */
    private final Integer paidRefundedOrders;

    public ActivityCancelResult(int refundedOrders, int manualOrders) {
        this(refundedOrders, manualOrders, 0);
    }

    public ActivityCancelResult(int refundedOrders, int manualOrders, int closedPendingOrders) {
        this(refundedOrders, manualOrders, closedPendingOrders, null);
    }

    public ActivityCancelResult(int refundedOrders, int manualOrders, int closedPendingOrders,
                                Integer paidRefundedOrders) {
        this.refundedOrders = refundedOrders;
        this.manualOrders = manualOrders;
        this.closedPendingOrders = closedPendingOrders;
        this.paidRefundedOrders = paidRefundedOrders;
    }

    public int getRefundedOrders() {
        return refundedOrders;
    }

    public int getManualOrders() {
        return manualOrders;
    }

    public int getClosedPendingOrders() {
        return closedPendingOrders;
    }

    public Integer getPaidRefundedOrders() {
        return paidRefundedOrders;
    }

    /**
     * 回给主办方的取消文案。subject = 「活动」/「主题」。
     * 退款句只数真退了钱或积分的订单;一笔都没有就只说「X已取消」。
     * 按旧回执重放、不知道其中几笔真有付款时,不报笔数,只说已付款的原路退回 —— 免费单也在 refundedOrders 里。
     */
    public String hostMessage(String subject) {
        StringBuilder msg = new StringBuilder(subject).append("已取消");
        if (paidRefundedOrders != null) {
            if (paidRefundedOrders > 0) {
                msg.append(",已为 ").append(paidRefundedOrders).append(" 笔订单全额退款(原路退回,预计1-3个工作日)");
            }
        } else if (refundedOrders > 0) {
            msg.append("，已付款的订单已全额退款(原路退回，预计1-3个工作日)");
        }
        if (manualOrders > 0) {
            msg.append(";另有 ").append(manualOrders)
                    .append(" 笔订单含已核销的票,无法自动退款,平台将人工跟进处理");
        }
        return msg.toString();
    }
}
