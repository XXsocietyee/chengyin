package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.MemberAnalyticsPreference;
import org.apache.ibatis.annotations.Param;

import java.util.Date;
import java.util.List;

/** 会员「使用数据」开关。 */
public interface MemberAnalyticsPreferenceMapper {
    MemberAnalyticsPreference selectByMemberId(@Param("memberId") Long memberId);

    /** 本人改开关前锁本人这一行；须在 READ COMMITTED 事务里调用（查不到行时不留间隙锁）。 */
    MemberAnalyticsPreference selectByMemberIdForUpdate(@Param("memberId") Long memberId);

    /** 第一次选择；同一会员并发插入时抛 DuplicateKeyException，由调用方改为按已有行比较。 */
    int insertChoice(@Param("memberId") Long memberId, @Param("enabled") boolean enabled,
                     @Param("changedAt") Date changedAt);

    /** 真的改了取值时才调用（调用方已锁行并比较过旧值）。 */
    int updateChoice(@Param("memberId") Long memberId, @Param("enabled") boolean enabled,
                     @Param("changedAt") Date changedAt);

    /** 账号合并时写保留账号的选择：取值与时间都按调用方给的写（不做「同值不改时间」）。 */
    int writeChoice(@Param("memberId") Long memberId, @Param("enabled") boolean enabled,
                    @Param("changedAt") Date changedAt);

    int deleteByMemberId(@Param("memberId") Long memberId);

    /** 记下待删：本人 before 之前的行为事件与浏览记录（开关 chengyin.analytics.erase-events-on-opt-out.enabled 打开时才用）。 */
    int markEventErasure(@Param("memberId") Long memberId, @Param("before") Date before);

    /** 待删时刻；null = 没有待删（或没有行）。 */
    Date selectEventErasureBefore(@Param("memberId") Long memberId);

    /** 删完后清掉待删；时刻已被新的关闭改过时不清（返回 0）。 */
    int clearEventErasure(@Param("memberId") Long memberId, @Param("before") Date before);

    /** 定时续删：还有待删的会员，最早的在前。 */
    List<Long> selectPendingEventErasures(@Param("limit") int limit);
}
