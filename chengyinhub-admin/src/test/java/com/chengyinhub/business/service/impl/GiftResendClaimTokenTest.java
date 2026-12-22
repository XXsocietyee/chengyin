package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.GiftEntitlement;
import com.chengyinhub.business.exception.MarketingProductException;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.GiftEntitlementMapper;
import com.chengyinhub.business.mapper.MarketingProductMapper;
import com.chengyinhub.business.mapper.PlayerNodeProgressMapper;
import com.chengyinhub.business.service.support.MarketingClaimTokenCodec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Date;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

/** r17-L24 c8 P2-2：买家再次发送同一条礼品领取链接（只读、不换码）。 */
class GiftResendClaimTokenTest {

    private static final String SECRET = "unit-test-gift-secret";
    private static final long BUYER = 7L;
    private static final String PUBLIC_ID = "abcdefghij0123456789wxyz";

    private GiftEntitlementMapper gifts;
    private GiftEntitlementServiceImpl service;

    @BeforeEach
    void setUp() {
        gifts = mock(GiftEntitlementMapper.class);
        service = new GiftEntitlementServiceImpl(gifts, mock(MarketingProductMapper.class),
                mock(CmsRegistrationMapper.class), mock(PlayerNodeProgressMapper.class), SECRET);
    }

    private GiftEntitlement pending(long expSec, Date storedExpiry) {
        String token = MarketingClaimTokenCodec.issue(MarketingClaimTokenCodec.GIFT_PREFIX, PUBLIC_ID, expSec, SECRET);
        GiftEntitlement gift = new GiftEntitlement();
        gift.setId(1L);
        gift.setPublicId(PUBLIC_ID);
        gift.setBuyerMemberId(BUYER);
        gift.setStatus(GiftEntitlement.STATUS_PENDING);
        gift.setClaimTokenHash(MarketingClaimTokenCodec.sha256Hex(token));
        gift.setClaimExpiresAt(storedExpiry);
        when(gifts.selectByIdAndBuyer(1L, BUYER)).thenReturn(gift);
        return gift;
    }

    @Test
    void buyerGetsTheSameTokenBackEvenWhenDatabaseRoundedTheExpirySecond() {
        long exp = System.currentTimeMillis() / 1000L + 86400L;
        // 签发时向下取整到 exp，库里 DATETIME 四舍五入成 exp+1
        pending(exp, new Date((exp + 1) * 1000L));
        Map<String, Object> out = service.resendClaimToken(BUYER, 1L);
        assertEquals(MarketingClaimTokenCodec.issue(MarketingClaimTokenCodec.GIFT_PREFIX, PUBLIC_ID, exp, SECRET), out.get("claimToken"));
        verify(gifts).selectByIdAndBuyer(1L, BUYER);
        verifyNoMoreInteractions(gifts); // 只读：不改库
    }

    @Test
    void noExpiryTokenIsRederived() {
        pending(0L, null);
        assertEquals(MarketingClaimTokenCodec.issue(MarketingClaimTokenCodec.GIFT_PREFIX, PUBLIC_ID, 0L, SECRET),
                service.resendClaimToken(BUYER, 1L).get("claimToken"));
    }

    @Test
    void otherMembersClaimedAndExpiredGiftsAreRefused() {
        long exp = System.currentTimeMillis() / 1000L + 86400L;
        GiftEntitlement gift = pending(exp, new Date(exp * 1000L));
        assertReason("GIFT_NOT_FOUND", () -> service.resendClaimToken(99L, 1L));
        gift.setStatus(GiftEntitlement.STATUS_CLAIMED);
        assertReason("GIFT_ALREADY_CLAIMED", () -> service.resendClaimToken(BUYER, 1L));
        gift.setStatus(GiftEntitlement.STATUS_PENDING);
        gift.setClaimExpiresAt(new Date(System.currentTimeMillis() - 1000L));
        assertReason("GIFT_CLAIM_EXPIRED", () -> service.resendClaimToken(BUYER, 1L));
    }

    @Test
    void hashMismatchIsRefusedInsteadOfSigningANewCode() {
        long exp = System.currentTimeMillis() / 1000L + 86400L;
        GiftEntitlement gift = pending(exp, new Date(exp * 1000L));
        gift.setClaimTokenHash("00");
        assertReason("GIFT_RESEND_UNAVAILABLE", () -> service.resendClaimToken(BUYER, 1L));
    }

    @Test
    void ownershipIsScopedInTheQueryNotOnlyInJava() {
        long exp = System.currentTimeMillis() / 1000L + 86400L;
        pending(exp, new Date(exp * 1000L));
        // 别人来取：按 (id, 别人的 member id) 查不到 → 与不存在同一个回答；从不按 id 单独加载
        assertReason("GIFT_NOT_FOUND", () -> service.resendClaimToken(99L, 1L));
        verify(gifts).selectByIdAndBuyer(1L, 99L);
        verify(gifts, never()).selectById(org.mockito.ArgumentMatchers.anyLong());
        // 即使映射层误返回别人的行，Java 侧仍拒绝
        GiftEntitlement foreign = new GiftEntitlement();
        foreign.setId(2L);
        foreign.setBuyerMemberId(BUYER);
        foreign.setStatus(GiftEntitlement.STATUS_PENDING);
        when(gifts.selectByIdAndBuyer(2L, 99L)).thenReturn(foreign);
        assertReason("GIFT_NOT_FOUND", () -> service.resendClaimToken(99L, 2L));
    }

    private void assertReason(String reason, Runnable action) {
        MarketingProductException e = assertThrows(MarketingProductException.class, action::run);
        assertEquals(reason, e.getReasonCode());
    }
}
