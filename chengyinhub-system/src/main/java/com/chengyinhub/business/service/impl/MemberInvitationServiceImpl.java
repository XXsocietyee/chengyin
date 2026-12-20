package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.mapper.MemberInvitationMapper;
import com.chengyinhub.business.service.IMemberInvitationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.Date;
import java.util.concurrent.TimeUnit;

@Service
public class MemberInvitationServiceImpl implements IMemberInvitationService {

    /**
     * 邀请关系只挂在新注册的账号上(G-09 / routes16 B3):游客打开邀请卡后登录才建号,
     * 建号到首页补发 setInviter 之间只有几秒到几分钟;放宽到 24 小时兜住晚回首页的情况。
     * 早于这个窗口的老账号打开别人的邀请卡,不改邀请关系(0 行,与其它失败同一回执)。
     */
    static final long BIND_WINDOW_HOURS = 24;

    @Autowired
    private MemberInvitationMapper memberInvitationMapper;

    @Override
    public boolean bindInviter(Long memberId, String inviterId) {
        if (memberId == null || memberId <= 0 || inviterId == null) {
            return false;
        }

        final Long parsedInviterId;
        try {
            parsedInviterId = Long.valueOf(inviterId.trim());
        } catch (NumberFormatException e) {
            return false;
        }

        if (parsedInviterId <= 0 || parsedInviterId.equals(memberId)) {
            return false;
        }
        Date createdAfter = new Date(System.currentTimeMillis() - TimeUnit.HOURS.toMillis(BIND_WINDOW_HOURS));
        return memberInvitationMapper.bindInviterIfAbsent(memberId, parsedInviterId, createdAfter) == 1;
    }
}
