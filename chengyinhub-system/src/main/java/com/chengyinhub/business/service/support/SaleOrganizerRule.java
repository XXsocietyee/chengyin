package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubLeader;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.mapper.ClubLeaderMapper;
import com.chengyinhub.business.mapper.ClubMapper;

import java.util.List;

/**
 * 开售终检的主办方判据(P-01):冻结阵容里的 ORGANIZER 个数,以及「主题绑定的俱乐部归发布者本人」。
 *
 * <p>开售终检({@code TopicSaleFinalizationServiceImpl.assertOrganizer})与发布前试检查
 * ({@link CitySelfPlaySaleReadiness})都调这里,同一事实只有这一份判断。只读。
 */
public final class SaleOrganizerRule {

    public static final String ROLE_ORGANIZER = "ORGANIZER";

    private SaleOrganizerRule() {
    }

    /** 冻结阵容里 role=ORGANIZER 的条数;阵容为空算 0。 */
    public static int organizerCount(List<CoopOrderLineupSource.LineupEntry> entries) {
        int organizers = 0;
        if (entries != null) for (CoopOrderLineupSource.LineupEntry entry : entries) {
            if (entry != null && ROLE_ORGANIZER.equals(entry.getRole())) organizers++;
        }
        return organizers;
    }

    /** 主题绑定的俱乐部存在、未删除，且其所有人就是主题发布者本人(主理人身份仍有效)。缺任何事实都不算。 */
    public static boolean publishingClubOwnsTopic(CmsTopic topic, ClubMapper clubMapper, ClubLeaderMapper clubLeaderMapper) {
        if (topic == null || clubMapper == null || clubLeaderMapper == null) return false;
        Long clubId = topic.getClubId();
        Long publisher = topic.getMemberId();
        if (clubId == null || clubId <= 0 || publisher == null || publisher <= 0) return false;
        Club club = clubMapper.selectClubById(clubId);
        if (club == null || (club.getDelFlag() != null && club.getDelFlag() != 0)) return false;
        if (!publisher.equals(club.getMemberId())) return false;
        ClubLeader leader = clubLeaderMapper.selectClubLeaderByMemberId(publisher);
        return leader != null && (leader.getStatus() == null || leader.getStatus() == 1);
    }
}
