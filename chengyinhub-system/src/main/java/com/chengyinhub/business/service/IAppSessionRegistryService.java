package com.chengyinhub.business.service;

import com.chengyinhub.common.core.domain.model.LoginAppUser;

import java.util.Set;

/** App/小程序会员会话索引与撤销代次。 */
public interface IAppSessionRegistryService
{
    long currentOrCreateEpoch(Long memberId);

    boolean isCurrentEpoch(Long memberId, Long epoch);

    void registerToken(Long memberId, String token, long ttlMillis);

    void unregisterToken(Long memberId, String token);

    /** 会员索引里登记的全部 token UUID（可能含已过期的残留，由调用方按会话缓存是否存在过滤）。 */
    Set<String> listTokens(Long memberId);

    void revokeAll(Long memberId);

    /**
     * 推进代次使该会员的全部会话失效，唯独把 session 原样换到新代次（同一 token、同一剩余时限）。一步完成，中途没有失效窗口。
     *
     * @param session 刚从 Redis 读出的会话；成功后其 sessionEpoch 为新代次
     * @return false = 该会话已不存在或已失效，什么都没改
     */
    boolean endOtherSessions(LoginAppUser session);

    String beginMemberMutation(Long memberId);

    void finishMemberMutation(Long memberId, String mutationId);

    void finishMemberMutationAfterTransaction(Long memberId, String mutationId);
}
