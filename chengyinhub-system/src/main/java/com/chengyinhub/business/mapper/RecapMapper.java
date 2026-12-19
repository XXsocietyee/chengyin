package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.RecapSnapshot;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/**
 * 回顾快照与各来源的只读聚合(docs/api/recap.md)。
 *
 * <p>时间口径:recap_snapshot / recap_member_setting / passport_stamp 的 *_utc 列传 UTC;
 * 其它存量表(路线局、漫游、邮票、迷雾、俱乐部)是连接串 GMT+8 的墙钟,参数名带 Db 的一律传 GMT+8 墙钟。
 */
public interface RecapMapper {

    /* ---------- 快照 ---------- */

    RecapSnapshot selectSnapshot(@Param("memberId") Long memberId, @Param("kind") String kind,
                                 @Param("periodKey") String periodKey);

    List<RecapSnapshot> selectSnapshotsByMembers(@Param("memberIds") Collection<Long> memberIds,
                                                 @Param("kind") String kind, @Param("periodKey") String periodKey);

    List<RecapSnapshot> selectRecentGames(@Param("memberId") Long memberId, @Param("limit") int limit);

    /** uk_recap_member_period 幂等:重算覆盖聚合,保留玩家选的照片。 */
    int upsertSnapshot(RecapSnapshot snapshot);

    int updatePhotoChoice(@Param("memberId") Long memberId, @Param("periodKey") String periodKey,
                          @Param("json") String json);

    int purgeTraces(@Param("memberId") Long memberId);

    int upsertPurgedAt(@Param("memberId") Long memberId, @Param("at") LocalDateTime atUtc);

    LocalDateTime selectPurgedAt(@Param("memberId") Long memberId);

    /* ---------- 本局 ---------- */

    /** 键:id / memberId / topicId / status / createTime / completedAt / topicTitle。 */
    Map<String, Object> selectRouteSession(@Param("id") Long id);

    /** 某几局推进过的站点,按首次到达排序。键:sessionId / nodeId / name / lng / lat / arrivedAt。 */
    List<Map<String, Object>> selectSessionStations(@Param("memberId") Long memberId,
                                                    @Param("sessionIds") Collection<Long> sessionIds);

    /* ---------- 时段聚合(GMT+8 墙钟) ---------- */

    /** 时段内完成的局。键同 selectRouteSession。 */
    List<Map<String, Object>> selectCompletedSessions(@Param("memberId") Long memberId,
                                                      @Param("startDb") LocalDateTime startDb,
                                                      @Param("endDb") LocalDateTime endDb);

    int countRoamStamps(@Param("memberId") Long memberId, @Param("startDb") LocalDateTime startDb,
                        @Param("endDb") LocalDateTime endDb);

    /** 机审通过的本人邮票(可作照片引用)。键:id / at。 */
    List<Map<String, Object>> selectApprovedPhotos(@Param("memberId") Long memberId,
                                                   @Param("startDb") LocalDateTime startDb,
                                                   @Param("endDb") LocalDateTime endDb, @Param("limit") int limit);

    /** 只在护照开关打开时调用(此时 passport_stamp 必然已建)。UTC 边界。 */
    int countPassportStamps(@Param("memberId") Long memberId, @Param("startUtc") LocalDateTime startUtc,
                            @Param("endUtc") LocalDateTime endUtc);

    int countFogTiles(@Param("memberId") Long memberId, @Param("startDb") LocalDateTime startDb,
                      @Param("endDb") LocalDateTime endDb);

    /** 漫游发现的 POI。键:poiId / name / at。 */
    List<Map<String, Object>> selectPoiFound(@Param("memberId") Long memberId, @Param("startDb") LocalDateTime startDb,
                                             @Param("endDb") LocalDateTime endDb, @Param("limit") int limit);

    int countPoiFound(@Param("memberId") Long memberId, @Param("startDb") LocalDateTime startDb,
                      @Param("endDb") LocalDateTime endDb);

    Long sumRoamDistance(@Param("memberId") Long memberId, @Param("startDb") LocalDateTime startDb,
                         @Param("endDb") LocalDateTime endDb);

    /** 活动时刻(完成一局 / 结束漫游 / 拍邮票),用于活跃日与人设。最多 limit 条。 */
    List<LocalDateTime> selectActivityTimes(@Param("memberId") Long memberId, @Param("startDb") LocalDateTime startDb,
                                            @Param("endDb") LocalDateTime endDb, @Param("limit") int limit);

    LocalDateTime selectFirstRoamStampAt(@Param("memberId") Long memberId, @Param("startDb") LocalDateTime startDb,
                                         @Param("endDb") LocalDateTime endDb);

    int countClubsJoined(@Param("memberId") Long memberId, @Param("endDb") LocalDateTime endDb);

    /* ---------- 任务候选 ---------- */

    /** 最近完成、还没有 GAME 快照的局 id。 */
    List<Long> selectSessionsWithoutRecap(@Param("sinceDb") LocalDateTime sinceDb, @Param("limit") int limit);

    /** 时段内有活动、还没有该时段快照的会员。 */
    List<Long> selectActiveMembersWithoutSnapshot(@Param("kind") String kind, @Param("periodKey") String periodKey,
                                                  @Param("startDb") LocalDateTime startDb,
                                                  @Param("endDb") LocalDateTime endDb, @Param("limit") int limit);

    /* ---------- 城市日记分组 ---------- */

    /** 键:id / name / memberCount;非正常成员返回 null。 */
    Map<String, Object> selectClubForMember(@Param("clubId") Long clubId, @Param("memberId") Long memberId);

    List<Long> selectClubMemberIds(@Param("clubId") Long clubId, @Param("limit") int limit);

    Map<String, Object> selectTeamForMember(@Param("teamId") Long teamId, @Param("memberId") Long memberId);

    List<Long> selectTeamMemberIds(@Param("teamId") Long teamId, @Param("limit") int limit);

    /** 键:memberId / nickname / avatar。 */
    List<Map<String, Object>> selectMemberCards(@Param("ids") Collection<Long> ids);
}
