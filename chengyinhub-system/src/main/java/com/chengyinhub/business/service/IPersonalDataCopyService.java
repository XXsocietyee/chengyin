package com.chengyinhub.business.service;

import java.io.IOException;
import java.io.OutputStream;
import java.util.Date;

/**
 * 「下载我的数据副本」。申请前的本人确认（短信 / 微信 / iPhone 微信 / Apple）由调用方用 MemberFreshProofService 完成；
 * 本服务只处理申请记录、下载次数与副本内容，且一切按调用者本人的会员 id。
 *
 * <p>{@code sessionKey} 是当前登录会话的令牌标识（LoginAppUser.token）。申请时记下它的 SHA-256，
 * 只有同一个会话能下载；别的会话（另一台设备、重装后的新登录、被盗的旧会话）看得到申请但下载不了，需要重新申请。
 */
public interface IPersonalDataCopyService {

    /** 同一客户端幂等键的已有申请（重试回放用，不需要重新确认本人）；没有返回 null。 */
    Status findReplay(Long memberId, String clientRequestId, String sessionKey);

    /**
     * 新建申请（调用方已验过本人），绑定到 sessionKey。还有一份没下载过、仍有效的申请时不新建，改绑到 sessionKey 后返回它。
     * 30 天内下载过的申请满 3 份抛 PersonalDataCopyException（没下载过的不算）；
     * 同一会员的并发申请在事务里排队，「30 天 3 次」不会被同时到达的两个请求冲破。
     */
    Status request(Long memberId, String clientRequestId, String sessionKey, String proofMethod);

    /** 最近一次申请；从未申请返回 null。 */
    Status status(Long memberId, String sessionKey);

    /**
     * 占用一次下载：只认本人的申请编号、做确认的同一会话、未过期、次数未用完。先查后占，被拒不消耗次数。
     *
     * @return 申请行 id，文件没写完时交给 {@link #refundDownload}
     */
    long openDownload(Long memberId, String requestNo, String sessionKey);

    /** 文件没写完（连接断开、读库失败）：退回 {@link #openDownload} 占用的那一次。 */
    void refundDownload(Long memberId, long requestId);

    /** 现查现写：按白名单分页读取本人数据，流式写出一个 JSON 文件。 */
    default void writeCopy(Long memberId, OutputStream out) throws IOException {
        writeCopy(memberId, out, null, 0L);
    }

    /**
     * 同上，从分页段 fromSection 里 id 大于 fromId 的行开始（续下上一份没写完的文件；fromSection 为 null = 从头）。
     * 一个文件到行数或字节上限时停下，并在文件里列出全部没写到的段与续下位置 continueFrom。
     */
    void writeCopy(Long memberId, OutputStream out, String fromSection, long fromId) throws IOException;

    /**
     * @param state            READY / EXPIRED / USED_UP
     * @param downloadableHere 当前会话就是做本人确认的那个会话（只有它能下载）
     */
    record Status(String requestNo, Date requestedAt, Date expiresAt, int maxDownloads, int downloadCount,
                  int downloadsLeft, String state, boolean downloadableHere) {}
}
