package com.chengyinhub.business.domain.vo;

import com.chengyinhub.business.domain.RegistrationSeatInvitation;

import com.fasterxml.jackson.annotation.JsonIgnore;

import java.util.Date;

/**
 * 单个内含席位的邀请视图。默认不含明文 token；只在「签发/同 requestId 幂等重放」的返回里
 * 由服务端重算后放一次，避免把秘密当成可反复读取的 UI 字段。
 */
public class SeatInvitationVO {

    private Long invitationId;
    private Long registrationId;
    private Integer seatNo;
    private Integer generation;
    private Integer status;
    private String statusLabel;
    private Date expiresAt;
    private Date claimedAt;
    private Long inviteeMemberId;
    private Long serverNow;
    private Boolean originalPaid;
    private Boolean playEligible;
    private Boolean replayed;
    /** 仅签发响应携带；查询/状态/历史接口恒为 null。 */
    private String token;
    /** DEC-F12 B:LINK = 分享链接邀请,PHONE = 按手机号转赠。 */
    private String channel;
    /** 仅购票人视图携带(withRecipient);受让人/状态查询恒为 null。 */
    private String recipientName;
    private String recipientPhoneMasked;
    /** DEC-F12 B 受让人「我的票」卡面:只放主题/场次事实,不带购票人任何资料。 */
    private Long ownerType;
    private Long ownerId;
    private Long topicId;
    private String topicName;
    private String topicCover;
    private Date usableUntil;
    /** 受让人本人自己那一局通关没有;口径同报名票的 topicCompleted / clearState。读不出来为 null,客户端照旧不写。 */
    private Boolean topicCompleted;
    private String clearState;
    /** 主题开了掷骰才有 true,没开为 null;外观同报名票的 lookJson。票夹照它换页、上色。 */
    private Boolean diceOn;
    private String lookJson;
    /** 只给服务端判通关用,不下发。 */
    @JsonIgnore
    private Integer topicProductType;

    /** 只在购票人本人的视图里调用:带上转赠对象的称呼与脱敏号(明文号从不落库,也不回传)。 */
    public SeatInvitationVO withRecipient(RegistrationSeatInvitation row) {
        if (row != null && row.byPhone()) {
            recipientName = row.getRecipientName();
            recipientPhoneMasked = row.getRecipientPhoneMasked();
        }
        return this;
    }

    public static SeatInvitationVO of(RegistrationSeatInvitation row, Date now, boolean originalPaid) {
        SeatInvitationVO vo = new SeatInvitationVO();
        vo.invitationId = row.getId();
        vo.registrationId = row.getRegistrationId();
        vo.seatNo = row.getSeatNo();
        vo.generation = row.getGeneration();
        int effective = effectiveStatus(row, now);
        vo.status = Integer.valueOf(effective);
        vo.statusLabel = label(effective);
        vo.expiresAt = row.getExpiresAt();
        vo.claimedAt = row.getClaimedAt();
        vo.inviteeMemberId = row.getInviteeMemberId();
        vo.serverNow = now == null ? null : Long.valueOf(now.getTime());
        vo.originalPaid = Boolean.valueOf(originalPaid);
        vo.playEligible = Boolean.valueOf(originalPaid
                && effective == RegistrationSeatInvitation.STATUS_CLAIMED);
        vo.replayed = Boolean.FALSE;
        vo.channel = row.byPhone() ? "PHONE" : "LINK";
        return vo;
    }

    /**
     * 只读投影：待领取且已到服务端过期时刻 ⇒ 视为 EXPIRED。GET 不写库；
     * 真正的状态迁移只在带原单行锁的邀请/领取/撤销/释放事务里发生。
     */
    public static int effectiveStatus(RegistrationSeatInvitation row, Date now) {
        if (row == null || row.getStatus() == null) return RegistrationSeatInvitation.STATUS_EXPIRED;
        if (Integer.valueOf(RegistrationSeatInvitation.STATUS_PENDING).equals(row.getStatus())
                && row.getExpiresAt() != null && now != null && !row.getExpiresAt().after(now)) {
            return RegistrationSeatInvitation.STATUS_EXPIRED;
        }
        return row.getStatus();
    }

