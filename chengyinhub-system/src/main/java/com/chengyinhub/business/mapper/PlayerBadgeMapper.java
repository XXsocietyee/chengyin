package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;
import com.chengyinhub.business.domain.PlayerBadge;

/**
 * 玩家已获徽章 Mapper
 *
 * @author cy
 * @date 2026-06-21
 */
public interface PlayerBadgeMapper
{
    List<PlayerBadge> selectListByMember(Long memberId);

    int countByMemberAndCode(@Param("memberId") Long memberId,
                             @Param("badgeCode") String badgeCode);

    PlayerBadge selectOne(@Param("memberId") Long memberId, @Param("badgeCode") String badgeCode, @Param("sourceId") Long sourceId);

    int insertPlayerBadge(PlayerBadge playerBadge);

    /** 注销:删除本人的地点类徽章;主题通关徽章(source_type=2)是俱乐部榜的完成信号,保留。 */
    int erasePlaceBadgesByMember(@Param("memberId") Long memberId);
}
