package com.chengyinhub.business.service;

import java.util.List;
import com.chengyinhub.business.domain.ClubLeader;

/**
 * 俱乐部主理人(达人)档案 Service 接口
 */
public interface IClubLeaderService
{
    public ClubLeader selectClubLeaderById(Long id);

    /** 按会员ID取主理人档案 */
    public ClubLeader selectClubLeaderByMemberId(Long memberId);

    /** 批量按会员ID取主理人档案:memberId → 档案;没有档案的 memberId 不在表里。 */
    public java.util.Map<Long, ClubLeader> selectClubLeadersByMemberIds(java.util.Collection<Long> memberIds);

    public List<ClubLeader> selectClubLeaderList(ClubLeader clubLeader);

    public int insertClubLeader(ClubLeader clubLeader);

    public int updateClubLeader(ClubLeader clubLeader);

    public int deleteClubLeaderById(Long id);

    public int deleteClubLeaderByIds(Long[] ids);
}
