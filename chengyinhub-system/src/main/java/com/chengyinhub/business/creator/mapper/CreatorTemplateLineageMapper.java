package com.chengyinhub.business.creator.mapper;

import com.chengyinhub.business.creator.domain.CreatorTemplateLineage;
import org.apache.ibatis.annotations.Param;

/** creator_template_lineage 读写。写都带 topic_id + member_id 归属条件,返回影响行数由调用方判定。 */
public interface CreatorTemplateLineageMapper {

    int insertLineage(CreatorTemplateLineage row);

    CreatorTemplateLineage selectByTopicId(@Param("topicId") Long topicId);

    int updateAllowFork(@Param("topicId") Long topicId, @Param("memberId") Long memberId,
                        @Param("allowFork") int allowFork);

    int updateDifficulty(@Param("topicId") Long topicId, @Param("memberId") Long memberId,
                         @Param("difficulty") String difficulty);
}
