package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.domain.vo.PlayPresenceView;

/**
 * 一起玩·在场名单:谁现在也开着这个游戏(只列本人同意被看到的人,队友例外)。
 * 见 docs/api/play-presence.md。
 */
public interface IPlayPresenceService
{
    /**
     * 「我在这」+ 取名单。visible 只在玩家刚回答或改回答时传。
     *
     * @throws PlayPresenceException 开关关 / 游戏不存在或无权 / 限流
     */
    PlayPresenceView heartbeat(Long memberId, PlayPresenceScope scope, Boolean visible);

    /** 游戏关掉时离开名单。 */
    void leave(Long memberId, PlayPresenceScope scope);

    /**
     * 给后续邀请 PR:把这位观看者手里的 personRef 换回会员 id。只认「现在仍在场、且这位观看者此刻仍能看到」的人,
     * 当前 10 分钟窗口和上一个窗口都认。认不出 → null。不记录观看者在场。
     */
    Long resolvePersonRef(Long viewerId, PlayPresenceScope scope, String personRef);

    /**
     * 拉黑 / 举报用:只证明「这个 personRef 确实是发给这位观看者、指向这个人的」(当前或上一个 10 分钟窗口),
     * 不套名单规则、不看开关 —— 开关关着、对方刚改成不让看,也照样能拉黑或举报。
     * 候选人:这份名单里最近在场的人 + 观看者现在的队友。认不出 → null。不记录观看者在场。
     */
    Long resolveShownPersonRef(Long viewerId, PlayPresenceScope scope, String personRef);

    /** 账号注销:删掉这个人的全部回答,并把他从所有在场名单里摘掉。 */
    void eraseMember(Long memberId);

    /** 业务拒绝:code 是信封 code(400 / 404 / 429),errorCode 给 App 分支用。文案不含任何人的信息。 */
    class PlayPresenceException extends RuntimeException
    {
        private static final long serialVersionUID = 1L;

        public static final String OFF = "PLAY_TOGETHER_OFF";
        public static final String BAD_SCOPE = "PLAY_SCOPE_INVALID";
        public static final String NOT_FOUND = "PLAY_SCOPE_NOT_FOUND";
        public static final String RATE_LIMITED = "PLAY_PRESENCE_RATE_LIMITED";

        private final int code;
        private final String errorCode;
        private final boolean choiceSaved;

        public PlayPresenceException(int code, String errorCode, String message, boolean choiceSaved)
        {
            super(message, null, false, false);
            this.code = code;
            this.errorCode = errorCode;
            this.choiceSaved = choiceSaved;
        }

        public static PlayPresenceException off(boolean choiceSaved)
        {
            return new PlayPresenceException(404, OFF, "功能未开放", choiceSaved);
        }

        public static PlayPresenceException badScope()
        {
            return new PlayPresenceException(400, BAD_SCOPE, "参数有误", false);
        }

        public static PlayPresenceException notFound()
        {
            return new PlayPresenceException(404, NOT_FOUND, "游戏不存在", false);
        }

        public static PlayPresenceException rateLimited()
        {
            return new PlayPresenceException(429, RATE_LIMITED, "操作太频繁,请稍后再试", false);
        }

        public int getCode() { return code; }
        public String getErrorCode() { return errorCode; }
        public boolean isChoiceSaved() { return choiceSaved; }
    }
}
