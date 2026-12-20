package com.chengyinhub.business.domain;

import java.time.LocalDateTime;
import java.util.Date;

/** 玩家自己的常客榜参与偏好。没有行 = 参与且从头计;opted_out=1 = 退出(不上榜、不计入)。 */
public class LocalLegendPreference {
    private Long memberId;
    private Integer optedOut;
    /** 重新加入时写入加入当天 00:00(Asia/Shanghai 墙钟);此前的到访不再计入。 */
    private LocalDateTime countedFrom;
    private Date updateTime;

    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Integer getOptedOut() { return optedOut; }
    public void setOptedOut(Integer optedOut) { this.optedOut = optedOut; }
    public LocalDateTime getCountedFrom() { return countedFrom; }
    public void setCountedFrom(LocalDateTime countedFrom) { this.countedFrom = countedFrom; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date updateTime) { this.updateTime = updateTime; }

    public boolean isOptedOut() { return Integer.valueOf(1).equals(optedOut); }
}
