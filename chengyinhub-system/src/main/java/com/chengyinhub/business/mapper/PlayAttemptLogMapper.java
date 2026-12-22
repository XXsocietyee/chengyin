package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.PlayAttemptLog;
import org.apache.ibatis.annotations.Param;

import java.util.List;
import java.util.Map;

/**
 * M9 节点级游玩尝试日志 Mapper。
 */
public interface PlayAttemptLogMapper {
    int insertPlayAttemptLog(PlayAttemptLog log);

    /** 城市定向谜题已使用的最高提示级别；0 表示尚未使用提示。 */
    int selectMaxPuzzleHintLevel(@Param("memberId") Long memberId,
            @Param("topicId") Long topicId,
            @Param("nodeId") Long nodeId,
            @Param("activityId") Long activityId);

    /** 一次读回当前主题各谜题已使用的最高提示级别，供重进页面恢复。 */
    List<Map<String, Object>> selectPuzzleHintLevels(@Param("memberId") Long memberId,
            @Param("topicId") Long topicId,
            @Param("activityId") Long activityId);

    /** 返回持久原请求指纹；调用方必须先校验读取授权，再比较指纹后回放。 */
    PlayAttemptLog selectByIdempotencyKey(@Param("idempotencyKey") String idempotencyKey);

    /** Photo: current read, including a prior cached miss, after the original session lock. */
    PlayAttemptLog selectByIdempotencyKeyForUpdate(@Param("idempotencyKey") String idempotencyKey);

    List<PlayAttemptLog> selectPreferenceResults(@Param("memberId") Long memberId,
                                                 @Param("topicId") Long topicId);

    /**
     * r17 #9:本站答错事实(attempt_type=1 且 result=0)的次数与最近一次时间。
     * {@code since} 非空时只数这之后的行(本局开局时间),换一局不继承上一局的错。
     * 返回 {@code wrongCount}(long)与 {@code lastWrongAt}(时间,可空)。
     */
    Map<String, Object> selectAnswerWrongStats(@Param("memberId") Long memberId,
            @Param("topicId") Long topicId,
            @Param("nodeId") Long nodeId,
            @Param("activityId") Long activityId,
            @Param("since") java.util.Date since);

    /** 同上,按节点分组:节点列表一次读回,不逐站查。返回行含 nodeId / wrongCount / lastWrongAt。 */
    List<Map<String, Object>> selectAnswerWrongStatsByTopic(@Param("memberId") Long memberId,
            @Param("topicId") Long topicId,
            @Param("activityId") Long activityId,
            @Param("since") java.util.Date since);

    /** 注销:本人的节点作答记录。先无锁取主键(该表没有会员索引,直接按会员改会锁全表)。 */
    List<Long> selectIdsByMember(@Param("memberId") Long memberId);

    /** 按主键处理 selectIdsByMember 取到的行。 */
    int eraseByIds(@Param("ids") List<Long> ids);
}
