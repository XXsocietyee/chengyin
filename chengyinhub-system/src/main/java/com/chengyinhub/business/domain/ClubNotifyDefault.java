package com.chengyinhub.business.domain;

import java.util.Date;

/** 俱乐部默认通知级别 club_notify_default(一团一行,版本号 CAS)。 */
public class ClubNotifyDefault {
    private Long clubId;
    /** 0=所有消息 1=仅提及我(与 iOS NativeChannelNotificationLevel 同值)。 */
    private Integer level;
    private Long version;
    private Long updateBy;
    private Date updateTime;

    public Long getClubId() { return clubId; }
    public void setClubId(Long clubId) { this.clubId = clubId; }
    public Integer getLevel() { return level; }
    public void setLevel(Integer level) { this.level = level; }
    public Long getVersion() { return version; }
    public void setVersion(Long version) { this.version = version; }
    public Long getUpdateBy() { return updateBy; }
    public void setUpdateBy(Long updateBy) { this.updateBy = updateBy; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date updateTime) { this.updateTime = updateTime; }
}
