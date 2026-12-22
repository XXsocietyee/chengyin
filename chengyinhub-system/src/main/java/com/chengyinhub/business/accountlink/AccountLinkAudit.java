package com.chengyinhub.business.accountlink;

/** 合并审计：只记会员号与转移的标识类型，不记手机号或微信/Apple 标识。 */
public record AccountLinkAudit(Long survivorMemberId, Long retiredMemberId, Long requestedByMemberId,
                               String movedIdentifiers) {
}
