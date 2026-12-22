package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.BizEventLog;
import org.apache.ibatis.annotations.Param;

import java.util.Date;
import java.util.List;

/**
 * r17-L16 §3/§4 连签与日课的只读来源。全部按会员本人过滤，只读，不写任何表。
 * 写入（每日城谜作答）复用 {@link BizEventLogMapper#insertBizEventLog}。
 */
public interface RetentionActivityMapper {

    /** 每日城谜作答（biz_event_log，event_name='daily_question_answer'），idempotency_key 介于 dq:from 与 dq:to 之间。 */
    List<BizEventLog> selectDailyQuestionAnswers(@Param("memberId") Long memberId,
                                                 @Param("actorScope") String actorScope,
                                                 @Param("fromKey") String fromKey,
                                                 @Param("toKey") String toKey);

    /** 路线节点完成（player_node_progress status=1 的打卡日期，yyyy-MM-dd），since 之后。 */
    List<String> selectNodeCompletionDates(@Param("memberId") Long memberId, @Param("since") Date since);

    /** 今日城市签（个人局 game_runtime_session.state_json.dailySign.claimedDate，yyyy-MM-dd），since 之后更新过的局。 */
    List<String> selectDailySignDates(@Param("memberId") Long memberId, @Param("since") Date since);
}
