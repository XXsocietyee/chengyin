package com.chengyinhub.business.domain.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * 报名请求对象
 *
 * @author webxh
 * @date 2025-09-02
 */
public class RegistrationRequest {

    /** 类型1、主题  2、活动 */
    @NotNull(message = "活动类型不能为空")
    @Schema(description = "活动类型", example = "类型1、主题  2、活动 ")
    private Integer ownerType;

    /** 主题ID/活动ID */
    @NotNull(message = "主题/活动ID不能为空")
    @Schema(description = "主题/活动ID", example = "1")
    private Long ownerId;

    /** 票种ID（单票模式必填，多票模式可空） */
    @Schema(description = "票种ID", example = "1")
    private Long ticketId;

    /** 多票模式：tickets 数组（每项 = 一张票种 + 数量 + 参与日期） */
    @Schema(description = "多票数组")
    private List<RegistrationTicketItem> tickets;

    /** 报名姓名 */
    @Schema(description = "姓名", example = "张三")
    private String realName;

    /** 联系电话 */
    @Schema(description = "手机号", example = "18812341234")
    private String phone;

    /** 邮箱 */
    @Schema(description = "邮箱", example = "example@qq.com")
    private String email;

    /** 地址 */
    @Schema(description = "地址", example = "上海市人民广场")
    private String address;

    /** 地址ID */
    @Schema(description = "地址ID", example = "1")
    private Long addressId;



    /** 是否使用积分支付 */
    @Schema(description = "是否使用积分支付", example = "0不使用 1使用")
    private Integer isUsePoint;

    /** 本期票源俱乐部标记；仅在支付成功且仍处售票窗时才冻结为 club 归因。 */
    @Schema(description = "本期票源俱乐部ID；无标记归平台")
    private Long sourceClubId;

    /** 专属链接/邀请码原文，仅用于本期票源审计。 */
    @Size(max = 64, message = "票源标记长度不能超过64个字符")
    @Schema(description = "本期售票来源标记")
    private String sourceChannelCode;

    /** 报价签名（M0-1 实扣报价一致）：来自 /api/registration/quote 的 quoteSign，
     *  下单时携带；后端重算当前报价签名比对，不一致返回 409 促使前端重新报价。为空=兼容旧版跳过校验。 */
    @Schema(description = "报价签名(quote 接口返回)", example = "e10adc...")
    private String quoteSign;
    /** 小程序 wx.getSystemInfoSync().platform。iOS 虚拟票在虚拟支付未开通时拒绝 JSAPI。 */
    private String clientPlatform;

    public String getQuoteSign() {
        return quoteSign;
    }

    public void setQuoteSign(String quoteSign) {
        this.quoteSign = quoteSign;
    }

    public String getClientPlatform() { return clientPlatform; }

    public void setClientPlatform(String clientPlatform) { this.clientPlatform = clientPlatform; }

    /**
     * 选择的组合包/礼品业务码（促销供给）。客户端<b>只给业务码</b>,价格与适用性全部服务端读配置判定。
     *
     * <p>空 = 不使用组合包/礼品价;触发式优惠(完局限时/首关)不需要本字段,由服务端按事实判定。
     * 报名不做赠送:收礼人不在本请求内,避免客户端改受益人。
     */
    @Size(max = 64, message = "优惠码长度不能超过64个字符")
    @Schema(description = "组合包/礼品业务码(可选)")
    private String offerCode;

    /** 一次性一口价优惠码（可选，后台生成，核销后实付固定一口价） */
    @Size(max = 32, message = "优惠码长度不能超过32个字符")
    @Schema(description = "一次性一口价优惠码(可选)")
    private String promoCode;

    /**
     * 促销报价指纹:来自 /api/registration/quote 的 {@code marketingSign}。
     *
     * <p>下单时服务端用**同一份入参**重算促销,与本值比对;不一致(促销配置/资格/金额/版本变了)
     * 一律 409 让前端重新报价 —— 绝不用客户端回传的金额。为空且本次确有促销生效同样 409。
     * 无促销生效时为空是合法的(与旧客户端兼容,不影响既有报价=实付)。
     */
    @Size(max = 128, message = "促销报价指纹长度不能超过128个字符")
    @Schema(description = "促销报价指纹(quote 接口返回)")
    private String marketingSign;

    public String getOfferCode() {
        return offerCode;
    }

    public void setOfferCode(String offerCode) {
        this.offerCode = offerCode == null || offerCode.trim().isEmpty() ? null : offerCode.trim();
    }

    public String getPromoCode() {
        return promoCode;
    }

    public void setPromoCode(String promoCode) {
        this.promoCode = promoCode == null || promoCode.trim().isEmpty() ? null : promoCode.trim().toUpperCase();
    }

    public String getMarketingSign() {
        return marketingSign;
    }

    public void setMarketingSign(String marketingSign) {
        this.marketingSign = marketingSign == null || marketingSign.trim().isEmpty()
                ? null : marketingSign.trim();
    }

