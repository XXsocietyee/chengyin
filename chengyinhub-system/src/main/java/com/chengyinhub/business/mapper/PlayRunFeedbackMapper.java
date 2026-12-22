package com.chengyinhub.business.mapper;

import java.util.List;
import java.util.Map;
import org.apache.ibatis.annotations.Param;

/** qx-c1 #7: post-game feedback facts (play_run_feedback). */
public interface PlayRunFeedbackMapper {
    Map<String, Object> selectByRequest(@Param("memberId") long memberId, @Param("requestId") String requestId);

    int insertFeedback(Map<String, Object> row);

    Long selectRevisionIdBySnapshot(@Param("topicId") long topicId, @Param("contentSha256") String contentSha256);

    /** r17-L16 §7 后台只读列表:按主题 / 内容修订 / 类别过滤,新反馈在前。 */
    List<Map<String, Object>> selectFeedbackList(@Param("topicId") Long topicId,
            @Param("contentRevisionId") Long contentRevisionId, @Param("category") String category);

    /** 注销:删除本人的路线反馈。 */
    int eraseByMember(@Param("memberId") Long memberId);
}
