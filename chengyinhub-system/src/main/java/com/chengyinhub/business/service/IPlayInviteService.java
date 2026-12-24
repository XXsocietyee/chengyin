package com.chengyinhub.business.service;

import java.util.List;
import java.util.Map;
import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.domain.vo.PlayPresenceView;
import com.chengyinhub.business.service.support.PlayCrewService;

/**
 * 一起玩·邀请、拉黑、举报(从在场名单里的一个人出发)。合同见 docs/api/play-invites.md。
 * 对外永远不出现会员 id:人用 personRef(在场名单给的),邀请用随机 inviteId。
 */
public interface IPlayInviteService
{
    /** 发邀请。同一 requestId 重试拿回同一条邀请。 */
    Map<String, Object> send(Long memberId, String requestId, PlayPresenceScope scope, String personRef);

    /** 我收到的与我发出的、还开着的邀请。开关关着时两个都是空数组。 */
    Map<String, Object> open(Long memberId);

    /** 接受:进发起人的免费队(没有就新建)或 EVENT 时进发起人的活动队。回队伍视图(同 play-crew.md)。 */
    PlayCrewService.View accept(Long memberId, String inviteId);

    /** 被邀请人拒绝。开关关着也能用。 */
    Map<String, Object> decline(Long memberId, String inviteId);

    /** 发起人撤回。开关关着也能用。 */
    Map<String, Object> cancel(Long memberId, String inviteId);

    /** 拉黑名单里的一个人(走既有 im_block),并取消两人之间开着的邀请。开关关着也能用。 */
    Map<String, Object> block(Long memberId, PlayPresenceScope scope, String personRef);

    /** 举报名单里的一个人(走既有社区举报 MEMBER,进同一个审核台,带上游戏)。开关关着也能用。 */
    Map<String, Object> report(Long memberId, PlayPresenceScope scope, String personRef, String reason, String note);

    /**
     * 在场名单回答里填 people[].invite 与 invites。最多一条 SQL,不按人查。
     *
     * @param personIds 与 view.people 一一对应的会员 id(只在服务端内部)
     */
    void decorate(long viewerId, PlayPresenceScope scope, List<Long> personIds, PlayPresenceView view);

    /** 发起人关掉了这个游戏(presence/leave):他在这个游戏里发出的开着的邀请一起取消。 */
    void senderLeft(long memberId, PlayPresenceScope scope);

    /** 账号注销:本人发出与收到的邀请行全部删掉。 */
    void eraseMember(Long memberId);

    /** 业务拒绝:code 是信封 code,errorCode 给 App 分支用。文案不含任何人的信息。 */
    class PlayInviteException extends RuntimeException
    {
        private static final long serialVersionUID = 1L;

        public static final String GONE = "INVITE_GONE";
        public static final String TEAM_FULL = "TEAM_FULL";
        public static final String ALREADY_IN_TEAM = "ALREADY_IN_TEAM";
        public static final String LIMIT = "INVITE_LIMIT";
        public static final String PERSON_UNAVAILABLE = "PERSON_UNAVAILABLE";
        public static final String BAD_REQUEST = "INVITE_BAD_REQUEST";
        public static final String OFF = "PLAY_TOGETHER_OFF";

        private final int code;
        private final String errorCode;

        public PlayInviteException(int code, String errorCode, String message)
        {
            super(message, null, false, false);
            this.code = code;
            this.errorCode = errorCode;
        }

        public static PlayInviteException gone() { return new PlayInviteException(404, GONE, "邀请已失效"); }
        public static PlayInviteException teamFull() { return new PlayInviteException(409, TEAM_FULL, "队伍已满"); }
        public static PlayInviteException alreadyInTeam()
        {
            return new PlayInviteException(409, ALREADY_IN_TEAM, "你已经在一个队伍里，请先退出");
        }
        public static PlayInviteException limit() { return new PlayInviteException(429, LIMIT, "邀请太频繁，请稍后再试"); }
        /** 拉黑、隐藏、年龄、已离开、24 小时内被拒过、personRef 不对:同一个码、同一句话。 */
        public static PlayInviteException personUnavailable()
        {
            return new PlayInviteException(404, PERSON_UNAVAILABLE, "这位玩家暂时不在名单里");
        }
        public static PlayInviteException badRequest() { return new PlayInviteException(400, BAD_REQUEST, "参数有误"); }
        public static PlayInviteException off() { return new PlayInviteException(404, OFF, "功能未开放"); }

        public int getCode() { return code; }
        public String getErrorCode() { return errorCode; }
    }
}
