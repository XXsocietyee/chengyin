package com.chengyinhub.business.service;

/** App/小程序会员会话索引与撤销代次。 */
public interface IAppSessionRegistryService
{
    long currentOrCreateEpoch(Long memberId);

    boolean isCurrentEpoch(Long memberId, Long epoch);

    void registerToken(Long memberId, String token, long ttlMillis);

    void unregisterToken(Long memberId, String token);

    void revokeAll(Long memberId);

    String beginMemberMutation(Long memberId);

    void finishMemberMutation(Long memberId, String mutationId);

    void finishMemberMutationAfterTransaction(Long memberId, String mutationId);

    /**
     * 本人当前仍有效的登录会话（存在 Redis，不在数据库）：登录时间、到期时间、IP、所在地、浏览器、系统。
     * 给「下载我的数据副本」用；不含令牌本身。没有实现的替身返回空列表。
     */
    default java.util.List<java.util.Map<String, Object>> describeActiveSessions(Long memberId)
    {
        return java.util.Collections.emptyList();
    }
}
