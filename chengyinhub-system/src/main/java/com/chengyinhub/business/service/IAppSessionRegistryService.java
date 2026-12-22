package com.chengyinhub.business.service;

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

    String beginMemberMutation(Long memberId);

    void finishMemberMutation(Long memberId, String mutationId);

    void finishMemberMutationAfterTransaction(Long memberId, String mutationId);
}
