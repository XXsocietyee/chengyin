package com.chengyinhub.business.domain;

/**
 * 俱乐部主理人 → 商家合作邀约对外的 5 个状态(业主 2026-12-19 #44 / Q8)。
 *
 * <p>库里仍存整数 {@code coop_invite.status}(0 待确认 1 已接受 2 已拒绝 3 已撤回 4 已顶替 5 已过期),
 * 本枚举只是读侧的命名投影,不改存量值:
 * <ul>
 *   <li>INVITED   ← 0(待确认，创建后最迟 72h 过期)</li>
 *   <li>ACCEPTED  ← 1</li>
 *   <li>DECLINED  ← 2</li>
 *   <li>WITHDRAWN ← 3(发起方撤回;行保留为 WITHDRAWN，从不删除)</li>
 *   <li>EXPIRED   ← 5(72h 未处理，由 coopInviteExpireTask 每 10 分钟终态化)与 4(同槽已有其他商家接受，
 *       这条邀约不可再处理，对受邀方等同过期;原始 status 仍随行下发，需要区分时看 status)</li>
 * </ul>
 */
public enum CoopInviteState {
    INVITED, ACCEPTED, DECLINED, EXPIRED, WITHDRAWN;

    /** 待确认邀约的生存期(小时)。SQL 侧 INTERVAL 72 HOUR 必须与它同值。 */
    public static final long PENDING_TTL_HOURS = 72L;

    /** 未知或空 status 返回 null(不臆造状态)。 */
    public static CoopInviteState fromStatus(Integer status) {
        if (status == null) return null;
        switch (status) {
            case 0: return INVITED;
            case 1: return ACCEPTED;
            case 2: return DECLINED;
            case 3: return WITHDRAWN;
            case 4:
            case 5: return EXPIRED;
            default: return null;
        }
    }

    /** 命名状态;未知时为 null。 */
    public static String nameOf(Integer status) {
        CoopInviteState state = fromStatus(status);
        return state == null ? null : state.name();
    }
}
