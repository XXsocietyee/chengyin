package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.PhotoCheckIntentRow;
import org.apache.ibatis.annotations.Param;

public interface PhotoCheckIntentMapper {
    int insertPrepared(PhotoCheckIntentRow row);
    PhotoCheckIntentRow selectByKey(@Param("memberId") Long memberId,
            @Param("sessionId") Long sessionId, @Param("actionKey") String actionKey);
    PhotoCheckIntentRow selectByKeyForUpdate(@Param("memberId") Long memberId,
            @Param("sessionId") Long sessionId, @Param("actionKey") String actionKey);
    PhotoCheckIntentRow selectOwned(@Param("id") Long id, @Param("memberId") Long memberId,
            @Param("fingerprint") String fingerprint);
    PhotoCheckIntentRow selectForUpdate(@Param("id") Long id, @Param("fingerprint") String fingerprint);
    int claim(@Param("id") Long id, @Param("memberId") Long memberId, @Param("fingerprint") String fingerprint);
    int saveSnapshot(PhotoCheckIntentRow row);
    int saveResult(PhotoCheckIntentRow row);
    int markUnknown(@Param("id") Long id, @Param("fingerprint") String fingerprint);
    /** 悬空(IN_FLIGHT / UNKNOWN)且 staleSeconds 秒没动过的原意图记成降级结果;不调用模型。 */
    int degradeStale(@Param("id") Long id, @Param("memberId") Long memberId, @Param("fingerprint") String fingerprint,
            @Param("staleSeconds") int staleSeconds, @Param("reason") String reason);
    int countMatchingReceipt(@Param("id") Long id, @Param("fingerprint") String fingerprint,
            @Param("attemptLogId") Long attemptLogId);
    int markApplied(@Param("id") Long id, @Param("fingerprint") String fingerprint,
            @Param("attemptLogId") Long attemptLogId);

    /** 注销:删除本人的拍照机审记录(照片引用与时刻)。 */
    int eraseByMember(@Param("memberId") Long memberId);
}
