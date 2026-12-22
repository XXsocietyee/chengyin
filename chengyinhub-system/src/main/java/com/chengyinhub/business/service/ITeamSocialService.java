package com.chengyinhub.business.service;

import java.util.List;
import java.util.Map;

/**
 * r17 L15 组队社交层(roadmap #19):同步会话(领队暂停 / 跟随领队)、团队指认(每人一票 + 复盘)、
 * 内鬼模式(服务端秘密指定一人,终局投票揭晓;熟人队与俱乐部活动先开,导演台可人工接管)。
 *
 * <p>全部按「本人这一场所在的队」取数(play_team owner_type=2,与 roleView 同一口径);
 * 状态只放 Redis 并随队过期(同 TeamTrail 的先例),不新建表。轮询即可,不上 WebSocket。
 * 判题不在这里:团队指认只汇总意见,结案仍由每个人自己的指认组件提交、服务端判定。
 */
public interface ITeamSocialService {

    /** 本人视角的队伍社交状态;不在队伍里只回 available=false。 */
    Map<String, Object> state(Long memberId, Long activityId);

    /** 领队:PAUSE / RESUME / LEAD(上报自己正在看的站,队员据此「跟上领队」)。 */
    Map<String, Object> sync(Long memberId, Long activityId, String action, Long nodeId);

    /** 领队:开 / 关内鬼模式(熟人队或俱乐部活动,在册 ≥3 人);开启即秘密指定。 */
    Map<String, Object> imposter(Long memberId, Long activityId, boolean on);

    /** 领队发起一轮投票:ACCUSE(options = 指认组件里的嫌疑人)或 IMPOSTER(服务端按在册队员出选项)。 */
    Map<String, Object> openVote(Long memberId, Long activityId, String kind, Long nodeId, List<Map<String, Object>> options);

    /** 队员投票(收票前可改);全员投完自动公布。 */
    Map<String, Object> castVote(Long memberId, Long activityId, String voteId, String choice);

    /** 领队提前收票并公布。 */
    Map<String, Object> closeVote(Long memberId, Long activityId, String voteId);

    /** 导演台:本场全部队伍的社交状态(含内鬼是谁);要求俱乐部 EVENT_OPERATE。 */
    Map<String, Object> directorView(Long actorMemberId, Long clubId, Long activityId);

    /** 导演台人工接管:ON / OFF / ASSIGN / GOAL / OPEN_VOTE / CLOSE_VOTE / RESUME。 */
    Map<String, Object> directorAct(Long actorMemberId, Long clubId, Long activityId, Long teamId,
                                    String action, Long targetMemberId, String goal);

    /** 集合点:本队在这一站「第一个人到达」的毫秒(首次调用即落下);无 Redis 时返回 null。 */
    Long rendezvousSince(Long teamId, Long nodeId);
}
