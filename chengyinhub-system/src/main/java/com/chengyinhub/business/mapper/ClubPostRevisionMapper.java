package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.ClubPostRevision;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/** 编辑历史只追加、只读取；唯一的更新是注销清除本人公开内容时清空正文与图片。 */
public interface ClubPostRevisionMapper {
    int insertClubPostRevision(ClubPostRevision revision);
    List<ClubPostRevision> selectByPostId(@Param("postId") Long postId);

    /** 注销清除本人公开内容:本人帖子(留证中的除外)的修改历史清空。 */
    int eraseByAuthor(@Param("memberId") Long memberId);

    int eraseByPostIds(@Param("ids") List<Long> ids);
}
