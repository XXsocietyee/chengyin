package com.chengyinhub.business.domain;

import java.math.BigDecimal;
import java.util.Date;
import com.fasterxml.jackson.annotation.JsonFormat;
import com.chengyinhub.common.core.domain.BaseEntity;

/**
 * 一次性一口价优惠码对象 cms_promo_code
 */
public class CmsPromoCode extends BaseEntity {
    private static final long serialVersionUID = 1L;

    /** 状态：未使用 */
    public static final int STATUS_UNUSED = 0;
    /** 状态：已使用 */
    public static final int STATUS_USED = 1;
    /** 状态：已作废 */
    public static final int STATUS_VOIDED = 2;

    private Long id;

    /** 优惠码（大写字母+数字） */
    private String code;

    /** 固定一口价（元，默认 0.01） */
    private BigDecimal fixedPrice;

    /** 状态：0=未使用 1=已使用 2=已作废 */
    private Integer status;

    /** 使用人会员ID */
    private Long usedMemberId;

    /** 关联报名/订单ID */
    private Long usedRegistrationId;

    /** 关联订单号 */
    private String usedRegistrationNo;

    /** 使用时间 */
    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
    private Date usedTime;

    /** 只限此会员使用(新人券,migration_20261213);null = 任何人可用 */
    private Long assignedMemberId;

    public Long getAssignedMemberId() {
        return assignedMemberId;
    }

    public void setAssignedMemberId(Long assignedMemberId) {
        this.assignedMemberId = assignedMemberId;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public BigDecimal getFixedPrice() {
        return fixedPrice;
    }

    public void setFixedPrice(BigDecimal fixedPrice) {
        this.fixedPrice = fixedPrice;
    }

    public Integer getStatus() {
        return status;
    }

    public void setStatus(Integer status) {
        this.status = status;
    }

    public Long getUsedMemberId() {
        return usedMemberId;
    }

    public void setUsedMemberId(Long usedMemberId) {
        this.usedMemberId = usedMemberId;
    }

    public Long getUsedRegistrationId() {
        return usedRegistrationId;
    }

    public void setUsedRegistrationId(Long usedRegistrationId) {
        this.usedRegistrationId = usedRegistrationId;
    }

    public String getUsedRegistrationNo() {
        return usedRegistrationNo;
    }

    public void setUsedRegistrationNo(String usedRegistrationNo) {
        this.usedRegistrationNo = usedRegistrationNo;
    }

    public Date getUsedTime() {
        return usedTime;
    }

    public void setUsedTime(Date usedTime) {
        this.usedTime = usedTime;
    }
}
