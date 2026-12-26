package com.chengyinhub.business.domain.vo;

import com.chengyinhub.business.domain.CmsActivity;
import com.fasterxml.jackson.annotation.JsonFormat;

import java.util.Date;

/** 主题详情内活动场次白名单；小程序只依赖 id/name，保留展示所需摘要。 */
public class PublicActivitySummaryVO {
    private Long id;
    private String name;
    private String imgUrl;
    private String addressName;
    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
    private Date startDate;
    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
    private Date endDate;
    /**
     * F-W5-08:主题自己的自办活动壳(generateSelfHostActivity 生成的公开售卖面),不是俱乐部开的场次。
     * 玩家购买仍要用它,所以不从列表里删;俱乐部「接下来」场次列表按此过滤。
     */
    private boolean selfHostShell;
    /** P-19:执行这一场的俱乐部名(cms_activity.club_id),场次卡上写明是谁执行;没有俱乐部为 null。 */
    private String clubName;

    /**
     * F2 P1:当前观看者能否举报这一场。与俱乐部治理举报同一判据(ClubGovernanceServiceImpl#validateReportTarget):
     * 只看场次创建者(cms_activity.member_id),不看主题作者 —— 俱乐部转让后两者可能不同。游客恒为 false。
     */
    private boolean viewerCanReport;

    public boolean isViewerCanReport() { return viewerCanReport; }
    public void setViewerCanReport(boolean viewerCanReport) { this.viewerCanReport = viewerCanReport; }

    /** 举报判据:登录者且不是场次创建者。 */
    public static boolean viewerCanReport(CmsActivity activity, Long viewerMemberId) {
        return activity != null && viewerMemberId != null && viewerMemberId > 0
                && !viewerMemberId.equals(activity.getMemberId());
    }

    public String getClubName() { return clubName; }
    public void setClubName(String clubName) { this.clubName = clubName; }

    /**
     * 场次当地时区(活动列,否则所属系列)(IANA);未声明时不下发,端上不猜。时间字段仍是中国时间文本,
     * 时区已知时同一时刻另给 …Utc(ISO-8601,…Z);未知时这三个键都不出现。
     */
    private String timezone;
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    public String getTimezone() { return timezone; }
    public void setTimezone(String timezone) { this.timezone = timezone; }
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    public String getStartAtUtc() { return timezone == null ? null : com.chengyinhub.business.service.support.ClubEventZone.isoUtc(startDate); }
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    public String getEndAtUtc() { return timezone == null ? null : com.chengyinhub.business.service.support.ClubEventZone.isoUtc(endDate); }

    public static PublicActivitySummaryVO from(CmsActivity source) {
        PublicActivitySummaryVO view = new PublicActivitySummaryVO();
        if (source != null) {
            view.setId(source.getId());
            view.setName(source.getName());
            view.setImgUrl(source.getImgUrl());
            view.setAddressName(source.getAddressName());
            view.setStartDate(source.getStartDate());
            view.setEndDate(source.getEndDate());
        }
        return view;
    }

    /**
     * 带主题上下文的投影。自办壳的判据与建壳/刷壳同源(CmsTopicServiceImpl.ensureSelfHostActivityShell /
     * refreshSelfHostActivity 都按「本主题 + 发布者本人」认壳):发布者本人名下、且没有挂俱乐部
     * (成员限定主题的壳会继承本主题俱乐部)的活动。
     */
    public static PublicActivitySummaryVO from(CmsActivity source, com.chengyinhub.business.domain.CmsTopic topic) {
        PublicActivitySummaryVO view = from(source);
        view.setSelfHostShell(isSelfHostShell(source, topic));
        return view;
    }

    static boolean isSelfHostShell(CmsActivity activity, com.chengyinhub.business.domain.CmsTopic topic) {
        if (activity == null || topic == null || activity.getMemberId() == null
                || !activity.getMemberId().equals(topic.getMemberId())) {
            return false;
        }
        Long clubId = activity.getClubId();
        if (clubId == null || clubId <= 0L) {
            return true;
        }
        return Integer.valueOf(1).equals(topic.getClubMemberOnly()) && clubId.equals(topic.getClubId());
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getImgUrl() { return imgUrl; }
    public void setImgUrl(String imgUrl) { this.imgUrl = imgUrl; }
    public String getAddressName() { return addressName; }
    public void setAddressName(String addressName) { this.addressName = addressName; }
    public Date getStartDate() { return startDate; }
    public void setStartDate(Date startDate) { this.startDate = startDate; }
    public Date getEndDate() { return endDate; }
    public void setEndDate(Date endDate) { this.endDate = endDate; }
    public boolean isSelfHostShell() { return selfHostShell; }
    public void setSelfHostShell(boolean selfHostShell) { this.selfHostShell = selfHostShell; }
}
