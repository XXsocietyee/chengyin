package com.chengyinhub.business.service;

import java.util.Collection;
import java.util.Set;

/**
 * 成员身份验证结论(cn 实名 / us ID check 等,地区无关)。只读:是否「已验证」。
 * 读失败、无记录一律按未验证处理(fail-closed)。
 */
public interface IMemberIdentityVerificationService {
    boolean isVerified(Long memberId);

    /** 给定成员里当前已验证的子集;空入参或读失败返回空集合。 */
    Set<Long> verifiedAmong(Collection<Long> memberIds);
}
