package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.TrackDraft;

import org.apache.ibatis.annotations.Param;

import java.util.List;

/**
 * M8 轨迹草稿 Mapper。
 */
public interface TrackDraftMapper {
    int insertTrackDraft(TrackDraft draft);
    TrackDraft selectTrackDraftById(Long id);
    List<TrackDraft> selectTrackDraftList(TrackDraft draft);
    int updateTrackDraft(TrackDraft draft);

    /** 以走代编:只写抽稀后的 WGS-84 几何,source 恒为 WALK。 */
    int insertWalkDraft(TrackDraft draft);
    /** 以走代编:本人未删除的草稿(不含几何大字段)。 */
    List<TrackDraft> selectWalkDraftsByMember(@Param("memberId") Long memberId);
    /** 以走代编:本人的一条(含几何)。 */
    TrackDraft selectWalkDraft(@Param("id") Long id, @Param("memberId") Long memberId);
    /** 删除:清空几何与停靠点并标记已删;只作用于本人 WALK 行。 */
    int purgeWalkDraft(@Param("id") Long id, @Param("memberId") Long memberId);
    /** 撤回定位授权:清空本人全部 WALK 行的几何。 */
    int purgeWalkDraftsByMember(@Param("memberId") Long memberId);
    /** 迷你模板提交成功后标记已转换(仅草稿态)。 */
    int markWalkDraftConverted(@Param("id") Long id, @Param("memberId") Long memberId);
}
