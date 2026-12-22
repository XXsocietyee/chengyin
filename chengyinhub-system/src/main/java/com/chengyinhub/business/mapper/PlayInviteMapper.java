package com.chengyinhub.business.mapper;

import java.util.Date;
import java.util.List;
import com.chengyinhub.business.domain.PlayInvite;
import org.apache.ibatis.annotations.Param;

/**
 * 一起玩·邀请。只写 play_invite;其余表只读(队伍写入一律走 PlayCrewService / IPlayTeamService)。
 * 时间一律是服务时钟给出的 epoch 毫秒,不用库里的 now(),测试可以拨钟。
 */
public interface PlayInviteMapper
{
    /** 锁住一个正常账号行(启用、未删、未注销);返回 id,不正常 → null。 */
    Long lockActiveAccount(@Param("member") long member);

    PlayInvite selectByRequestKey(@Param("requestKey") String requestKey);

    /** 不加锁读一次(accept 先拿两人 id,再按账号 → 邀请行的锁序加锁)。 */
    PlayInvite selectByRef(@Param("ref") String ref);

    PlayInvite selectByRefForUpdate(@Param("ref") String ref);

    /**
     * 两人之间还开着的邀请,最多一条:me 发出的 SENT 或被拒(到点前对 me 看起来仍是 SENT),或 other 发给 me 的 SENT。
     * 参数 a = me,b = other。
     */
    PlayInvite selectOpenBetween(@Param("a") long a, @Param("b") long b, @Param("nowMs") long nowMs);

    int countSentSince(@Param("sender") long sender, @Param("sinceMs") long sinceMs);

    int countDeclinedSince(@Param("sender") long sender, @Param("receiver") long receiver,
            @Param("sinceMs") long sinceMs);

    int insert(PlayInvite invite);

    /** 条件迁移:只有当前状态在 from 里才改。返回改动行数。 */
    int close(@Param("id") long id, @Param("from") List<String> from, @Param("to") String to,
            @Param("nowMs") long nowMs, @Param("teamId") Long teamId);

    int decline(@Param("id") long id, @Param("nowMs") long nowMs);

    /** 拉黑:两人之间任一方向没到点的邀请全部取消(拒过的保留 declined_ms,24 小时规则照算)。 */
    int cancelBetween(@Param("a") long a, @Param("b") long b, @Param("nowMs") long nowMs);

    /** 发起人关掉了这个游戏:他在这个游戏里发出、还没到点的邀请全部取消。 */
    int cancelSentInScope(@Param("sender") long sender, @Param("scopeKind") String scopeKind,
            @Param("scopeId") String scopeId, @Param("nowMs") long nowMs);

    /**
     * 我的未结邀请(收到的最多 receivedLimit 条 + 发出的最多 sentLimit 条),带对方公开昵称 / 头像;
     * eventId 不为空时再追加一行 SEAT:我所在、这一场、还在招募且有空位的活动队。一条 SQL。
     */
    List<PlayInvite> selectOpen(@Param("member") long member, @Param("nowMs") long nowMs,
            @Param("receivedLimit") int receivedLimit, @Param("sentLimit") int sentLimit,
            @Param("eventId") Long eventId, @Param("now") Date now);

    /** EVENT:发起人所在、这一场、还在招募且有空位的活动队(owner_type=2);没有 → null。 */
    Long selectEventSeat(@Param("member") long member, @Param("eventId") long eventId, @Param("now") Date now);

    /** EVENT:发起人在这一场有进行中的活动队,但已经满员 / 停止招募(接受时区分 TEAM_FULL 与 INVITE_GONE)。 */
    Boolean inFullEventTeam(@Param("member") long member, @Param("eventId") long eventId, @Param("now") Date now);

    /** 发出时存的游戏名:TOPIC 取 cms_topic.name,EVENT 取 cms_activity.name。 */
    String selectTitle(@Param("scopeKind") String scopeKind, @Param("numericId") Long numericId);

    /** 惰性清理:删掉 48 小时前发出的旧行,每次最多 limit 行。 */
    int deleteOlderThan(@Param("beforeMs") long beforeMs, @Param("limit") int limit);

    /** 账号注销:本人发出的与收到的全部删掉。 */
    int deleteByMember(@Param("member") long member);
}
