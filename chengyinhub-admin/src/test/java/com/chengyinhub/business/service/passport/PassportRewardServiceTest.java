package com.chengyinhub.business.service.passport;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.domain.PassportRewardClaim;
import com.chengyinhub.business.domain.PassportSetReward;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.PassportMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 集齐奖励:资格、编号、退回复用、售罄、换店/放弃/转赠的归属、商家取件。 */
class PassportRewardServiceTest {
    static final long MEMBER = PassportServiceTest.MEMBER;

    PassportServiceTest base;
    PassportRewardService rewards;
    PassportMapper mapper;
    IMerchantAccessService access;
    BusinessAuditEventMapper audit;
    PassportSetReward white;
    PassportSetReward gold;

    static PassportSetReward reward(long id, String tier) {
        PassportSetReward r = new PassportSetReward();
        r.setId(id);
        r.setSetId(11L);
        r.setTier(tier);
        r.setItemKind("PIN");
        r.setName("珐琅徽章");
        r.setStock(500);
        r.setIssued(377);
        r.setHoldDays(14);
        r.setPickupMerchantIds("7, 9");
        return r;
    }

    @BeforeEach
    void setUp() {
        base = new PassportServiceTest();
        base.setUp();
        mapper = base.mapper;
        access = base.access;
        audit = base.audit;
        rewards = new PassportRewardService(mapper, base.service, base.gate, access, audit);
        white = reward(21L, "WHITE");
        gold = reward(22L, "GOLD");
        when(mapper.lockRewardsBySet(11L)).thenReturn(List.of(white, gold));
        when(mapper.selectRewardsBySet(11L)).thenReturn(List.of(white, gold));
        when(mapper.selectLastInsertId()).thenReturn(378);
        when(mapper.bumpIssued(anyLong())).thenReturn(1);
        doAnswer(i -> { ((PassportRewardClaim) i.getArgument(0)).setId(501L); return 1; }).when(mapper).insertClaim(any());
    }

    void complete(boolean hidden) {
        base.owned.add(PassportServiceTest.stamp(101, "BASE"));
        base.owned.add(PassportServiceTest.stamp(102, "BASE"));
        if (hidden) base.owned.add(PassportServiceTest.stamp(113, "BASE"));
    }

    static String code(PassportException e) { return e.getErrorCode(); }

    @Test
    @SuppressWarnings("unchecked")
    void claimTakesNextNumberAndHoldsFourteenDays() {
        complete(false);
        Map<String, Object> data = rewards.claim(MEMBER, 11L, "WHITE", 7L, "idem-1");
        ArgumentCaptor<PassportRewardClaim> saved = ArgumentCaptor.forClass(PassportRewardClaim.class);
        verify(mapper).insertClaim(saved.capture());
        PassportRewardClaim c = saved.getValue();
        assertEquals(378, c.getClaimNo());
        assertEquals("HELD", c.getStatus());
        assertEquals(MEMBER, c.getMemberId());
        assertEquals(MEMBER, c.getHolderMemberId());
        assertEquals(7L, c.getPickupMerchantId());
        assertTrue(c.getPickupCode().matches("[0-9]{6}"));
        LocalDateTime now = LocalDateTime.ofInstant(PassportServiceTest.NOW, ZoneOffset.UTC);
        assertEquals(now.plusDays(14), c.getHoldUntilUtc());
        verify(mapper).lockRewardsBySet(11L);
        assertEquals(378, ((Map<String, Object>) data.get("claim")).get("claimNo"));
    }

    @Test
    void goldNeedsHiddenStampWhiteNeedsCompletion() {
        assertEquals("NOT_ELIGIBLE", code(assertThrows(PassportException.class, () -> rewards.claim(MEMBER, 11L, "WHITE", 7L, null))));
        complete(false);
        assertEquals("NOT_ELIGIBLE", code(assertThrows(PassportException.class, () -> rewards.claim(MEMBER, 11L, "GOLD", 7L, null))));
        verify(mapper, never()).bumpIssued(anyLong());
    }

    @Test
    void pickupShopMustBelongToReward() {
        complete(false);
        assertEquals("BAD_SHOP", code(assertThrows(PassportException.class, () -> rewards.claim(MEMBER, 11L, "WHITE", 8L, null))));
    }

    @Test
    void freshNumbersFirstThenLowestReturnedNumberThenSoldOut() {
        complete(false);
        when(mapper.bumpIssued(21L)).thenReturn(1);
        assertEquals(378, rewards.allocateNumber(21L));
        when(mapper.bumpIssued(21L)).thenReturn(0);
        when(mapper.selectRecyclableNo(21L)).thenReturn(12);
        assertEquals(12, rewards.allocateNumber(21L), "#12 过期退回给其他人");
        when(mapper.selectRecyclableNo(21L)).thenReturn(null);
        assertEquals("SOLD_OUT", code(assertThrows(PassportException.class, () -> rewards.claim(MEMBER, 11L, "WHITE", 7L, null))));
        verify(mapper, never()).insertClaim(any());
    }

