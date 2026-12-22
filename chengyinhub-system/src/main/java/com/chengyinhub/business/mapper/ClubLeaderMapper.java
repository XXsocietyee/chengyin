package com.chengyinhub.business.mapper;

import java.util.List;
import com.chengyinhub.business.domain.ClubLeader;

/**
 * 俱乐部主理人(达人)档案 Mapper 接口
 */
public interface ClubLeaderMapper
{
    public ClubLeader selectClubLeaderById(Long id);

    /** 按会员ID取主理人档案(一人一档) */
    public ClubLeader selectClubLeaderByMemberId(Long memberId);

    /** 按会员锁读主理人行,含已软删的旧行(uk_club_leader_member 一人一行) */
    public ClubLeader selectAnyClubLeaderByMemberIdForUpdate(Long memberId);

    /** 复活该会员软删的旧行(只改 del_flag != 0 的行) */
    public int reviveClubLeader(ClubLeader clubLeader);

    /** 批量版 selectClubLeaderByMemberId(member_id 唯一,del_flag=0)。 */
    public List<ClubLeader> selectClubLeadersByMemberIds(@org.apache.ibatis.annotations.Param("memberIds") List<Long> memberIds);

    public List<ClubLeader> selectClubLeaderList(ClubLeader clubLeader);

    public int insertClubLeader(ClubLeader clubLeader);

    public int updateClubLeader(ClubLeader clubLeader);

    public int deleteClubLeaderById(Long id);

    public int deleteClubLeaderByIds(Long[] ids);
}
