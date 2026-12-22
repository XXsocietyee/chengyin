package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.PlayNote;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/** 预制人生 note 留言的跨玩家存储。 */
public interface PlayNoteMapper {

    /** 留下一句。撞 uk_member_node = 同一个人在同一站已经留过,调用方据此拒重复。 */
    int insert(PlayNote note);

    /** 本人在这一站已有一行时,用新的一句覆盖(新开的一局再留言);返回改到的行数。 */
    int replaceOwnNote(PlayNote note);

    /** 这一站最近的前几条留言(时间倒序),供 note 段投影 previous / mine。 */
    List<PlayNote> selectRecentByNode(@Param("nodeId") Long nodeId, @Param("limit") int limit);

    /** 本人在这一站那一行(含仅本人可见 del_flag=2);没有返回 null。 */
    PlayNote selectOwnNote(@Param("nodeId") Long nodeId, @Param("memberId") Long memberId);

    /** 注销:删除本人在站点的留言。 */
    int eraseByMember(@Param("memberId") Long memberId);
}