    @Test
    void repeatClaimReturnsTheLiveClaimAndReleasedClaimBlocksTheSeason() {
        complete(false);
        PassportRewardClaim held = claim("HELD");
        when(mapper.selectClaimBySetMember(11L, MEMBER)).thenReturn(held);
        assertEquals(true, rewards.claim(MEMBER, 11L, "WHITE", 7L, null).get("already"));
        held.setStatus("FORFEITED");
        assertEquals("ALREADY_CLAIMED_SET", code(assertThrows(PassportException.class, () -> rewards.claim(MEMBER, 11L, "WHITE", 7L, null))));
        verify(mapper, never()).bumpIssued(anyLong());
    }

    @Test
    void pickupCodeCollisionRetriesWithNewCode() {
        complete(false);
        when(mapper.bumpIssued(21L)).thenReturn(1);
        int[] calls = {0};
        doAnswer(i -> {
            if (calls[0]++ == 0) throw new DuplicateKeyException("uk_passport_claim_active_code");
            return 1;
        }).when(mapper).insertClaim(any());
        when(mapper.selectLiveClaimByPickupCode(anyString())).thenReturn(claim("HELD"));
        rewards.claim(MEMBER, 11L, "WHITE", 7L, null);
        verify(mapper, times(2)).insertClaim(any());
    }

    @Test
    void closedClaimWindowAndArchivedSetRefuse() {
        complete(false);
        white.setClaimEndsAtUtc(LocalDateTime.of(2026, 12, 1, 0, 0));
        assertEquals("CLAIM_CLOSED", code(assertThrows(PassportException.class, () -> rewards.claim(MEMBER, 11L, "WHITE", 7L, null))));
        base.set.setStatus("ARCHIVED");
        assertEquals("CLAIM_CLOSED", code(assertThrows(PassportException.class, () -> rewards.claim(MEMBER, 11L, "GOLD", 7L, null))));
    }

    PassportRewardClaim claim(String status) {
        PassportRewardClaim c = new PassportRewardClaim();
        c.setId(501L);
        c.setRewardId(21L);
        c.setSetId(11L);
        c.setTier("WHITE");
        c.setMemberId(MEMBER);
        c.setHolderMemberId(MEMBER);
        c.setClaimNo(378);
        c.setStatus(status);
        c.setPickupMerchantId(7L);
        c.setPickupCode("739201");
        c.setHoldUntilUtc(LocalDateTime.of(2027, 1, 1, 8, 20));
        return c;
    }

    @Test
    void onlyHolderCanChangeShopForfeitOrGift() {
        PassportRewardClaim c = claim("HELD");
        c.setHolderMemberId(77L);
        when(mapper.selectClaimById(501L)).thenReturn(c);
        assertEquals("NOT_FOUND", code(assertThrows(PassportException.class, () -> rewards.forfeit(MEMBER, 501L))));
        assertEquals("NOT_FOUND", code(assertThrows(PassportException.class, () -> rewards.changeShop(MEMBER, 501L, 9L))));
        assertEquals("NOT_FOUND", code(assertThrows(PassportException.class, () -> rewards.gift(MEMBER, 501L, 88L))));
        verify(mapper, never()).forfeitClaim(anyLong(), anyLong(), any());
    }

    @Test
    void forfeitReleasesHeldClaim() {
        when(mapper.selectClaimById(501L)).thenReturn(claim("HELD"));
        when(mapper.forfeitClaim(eq(501L), eq(MEMBER), any())).thenReturn(1);
        rewards.forfeit(MEMBER, 501L);
        verify(mapper).forfeitClaim(eq(501L), eq(MEMBER), any());
        when(mapper.selectClaimById(501L)).thenReturn(claim("PICKED_UP"));
        assertEquals("NOT_HELD", code(assertThrows(PassportException.class, () -> rewards.forfeit(MEMBER, 501L))));
    }

