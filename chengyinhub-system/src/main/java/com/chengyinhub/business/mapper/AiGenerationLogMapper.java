package com.chengyinhub.business.mapper;

import java.util.Date;
import java.util.List;

import org.apache.ibatis.annotations.Param;

import com.chengyinhub.business.domain.AiGenerationLog;

/**
 * AI 生成日志 ai_generation_log
 *
 * @author chengyinhub
 */
public interface AiGenerationLogMapper
{
    int insertAiGenerationLog(AiGenerationLog log);

    /**
     * 查询 AI 生成日志列表(后台审计用,只读)
     *
     * @param aiGenerationLog 查询条件(traceId 走 idx_ai_gen_trace 精确匹配)
     * @return 日志列表
     */
    List<AiGenerationLog> selectAiGenerationLogList(AiGenerationLog aiGenerationLog);

    /**
     * 查询 AI 生成日志详情
     *
     * @param id 主键
     * @return 日志
     */
    AiGenerationLog selectAiGenerationLogById(Long id);

    /**
     * 留存到期清理:删 create_time 早于 cutoff 的日志,每批 limit 行(dataRetentionCleanupTask 调用)。
     */
    int deleteAiGenerationLogsBefore(@Param("cutoff") Date cutoff, @Param("limit") int limit);

    /**
     * 清空一个会员在给定场景下的问答摘录(input_brief/output_brief),行本身保留到 180 天到期清理。
     * 「删除我的 AI 对话」传 {@link com.chengyinhub.business.service.ai.AiSceneRouter#CHAT_BIZ_TYPES}。
     * safety_flag 非 0(被安全检测拦下)的行不清,见 XML 注释。
     */
    int clearBriefsByMemberAndBizTypes(@Param("memberId") Long memberId, @Param("bizTypes") List<String> bizTypes);

    /** 同上,覆盖该会员全部场景;只用于账号注销。 */
    int clearAllBriefsByMember(@Param("memberId") Long memberId);
}
