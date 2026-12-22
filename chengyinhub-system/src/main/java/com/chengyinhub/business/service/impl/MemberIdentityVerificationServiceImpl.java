package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.mapper.MemberIdentityVerificationMapper;
import com.chengyinhub.business.service.IMemberIdentityVerificationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 只读身份验证结论。服务商尚未选定(业主待定),本类不调用任何外部服务;
 * 在服务商写入 member_identity_verification 之前,所有人都是「未验证」。
 */
@Service
public class MemberIdentityVerificationServiceImpl implements IMemberIdentityVerificationService {

    private static final Logger log = LoggerFactory.getLogger(MemberIdentityVerificationServiceImpl.class);
    static final int MAX_BATCH = 500;

    @Autowired
    private MemberIdentityVerificationMapper mapper;

    @Override
    public boolean isVerified(Long memberId) {
        if (memberId == null || memberId <= 0) return false;
        return verifiedAmong(Collections.singletonList(memberId)).contains(memberId);
    }

    @Override
    public Set<Long> verifiedAmong(Collection<Long> memberIds) {
        if (memberIds == null || memberIds.isEmpty()) return Collections.emptySet();
        Set<Long> ids = new LinkedHashSet<>();
        for (Long id : memberIds) {
            if (id != null && id > 0) ids.add(id);
            if (ids.size() >= MAX_BATCH) break;
        }
        if (ids.isEmpty()) return Collections.emptySet();
        try {
            List<Long> rows = mapper.selectVerifiedMemberIds(ids);
            return rows == null ? Collections.emptySet() : new HashSet<>(rows);
        } catch (RuntimeException e) {
            // 验证结论读不到时不得放行陌生人即时入队。
            log.warn("身份验证结论读取失败,按未验证处理 exceptionType={}", e.getClass().getSimpleName());
            return Collections.emptySet();
        }
    }
}
