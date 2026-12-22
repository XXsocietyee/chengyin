package com.chengyinhub.business.mapper;

import java.util.Date;
import java.util.List;

import org.apache.ibatis.annotations.Param;

import com.chengyinhub.business.domain.monitor.PlayStuckHotspot;

/**
 * r17-L04 玩家卡住巡检(只读聚合,不建表):topic_route_session / topic_route_action /
 * biz_event_log / photo_check_intent / game_runtime_session。
 */
public interface PlayStuckMonitorMapper {

    /** R1 节点停滞:进行中、未完成、update_time 在 [oldest, newest] 内的局,按 (topic, current_node) 分组。peak = 最久停滞分钟。 */
    List<PlayStuckHotspot> selectNodeStalls(@Param("now") Date now, @Param("oldest") Date oldest, @Param("newest") Date newest);

    /** R3 动作失败循环:since 之后 MISTAKE / GAMEPLAY_FAIL 回执,按 (topic, node) 分组。actors = 不同局数,peak = 同一局最多次数。 */
    List<PlayStuckHotspot> selectFailLoops(@Param("since") Date since);

    /** R2 章末哑点 / 死胡同:since 之后的 tap_dead、被挡住的 chapter_continue_tap、flow_dead_end,按 (事件, 章) 分组。actors = 不同玩家数。 */
    List<PlayStuckHotspot> selectDeadTaps(@Param("since") Date since);

    /** R4a 照片判定卡住:IN_FLIGHT / UNKNOWN 且 updated_at 在 [oldest, cutoff) 内的意图数(只看近一段,长期滞留的老 UNKNOWN 不反复告警)。 */
    int countStalePhotoIntents(@Param("cutoff") Date cutoff, @Param("oldest") Date oldest);

    /** R4a 样本 id(最多 20 条),便于排障;不含会员身份。 */
    List<Long> sampleStalePhotoIntentIds(@Param("cutoff") Date cutoff, @Param("oldest") Date oldest);

    /** R4b 高级玩法超时未收口:status=0 且 deadline_at 在 [oldest, now) 内。 */
    int countOverdueRuntimeSessions(@Param("now") Date now, @Param("oldest") Date oldest);

    /** R5 管道失明:since 之后某事件的条数。 */
    int countEventsSince(@Param("eventName") String eventName, @Param("since") Date since);

    /** R5 管道失明:since 之后有动静的进行中局数。 */
    int countActiveSessionsSince(@Param("since") Date since);
}