    @Test
    void giftOnlyToMutualFollowerOnceAndNotToSelf() {
        when(mapper.selectClaimById(501L)).thenReturn(claim("HELD"));
        assertEquals("SELF_GIFT", code(assertThrows(PassportException.class, () -> rewards.gift(MEMBER, 501L, MEMBER))));
        assertEquals("NOT_FRIENDS", code(assertThrows(PassportException.class, () -> rewards.gift(MEMBER, 501L, 88L))));
        when(mapper.countMutualFollow(MEMBER, 88L)).thenReturn(1);
        when(mapper.giftClaim(eq(501L), eq(MEMBER), eq(88L), anyString(), any())).thenReturn(1);
        rewards.gift(MEMBER, 501L, 88L);
        ArgumentCaptor<String> newCode = ArgumentCaptor.forClass(String.class);
        verify(mapper).giftClaim(eq(501L), eq(MEMBER), eq(88L), newCode.capture(), any());
        assertTrue(newCode.getValue().matches("[0-9]{6}"));

        PassportRewardClaim received = claim("HELD");
        received.setHolderMemberId(88L);
        received.setGiftedFromMemberId(MEMBER);
        when(mapper.selectClaimById(501L)).thenReturn(received);
        assertEquals("ALREADY_GIFTED", code(assertThrows(PassportException.class, () -> rewards.gift(88L, 501L, 99L))),
                "收到转赠的人不能再转");
    }

    @Test
    @SuppressWarnings("unchecked")
    void giftedClaimHidesCodeFromOriginalClaimant() {
        PassportRewardClaim c = claim("HELD");
        c.setHolderMemberId(88L);
        c.setGiftedFromMemberId(MEMBER);
        Map<String, Object> mine = rewards.claimView(c, 88L);
        assertEquals("739201", mine.get("pickupCode"));
        assertEquals(false, mine.get("mine"));
        assertNull(rewards.claimView(c, MEMBER).get("pickupCode"), "转出后原领取人看不到取件码");
    }

    @Test
    void pickupOnlyAtChosenShopBeforeDeadlineWithAudit() {
        when(access.require(56L, MerchantPermission.VERIFY)).thenReturn(new MerchantAccessContext(56L, 9L, 50L, "MERCHANT_CHECKIN"));
        when(mapper.selectLiveClaimByPickupCode("739201")).thenReturn(claim("HELD"));
        assertEquals("WRONG_MERCHANT", code(assertThrows(PassportException.class, () -> rewards.pickupRedeem(56L, "739 201"))));

        when(access.require(57L, MerchantPermission.VERIFY)).thenReturn(new MerchantAccessContext(57L, 7L, 50L, "MERCHANT_CHECKIN"));
        when(mapper.pickupClaim(eq(501L), eq(7L), eq(57L), any())).thenReturn(1);
        when(mapper.selectClaimById(501L)).thenReturn(claim("PICKED_UP"));
        when(audit.insertBusinessAuditEvent(any())).thenReturn(1);
        Map<String, Object> data = rewards.pickupRedeem(57L, "739201");
        assertEquals("PICKED_UP", data.get("status"));
        assertEquals(378, data.get("claimNo"));
        ArgumentCaptor<BusinessAuditEvent> event = ArgumentCaptor.forClass(BusinessAuditEvent.class);
        verify(audit).insertBusinessAuditEvent(event.capture());
        assertEquals("PASSPORT_REWARD_PICKUP", event.getValue().getAction());
        assertEquals("passport-pickup-501", event.getValue().getRequestId());
        assertTrue(!data.containsKey("memberId") && !data.containsKey("holderMemberId"), "商家看不到玩家身份");

        PassportRewardClaim late = claim("HELD");
        late.setHoldUntilUtc(LocalDateTime.of(2026, 12, 1, 0, 0));
        when(mapper.selectLiveClaimByPickupCode("123456")).thenReturn(late);
        assertEquals("EXPIRED", code(assertThrows(PassportException.class, () -> rewards.pickupRedeem(57L, "123456"))));
        assertEquals("BAD_CODE", code(assertThrows(PassportException.class, () -> rewards.pickupRedeem(57L, "000000"))));
        assertEquals("BAD_CODE", code(assertThrows(PassportException.class, () -> rewards.pickupLookup(57L, "12ab"))));
    }

    @Test
    void expiryLoopsUntilBatchIsShort() {
        when(mapper.expireDueClaims(any(), eq(PassportRewardService.EXPIRE_BATCH))).thenReturn(500, 500, 3);
        assertEquals(1003, rewards.expireDue());
        verify(mapper, times(3)).expireDueClaims(any(), eq(PassportRewardService.EXPIRE_BATCH));
    }

    @Test
    void shopListParsingIgnoresJunk() {
        PassportSetReward r = reward(1L, "WHITE");
        r.setPickupMerchantIds(" 7,,x, 09 ,12");
        assertEquals(List.of(7L, 12L), List.copyOf(PassportRewardService.shops(r)));
        r.setPickupMerchantIds(null);
        assertTrue(PassportRewardService.shops(r).isEmpty());
        assertNotEquals(null, PassportRewardService.shops(reward(2L, "GOLD")));
    }
}
