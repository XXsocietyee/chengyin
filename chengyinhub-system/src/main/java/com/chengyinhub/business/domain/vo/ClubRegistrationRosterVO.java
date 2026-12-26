package com.chengyinhub.business.domain.vo;

import java.util.Date;
import java.util.List;

/** 俱乐部主理人报名名册的服务端白名单投影。 */
public class ClubRegistrationRosterVO {
    private Long clubId;
    private Long topicId;
    private boolean canRefund;
    private List<Ticket> omsTicketList;
    /** C-13:按场次的实收/已退/净额(分)。仅主理人可见;其他人为 null(不是 0)。 */
    private List<SessionMoney> sessionMoney;

    public Long getClubId() { return clubId; }
    public void setClubId(Long clubId) { this.clubId = clubId; }
    public Long getTopicId() { return topicId; }
    public void setTopicId(Long topicId) { this.topicId = topicId; }
    public boolean isCanRefund() { return canRefund; }
    public void setCanRefund(boolean canRefund) { this.canRefund = canRefund; }
    public List<Ticket> getOmsTicketList() { return omsTicketList; }
    public void setOmsTicketList(List<Ticket> omsTicketList) { this.omsTicketList = omsTicketList; }
    public List<SessionMoney> getSessionMoney() { return sessionMoney; }
    public void setSessionMoney(List<SessionMoney> sessionMoney) { this.sessionMoney = sessionMoney; }

    public static class SessionMoney {
        private Long activityId;
        private String label;
        private boolean cancelled;
        private long paidFen;
        private long refundedFen;
        private long netFen;

        public Long getActivityId() { return activityId; }
        public void setActivityId(Long activityId) { this.activityId = activityId; }
        public String getLabel() { return label; }
        public void setLabel(String label) { this.label = label; }
        public boolean isCancelled() { return cancelled; }
        public void setCancelled(boolean cancelled) { this.cancelled = cancelled; }
        public long getPaidFen() { return paidFen; }
        public void setPaidFen(long paidFen) { this.paidFen = paidFen; }
        public long getRefundedFen() { return refundedFen; }
        public void setRefundedFen(long refundedFen) { this.refundedFen = refundedFen; }
        public long getNetFen() { return netFen; }
        public void setNetFen(long netFen) { this.netFen = netFen; }
    }

    public static class Ticket {
        private Long id;
        private String name;
        private Integer mode;
        private Long totalInventory;
        private Date signupDeadline;
        private Integer teamStatus;
        private List<Registration> cmsRegistrationList;

        public Long getId() { return id; }
        public void setId(Long id) { this.id = id; }
        public String getName() { return name; }
        public void setName(String name) { this.name = name; }
        public Integer getMode() { return mode; }
        public void setMode(Integer mode) { this.mode = mode; }
        public Long getTotalInventory() { return totalInventory; }
        public void setTotalInventory(Long totalInventory) { this.totalInventory = totalInventory; }
        public Date getSignupDeadline() { return signupDeadline; }
        public void setSignupDeadline(Date signupDeadline) { this.signupDeadline = signupDeadline; }
        public Integer getTeamStatus() { return teamStatus; }
        public void setTeamStatus(Integer teamStatus) { this.teamStatus = teamStatus; }
        public List<Registration> getCmsRegistrationList() { return cmsRegistrationList; }
        public void setCmsRegistrationList(List<Registration> cmsRegistrationList) {
            this.cmsRegistrationList = cmsRegistrationList;
        }

        /** 票所属场次的当地时区(场次票 = 活动列,否则系列,否则已发布路线冻结的值;主题票 = 已发布路线冻结的值);当地时区(IANA);未声明不下发,端上不猜。时间字段仍是中国时间文本,同一时刻另给 …Utc(只在时区已知时) */
        private String timezone;
        @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
        public String getTimezone() { return timezone; }
        public void setTimezone(String timezone) { this.timezone = timezone; }
        @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
        public String getSignupDeadlineUtc() { return timezone == null ? null : com.chengyinhub.business.service.support.ClubEventZone.isoUtc(signupDeadline); }
    }

    public static class Registration {
        private Long id;
        private Long memberId;
        private String avatar;
        private String nickname;
        private Integer paymentStatus;
        private Integer verificationStatus;

        public Long getId() { return id; }
        public void setId(Long id) { this.id = id; }
        public Long getMemberId() { return memberId; }
        public void setMemberId(Long memberId) { this.memberId = memberId; }
        public String getAvatar() { return avatar; }
        public void setAvatar(String avatar) { this.avatar = avatar; }
        public String getNickname() { return nickname; }
        public void setNickname(String nickname) { this.nickname = nickname; }
        public Integer getPaymentStatus() { return paymentStatus; }
        public void setPaymentStatus(Integer paymentStatus) { this.paymentStatus = paymentStatus; }
        public Integer getVerificationStatus() { return verificationStatus; }
        public void setVerificationStatus(Integer verificationStatus) {
            this.verificationStatus = verificationStatus;
        }
    }
}
