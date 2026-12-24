package com.chengyinhub.business.mapper;

import java.util.Collection;
import java.util.List;
import com.chengyinhub.business.domain.PlayPresenceCandidate;
import org.apache.ibatis.annotations.Param;

/**
 * 在场名单的库读写。每次心跳固定条数的 SQL,候选人一律批量查(绝不按人逐条查)。
 * 只写 play_presence_choice 一张表;其余表只读。
 */
public interface PlayPresenceMapper
{
    /** TOPIC 存在且对玩家开放(审核通过 + 用户端上架 + 未删) */
    int countOpenTopic(@Param("topicId") Long topicId);

    /** EVENT:活动在架、未取消、今天在活动日期内,且该会员持有今天有效(已支付 + 报名成功)的报名 */
    int countValidEventEntry(@Param("activityId") Long activityId, @Param("memberId") Long memberId,
            @Param("today") String today);

    /** 本人对该游戏的回答;null = 没问过 */
    Integer selectChoice(@Param("memberId") Long memberId, @Param("scopeKind") String scopeKind,
            @Param("scopeId") String scopeId);

    int upsertChoice(@Param("memberId") Long memberId, @Param("scopeKind") String scopeKind,
            @Param("scopeId") String scopeId, @Param("visible") int visible);

    /**
     * 本人当前所在进行中队伍(招募中 / 已锁定 / 进行中,且没过 expire_time)里的其他已加入成员。
     * now 由服务的时钟给出:PlayTeamExpireTask 晚跑或没跑时,过期队伍也不再算队友。
     */
    List<Long> selectLiveTeammateIds(@Param("memberId") Long memberId, @Param("now") java.util.Date now,
            @Param("limit") int limit);

    /**
     * 一次查齐候选人(含观看者本人那一行,用来读观看者自己的年龄):公开昵称/头像、账号状态、该游戏的回答、
     * 拉黑、互关、同俱乐部、EVENT 当天报名、年龄段。过滤在服务里做,SQL 只给事实。
     */
    List<PlayPresenceCandidate> selectCandidates(@Param("viewerId") Long viewerId,
            @Param("ids") Collection<Long> ids, @Param("scopeKind") String scopeKind,
            @Param("scopeId") String scopeId, @Param("eventId") Long eventId, @Param("today") String today);

    /** 账号注销:删掉这个人的全部回答 */
    int deleteChoicesByMember(@Param("memberId") Long memberId);
}
