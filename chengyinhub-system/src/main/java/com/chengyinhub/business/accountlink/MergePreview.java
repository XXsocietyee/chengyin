package com.chengyinhub.business.accountlink;

import java.util.List;

/** 客服看到的只读预览。标识只给掩码或「有没有」，不含明文手机号与第三方标识。 */
public record MergePreview(AccountLinkReview review, String keepSide, String suggestedKeepSide,
                           Account requester, Account phoneHolder, List<Content> contents, List<Block> blocks,
                           long pointsAfter, String fingerprint) {
    public record Account(Long memberId, String maskedPhone, boolean miniProgram, boolean appWechat, boolean apple,
                          long points) { }

    /** 停用账号的一类内容：转多少行、留多少行、理由。 */
    public record Content(String kind, long moves, long stays, String reason) { }

    /** account 为 REQUESTER / PHONE_HOLDER / BOTH。 */
    public record Block(String account, String reason) { }
}
