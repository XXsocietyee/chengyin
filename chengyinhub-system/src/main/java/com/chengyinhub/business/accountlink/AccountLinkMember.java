package com.chengyinhub.business.accountlink;

import java.math.BigDecimal;

/** 账号关联只读取的会员字段；身份标识只在内存比较，不进日志与审计。 */
public class AccountLinkMember {
    private Long id;
    private Long userType;
    private String role;
    private String phone;
    private String wxOpenId;
    private String appOpenId;
    private String unionId;
    private String appleId;
    private Integer status;
    private Integer delFlag;
    private String deregisterStatus;
    private BigDecimal balance;
    private Long point;

    /** 正常账号才能关联：冻结、已删除或状态不明一律不可用。 */
    boolean isActive() {
        return Integer.valueOf(1).equals(status) && Integer.valueOf(0).equals(delFlag);
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getUserType() { return userType; }
    public void setUserType(Long userType) { this.userType = userType; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getWxOpenId() { return wxOpenId; }
    public void setWxOpenId(String wxOpenId) { this.wxOpenId = wxOpenId; }
    public String getAppOpenId() { return appOpenId; }
    public void setAppOpenId(String appOpenId) { this.appOpenId = appOpenId; }
    public String getUnionId() { return unionId; }
    public void setUnionId(String unionId) { this.unionId = unionId; }
    public String getAppleId() { return appleId; }
    public void setAppleId(String appleId) { this.appleId = appleId; }
    public Integer getStatus() { return status; }
    public void setStatus(Integer status) { this.status = status; }
    public Integer getDelFlag() { return delFlag; }
    public void setDelFlag(Integer delFlag) { this.delFlag = delFlag; }
    public String getDeregisterStatus() { return deregisterStatus; }
    public void setDeregisterStatus(String deregisterStatus) { this.deregisterStatus = deregisterStatus; }
    public BigDecimal getBalance() { return balance; }
    public void setBalance(BigDecimal balance) { this.balance = balance; }
    public Long getPoint() { return point; }
    public void setPoint(Long point) { this.point = point; }
}
