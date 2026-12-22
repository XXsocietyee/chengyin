package com.chengyinhub.business.service;

import java.io.IOException;
import java.io.OutputStream;
import java.util.Date;

/**
 * 「下载我的数据副本」。申请前的本人确认（短信 / 微信）由调用方用 MemberFreshProofService 完成；
 * 本服务只处理申请记录、下载次数与副本内容，且一切按调用者本人的会员 id。
 */
public interface IPersonalDataCopyService {

    /** 同一客户端幂等键的已有申请（重试回放用，不需要重新确认本人）；没有返回 null。 */
    Status findReplay(Long memberId, String clientRequestId);

    /** 新建申请（调用方已验过本人）。超过申请次数抛 PersonalDataCopyException。 */
    Status request(Long memberId, String clientRequestId);

    /** 最近一次申请；从未申请返回 null。 */
    Status status(Long memberId);

    /**
     * 占用一次下载：只认本人的申请编号、未过期、次数未用完、内容不超上限。先查后占，被拒不消耗次数。
     */
    void openDownload(Long memberId, String requestNo);

    /** 现查现写：按白名单分页读取本人数据，流式写出一个 JSON 文件。 */
    void writeCopy(Long memberId, OutputStream out) throws IOException;

    /** @param state READY / EXPIRED / USED_UP */
    record Status(String requestNo, Date requestedAt, Date expiresAt, int maxDownloads, int downloadCount,
                  int downloadsLeft, String state) {}
}
