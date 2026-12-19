package com.chengyinhub.business.access.club;

import com.chengyinhub.business.domain.Club;

/**
 * 俱乐部名册个人资料(手机号、报名实名、证件号)的唯一可见性判据。
 *
 * <p>业主 2026-12-19 #30 / #43:名册个人资料只给<b>俱乐部主理人</b>(club.member_id)看。
 * 副主理人、管理员、领队、核销员都看不到 —— 他们拿到的是昵称和一句替代说明，
 * 不是脱敏号码(脱敏串仍是个人资料的一部分)。管理员可以核销票(见
 * {@code IClubMemberService#isTopicTicketRedeemer}),但核销不需要也不授予个人资料。
 *
 * <p>判据只认服务端的主理人身份，不读请求参数、不读岗位开关(含核销员「可见手机号」历史开关)。
 */
public final class ClubRosterPrivacy {

    /** 非主理人在手机号位置看到的说明。 */
    public static final String OWNER_ONLY_TEXT = "仅主理人可见";

    private ClubRosterPrivacy() {
    }

    public static boolean canReadPersonalData(Club club, Long viewerMemberId) {
        return club != null && club.getMemberId() != null && viewerMemberId != null
                && viewerMemberId > 0 && club.getMemberId().equals(viewerMemberId);
    }

    public static boolean canReadPersonalData(ClubAccessContext access) {
        return access != null && access.getOwnerMemberId() != null && access.getPrincipalMemberId() != null
                && access.getPrincipalMemberId() > 0
                && access.getOwnerMemberId().equals(access.getPrincipalMemberId());
    }
}
