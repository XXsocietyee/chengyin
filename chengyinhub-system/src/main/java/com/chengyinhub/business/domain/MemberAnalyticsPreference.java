package com.chengyinhub.business.domain;

import java.util.Date;

/** 会员「使用数据」开关：一人一行，没有行表示沿用配置的缺省值。 */
public class MemberAnalyticsPreference {
    private Long memberId;
    private Boolean enabled;
    private Date changedAt;

    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Boolean getEnabled() { return enabled; }
    public void setEnabled(Boolean enabled) { this.enabled = enabled; }
    public Date getChangedAt() { return changedAt; }
    public void setChangedAt(Date changedAt) { this.changedAt = changedAt; }
}
