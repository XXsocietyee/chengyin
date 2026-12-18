package com.chengyinhub.business.creator.mapper;

import com.chengyinhub.business.creator.domain.CreatorTemplateLineage;
import org.apache.ibatis.annotations.Param;

import java.util.List;
import java.util.Map;

/** creator_template_lineage 读写。写都带 topic_id + member_id 归属条件,返回影响行数由调用方判定。 */
public interface CreatorTemplateLineageMapper {

    int insertLineage(CreatorTemplateLineage row);

    CreatorTemplateLineage selectByTopicId(@Param("topicId") Long topicId);

    /** 幂等重放:uk_creator_lineage_request(member_id, request_id)。 */
    CreatorTemplateLineage selectByMemberRequest(@Param("memberId") Long memberId, @Param("requestId") String requestId);

    int updateAllowFork(@Param("topicId") Long topicId, @Param("memberId") Long memberId,
                        @Param("allowFork") int allowFork);

    int updateDifficulty(@Param("topicId") Long topicId, @Param("memberId") Long memberId,
                         @Param("difficulty") String difficulty);

    // ── 读面(复刻署名 / 创作者页)。「已发布」= cms_topic 未删除且 published_config_version > 0。 ──

    /** 同一 root 家族里每个城市最早发布的那一份:cityCode / topicId。 */
    List<Map<String, Object>> selectFamilyCities(@Param("rootTopicId") Long rootTopicId);

    /** 同一 root 家族里已发布的复刻数(不含 root 本身)。 */
    int countPublishedFamilyForks(@Param("rootTopicId") Long rootTopicId);

    /** 我的迷你模板(含草稿),最近在前。 */
    List<Map<String, Object>> selectMemberTemplates(@Param("memberId") Long memberId);

    /** 他人基于我的原创模板复刻且已发布的副本。 */
    List<Map<String, Object>> selectPublishedForksOfMember(@Param("memberId") Long memberId);

    /** templates(已发布)/ templatesIncludingDrafts / forks / cities 四个计数。 */
    Map<String, Object> selectMemberCounts(@Param("memberId") Long memberId);

    /** 该会员已发布迷你模板上的游玩会话数与完成数(topic_route_session)。 */
    Map<String, Object> selectMemberPlayCounts(@Param("memberId") Long memberId);
}