    /** BE-03 幂等键：每个结账意图生成一次，网络重试必须复用；服务端不生成兜底键。 */
    @NotBlank(message = "报名幂等键不能为空")
    @Size(max = 64, message = "幂等键长度不能超过64个字符")
    @Schema(description = "幂等键(前端每次结账生成的 UUID)", example = "a1b2c3d4-...")
    private String requestId;

    /**
     * 支付渠道:"APP" = 原生 App 支付(trade_type=APP);其余/为空 = 小程序 JSAPI。
     *
     * ★ 渠道必须在**建单时**就定,不能建完 JSAPI 单再改走 App:
     *   同一个 outTradeNo 在微信侧只能对应一种 trade_type,重复下单会被拒。
     */
    private String payChannel;

    /**
     * 不留姓名和电话的自玩开局(契约 docs/api/contactless-start.md)。只对 ownerType=1 + payChannel=APP 生效,
     * 且本单必须为 0 元;其他组合一律按原规则处理,姓名、电话、单独同意都照旧要求。
     */
    @Schema(description = "不留姓名和电话的自玩开局(仅 ownerType=1 且 payChannel=APP)")
    private Boolean contactless;

    /** 候补 offer；必须与 token 成对提交，仅服务端 OFFERED 状态可认领。 */
    private Long waitlistOfferId;
    private String waitlistOfferToken;

    public String getRequestId() {
        return requestId;
    }

    public void setRequestId(String requestId) {
        this.requestId = requestId == null || requestId.trim().isEmpty() ? null : requestId.trim();
    }


    public Integer getOwnerType() {
        return ownerType;
    }

    public void setOwnerType(Integer ownerType) {
        this.ownerType = ownerType;
    }

    public Long getOwnerId() {
        return ownerId;
    }

    public void setOwnerId(Long ownerId) {
        this.ownerId = ownerId;
    }

    public Long getTicketId() {
        return ticketId;
    }

    public void setTicketId(Long ticketId) {
        this.ticketId = ticketId;
    }

    public String getRealName() {
        return realName;
    }

    public void setRealName(String realName) {
        this.realName = realName;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getAddress() {
        return address;
    }

    public void setAddress(String address) {
        this.address = address;
    }

    public Long getAddressId() {
        return addressId;
    }

    public void setAddressId(Long addressId) {
        this.addressId = addressId;
    }

    public Integer getIsUsePoint() {
        return isUsePoint;
    }

    public void setIsUsePoint(Integer isUsePoint) {
        this.isUsePoint = isUsePoint;
    }

    public Long getSourceClubId() {
        return sourceClubId;
    }

    public void setSourceClubId(Long sourceClubId) {
        this.sourceClubId = sourceClubId;
    }

    public String getSourceChannelCode() {
        return sourceChannelCode;
    }

    public void setSourceChannelCode(String sourceChannelCode) {
        this.sourceChannelCode = sourceChannelCode == null || sourceChannelCode.trim().isEmpty()
                ? null : sourceChannelCode.trim();
    }

    public List<RegistrationTicketItem> getTickets() {
        return tickets;
    }

    public void setTickets(List<RegistrationTicketItem> tickets) {
        this.tickets = tickets;
    }


    public String getPayChannel() {
        return payChannel;
    }

    public void setPayChannel(String payChannel) {
        this.payChannel = payChannel;
    }

    public Boolean getContactless() { return contactless; }
    public void setContactless(Boolean contactless) { this.contactless = contactless; }

    /** 本请求是否走「不留姓名和电话」的自玩开局。判据只有这一处。 */
    public boolean startsWithoutContact() {
        return Boolean.TRUE.equals(contactless) && Integer.valueOf(1).equals(ownerType)
                && "APP".equalsIgnoreCase(payChannel);
    }

    /** 客户端多传的联系方式直接丢弃:不落库,也不进幂等指纹。 */
    public void dropContact() {
        realName = null;
        phone = null;
        email = null;
        address = null;
        addressId = null;
    }

    @JsonIgnore
    @Schema(hidden = true)
    @AssertTrue(message = "姓名不能为空")
    public boolean isRealNamePresentOrNotNeeded() {
        return startsWithoutContact() || realName != null && !realName.trim().isEmpty();
    }

    @JsonIgnore
    @Schema(hidden = true)
    @AssertTrue(message = "手机号不能为空")
    public boolean isPhonePresentOrNotNeeded() {
        return startsWithoutContact() || phone != null && !phone.trim().isEmpty();
    }

    public Long getWaitlistOfferId() { return waitlistOfferId; }
    public void setWaitlistOfferId(Long waitlistOfferId) { this.waitlistOfferId = waitlistOfferId; }
    public String getWaitlistOfferToken() { return waitlistOfferToken; }
    public void setWaitlistOfferToken(String waitlistOfferToken) {
        this.waitlistOfferToken = waitlistOfferToken == null || waitlistOfferToken.trim().isEmpty()
                ? null : waitlistOfferToken.trim();
    }

    /** F12 亲子票:儿童年龄(只要年龄,不要姓名);非亲子票不传。 */
    private Integer childAge;

    public Integer getChildAge() { return childAge; }
    public void setChildAge(Integer childAge) { this.childAge = childAge; }
}
