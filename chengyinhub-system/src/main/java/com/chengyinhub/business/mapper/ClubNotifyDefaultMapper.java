package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.ClubNotifyDefault;
import com.chengyinhub.business.domain.ClubNotifyDefaultRequest;
import org.apache.ibatis.annotations.Param;

/** club_notify_default / club_notify_default_request 的唯一写入口(只给 ClubNotifyDefaultService 用)。 */
public interface ClubNotifyDefaultMapper {
    ClubNotifyDefault selectByClubId(@Param("clubId") Long clubId);

    ClubNotifyDefault selectByClubIdForUpdate(@Param("clubId") Long clubId);

    /** 首次配置:version=1。主键冲突(并发首写)由调用方按版本冲突处理。 */
    int insertFirst(@Param("clubId") Long clubId, @Param("level") int level, @Param("updateBy") Long updateBy);

    /** 版本 CAS:只有当前版本等于 expectedVersion 才写,版本 +1。 */
    int updateIfVersion(@Param("clubId") Long clubId, @Param("level") int level,
                        @Param("expectedVersion") long expectedVersion, @Param("updateBy") Long updateBy);

    ClubNotifyDefaultRequest selectRequest(@Param("memberId") Long memberId, @Param("requestId") String requestId);

    int insertRequest(ClubNotifyDefaultRequest request);
}