    public static String label(Integer status) {
        if (status == null) return "UNKNOWN";
        return switch (status) {
            case RegistrationSeatInvitation.STATUS_PENDING -> "PENDING";
            case RegistrationSeatInvitation.STATUS_CLAIMED -> "CLAIMED";
            case RegistrationSeatInvitation.STATUS_CANCELLED -> "CANCELLED";
            case RegistrationSeatInvitation.STATUS_EXPIRED -> "EXPIRED";
            case RegistrationSeatInvitation.STATUS_RELEASED -> "RELEASED";
            default -> "UNKNOWN";
        };
    }

    public Long getInvitationId() { return invitationId; }
    public void setInvitationId(Long value) { invitationId = value; }
    public Long getRegistrationId() { return registrationId; }
    public void setRegistrationId(Long value) { registrationId = value; }
    public Integer getSeatNo() { return seatNo; }
    public void setSeatNo(Integer value) { seatNo = value; }
    public Integer getGeneration() { return generation; }
    public void setGeneration(Integer value) { generation = value; }
    public Integer getStatus() { return status; }
    public void setStatus(Integer value) { status = value; }
    public String getStatusLabel() { return statusLabel; }
    public void setStatusLabel(String value) { statusLabel = value; }
    public Date getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Date value) { expiresAt = value; }
    public Date getClaimedAt() { return claimedAt; }
    public void setClaimedAt(Date value) { claimedAt = value; }
    public Long getInviteeMemberId() { return inviteeMemberId; }
    public void setInviteeMemberId(Long value) { inviteeMemberId = value; }
    public Long getServerNow() { return serverNow; }
    public void setServerNow(Long value) { serverNow = value; }
    public Boolean getOriginalPaid() { return originalPaid; }
    public void setOriginalPaid(Boolean value) { originalPaid = value; }
    public Boolean getPlayEligible() { return playEligible; }
    public void setPlayEligible(Boolean value) { playEligible = value; }
    public Boolean getReplayed() { return replayed; }
    public void setReplayed(Boolean value) { replayed = value; }
    public String getToken() { return token; }
    public void setToken(String value) { token = value; }
    public String getChannel() { return channel; }
    public void setChannel(String value) { channel = value; }
    public String getRecipientName() { return recipientName; }
    public void setRecipientName(String value) { recipientName = value; }
    public String getRecipientPhoneMasked() { return recipientPhoneMasked; }
    public void setRecipientPhoneMasked(String value) { recipientPhoneMasked = value; }
    public Long getOwnerType() { return ownerType; }
    public void setOwnerType(Long value) { ownerType = value; }
    public Long getOwnerId() { return ownerId; }
    public void setOwnerId(Long value) { ownerId = value; }
    public Long getTopicId() { return topicId; }
    public void setTopicId(Long value) { topicId = value; }
    public String getTopicName() { return topicName; }
    public void setTopicName(String value) { topicName = value; }
    public String getTopicCover() { return topicCover; }
    public void setTopicCover(String value) { topicCover = value; }
    public Date getUsableUntil() { return usableUntil; }

    /** 原单下单时复制的当地时区(cms_registration.timezone);当地时区(IANA);未声明不下发,端上不猜。时间字段仍是中国时间文本,同一时刻另给 …Utc(只在时区已知时) */
    private String timezone;
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    public String getTimezone() { return timezone; }
    public void setTimezone(String timezone) { this.timezone = timezone; }
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    public String getUsableUntilUtc() { return timezone == null ? null : com.chengyinhub.business.service.support.ClubEventZone.isoUtc(usableUntil); }
    public void setUsableUntil(Date value) { usableUntil = value; }
    public Boolean getTopicCompleted() { return topicCompleted; }
    public void setTopicCompleted(Boolean value) { topicCompleted = value; }
    public String getClearState() { return clearState; }
    public void setClearState(String value) { clearState = value; }
    public Boolean getDiceOn() { return diceOn; }
    public void setDiceOn(Boolean value) { diceOn = value; }
    public String getLookJson() { return lookJson; }
    public void setLookJson(String value) { lookJson = value; }
    @JsonIgnore
    public Integer getTopicProductType() { return topicProductType; }
    @JsonIgnore
    public void setTopicProductType(Integer value) { topicProductType = value; }
}
