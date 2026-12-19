package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyLedgerEntry;
import com.chengyinhub.business.domain.monopoly.MonopolyWallet;
import com.chengyinhub.business.mapper.monopoly.MonopolyWalletMapper;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 城币账本:余额不为负、同一事件只记一次、写接口幂等重放。 */
class MonopolyLedgerServiceTest
{
    MonopolyWalletMapper mapper;
    MonopolyLedgerService ledger;

    @BeforeEach
    void setUp()
    {
        mapper = mock(MonopolyWalletMapper.class);
        ledger = new MonopolyLedgerService();
        ReflectionTestUtils.setField(ledger, "walletMapper", mapper);
        MonopolyWallet w = new MonopolyWallet();
        w.setMemberId(7L);
        w.setCoins(50L);
        w.setReputation(28L);
        when(mapper.selectWalletForUpdate(7L)).thenReturn(w);
        when(mapper.selectWallet(7L)).thenReturn(w);
    }

    @Test
    void debitBeyondBalanceIsRejectedWithoutLedgerRow()
    {
        when(mapper.applyCoins(7L, -60L)).thenReturn(0); // 条件更新:coins + delta >= 0 不成立
        ServiceException e = assertThrows(ServiceException.class,
                () -> ledger.change(7L, -60, "CLAIM", "SHOP", 1L, "claim:1"));
        assertEquals("INSUFFICIENT_COINS", e.getDetailMessage());
        assertEquals(409, e.getCode());
        verify(mapper, never()).insertLedger(any());
    }

    @Test
    void debitWritesAuditRowWithBalanceAfter()
    {
        when(mapper.applyCoins(7L, -30L)).thenReturn(1);
        MonopolyLedgerEntry e = ledger.change(7L, -30, "TAKEOVER_STAKE", "SHOP", 3L, "stake:7:abc");
        assertEquals(20L, e.getBalanceAfter());
        ArgumentCaptor<MonopolyLedgerEntry> row = ArgumentCaptor.forClass(MonopolyLedgerEntry.class);
        verify(mapper).insertLedger(row.capture());
        assertEquals("stake:7:abc", row.getValue().getLedgerKey());
        assertEquals(-30L, row.getValue().getDelta());
        verify(mapper).selectWalletForUpdate(7L); // 先锁钱包再变动
    }

    @Test
    void sameLedgerKeyIsAppliedOnlyOnce()
    {
        MonopolyLedgerEntry prior = new MonopolyLedgerEntry();
        prior.setMemberId(7L);
        prior.setDelta(15L);
        prior.setBalanceAfter(65L);
        when(mapper.selectLedgerByKey("chance:7:2026-12-19:1")).thenReturn(prior);
        assertSame(prior, ledger.change(7L, 15, "CHANCE", "CHANCE", null, "chance:7:2026-12-19:1"));
        verify(mapper, never()).applyCoins(anyLong(), anyLong());
        verify(mapper, never()).insertLedger(any());
        assertThrows(IllegalStateException.class, () -> ledger.change(7L, 99, "CHANCE", "CHANCE", null,
                "chance:7:2026-12-19:1"), "同键不同金额是程序错误");
    }

    @Test
    void newWalletGetsStartingGrantOnce()
    {
        when(mapper.selectWallet(8L)).thenReturn(null);
        MonopolyWallet fresh = new MonopolyWallet();
        fresh.setMemberId(8L);
        fresh.setCoins(0L);
        fresh.setReputation(0L);
        when(mapper.selectWalletForUpdate(8L)).thenReturn(fresh);
        when(mapper.applyCoins(8L, MonopolyRules.STARTING_COINS)).thenReturn(1);
        ledger.ensureWallet(8L);
        verify(mapper).applyCoins(8L, MonopolyRules.STARTING_COINS);
        ArgumentCaptor<MonopolyLedgerEntry> row = ArgumentCaptor.forClass(MonopolyLedgerEntry.class);
        verify(mapper).insertLedger(row.capture());
        assertEquals("start:8", row.getValue().getLedgerKey());
    }

    @Test
    void reputationLogKeyIsIdempotent()
    {
        when(mapper.countReputationKey("rep:visit:1")).thenReturn(1);
        assertEquals(28L, ledger.addReputation(7L, 5, "CHECKIN", 1L, "rep:visit:1"));
        verify(mapper, never()).applyReputation(anyLong(), anyLong());
        assertEquals(33L, ledger.addReputation(7L, 5, "CHECKIN", 2L, "rep:visit:2"));
        verify(mapper).insertReputationLog(7L, 5, 33L, "CHECKIN", 2L, "rep:visit:2");
    }

    @Test
    void onceRunsWorkOnceAndReplaysStoredResponse()
    {
        AtomicInteger runs = new AtomicInteger();
        when(mapper.insertRequestIgnore(7L, "req-00000001", "CHECKIN:5")).thenReturn(1);
        Map<String, Object> first = ledger.once(7L, "req-00000001", "CHECKIN:5", () -> {
            runs.incrementAndGet();
            Map<String, Object> m = new HashMap<>();
            m.put("rentPaid", 5);
            return m;
        });
        assertEquals(5, first.get("rentPaid"));
        ArgumentCaptor<String> json = ArgumentCaptor.forClass(String.class);
        verify(mapper).updateRequestResponse(eq(7L), eq("req-00000001"), json.capture());

        when(mapper.insertRequestIgnore(7L, "req-00000001", "CHECKIN:5")).thenReturn(0);
        Map<String, Object> row = new HashMap<>();
        row.put("action", "CHECKIN:5");
        row.put("responseJson", json.getValue());
        when(mapper.selectRequest(7L, "req-00000001")).thenReturn(row);
        Map<String, Object> replay = ledger.once(7L, "req-00000001", "CHECKIN:5", () -> {
            runs.incrementAndGet();
            return Map.of();
        });
        assertEquals(1, runs.get(), "重放不再执行业务");
        assertEquals(5, ((Number) replay.get("rentPaid")).intValue());
        assertEquals(Boolean.TRUE, replay.get("replayed"));
    }

    @Test
    void requestIdReusedForAnotherActionIsRejected()
    {
        when(mapper.insertRequestIgnore(7L, "req-00000002", "SHIELD:5")).thenReturn(0);
        Map<String, Object> row = new HashMap<>();
        row.put("action", "CHECKIN:5");
        row.put("responseJson", "{}");
        when(mapper.selectRequest(7L, "req-00000002")).thenReturn(row);
        ServiceException e = assertThrows(ServiceException.class,
                () -> ledger.once(7L, "req-00000002", "SHIELD:5", Map::of));
        assertEquals("REQUEST_ID_REUSED", e.getDetailMessage());
    }

    @Test
    void missingOrMalformedRequestIdIsRejected()
    {
        for (String bad : new String[]{null, "", "short", "has space 12345", "x".repeat(65)}) {
            ServiceException e = assertThrows(ServiceException.class, () -> ledger.once(7L, bad, "CHANCE", Map::of));
            assertEquals("REQUEST_ID_REQUIRED", e.getDetailMessage());
        }
    }
}
