package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

import java.util.List;
import com.chengyinhub.business.domain.ClubPostComment;

/**
 * 俱乐部动态评论 Mapper 接口
 */
public interface ClubPostCommentMapper
{
    /** 某动态的评论列表(join 作者,del_flag=0,正序) */
    public List<ClubPostComment> selectClubPostCommentList(ClubPostComment clubPostComment);

    public int insertClubPostComment(ClubPostComment clubPostComment);

    public ClubPostComment selectClubPostCommentById(Long id);

    /** 软删评论 del_flag=2 */
    public int deleteClubPostCommentById(Long id);

    /** 更新(审核通过恢复 del_flag=0 等);只更新非空字段 */
    public int updateClubPostComment(ClubPostComment clubPostComment);

    /** 注销清除本人公开内容:有未结审核/举报单的行留证,不公开。 */
    int holdForErasureByMember(@Param("memberId") Long memberId, @Param("now") java.util.Date now);

    /** 留证行中已结案的编号。 */
    java.util.List<Long> selectReleasedHoldIds(@Param("limit") int limit);

    /** 结案后补清留证行;语句自己再查一次是否仍无未结单。 */
    int eraseHeldForErasure(@Param("ids") java.util.List<Long> ids, @Param("now") java.util.Date now);

    int eraseByMember(@Param("memberId") Long memberId);
}
