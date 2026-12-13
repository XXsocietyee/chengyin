package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import com.chengyinhub.business.domain.CmsPromoCode;
import com.chengyinhub.business.mapper.CmsPromoCodeMapper;

class CmsPromoCodeServiceTest {

    private CmsPromoCodeMapper mapper;
    private CmsPromoCodeServiceImpl service;

    @BeforeEach
    void setUp() throws Exception {
        mapper = mock(CmsPromoCodeMapper.class);
        service = new CmsPromoCodeServiceImpl();
        Field f = CmsPromoCodeServiceImpl.class.getDeclaredField("promoCodeMapper");
        f.setAccessible(true);
        f.set(service, mapper);
    }

    @Test
    void generateBatchCreatesUniqueCodesWithDefaultPrice() {
        when(mapper.insertPromoCode(any())).thenReturn(1);
        List<CmsPromoCode> list = service.generateBatch(5, null, "内测", "admin");
        assertEquals(5, list.size());
        for (CmsPromoCode item : list) {
            assertTrue(item.getCode().startsWith("CY"));
            assertEquals(8, item.getCode().length());
            assertEquals(new BigDecimal("0.01"), item.getFixedPrice());
            assertEquals(CmsPromoCode.STATUS_UNUSED, item.getStatus());
        }
        verify(mapper, times(5)).insertPromoCode(any());
    }

    @Test
    void generateBatchRejectsInvalidCountOrPrice() {
        assertThrows(IllegalArgumentException.class, () -> service.generateBatch(0, new BigDecimal("0.01"), "", "admin"));
        assertThrows(IllegalArgumentException.class, () -> service.generateBatch(101, new BigDecimal("0.01"), "", "admin"));
        assertThrows(IllegalArgumentException.class, () -> service.generateBatch(1, BigDecimal.ZERO, "", "admin"));
    }

    @Test
    void validateAvailableChecksStatusAndNormalizesCode() {
        CmsPromoCode unused = new CmsPromoCode();
        unused.setCode("CY234567");
        unused.setFixedPrice(new BigDecimal("0.01"));
        unused.setStatus(CmsPromoCode.STATUS_UNUSED);
        when(mapper.selectByCode("CY234567")).thenReturn(unused);

        CmsPromoCode valid = service.validateAvailable("  cy234567 ");
        assertEquals("CY234567", valid.getCode());

        CmsPromoCode used = new CmsPromoCode();
        used.setCode("CYUSED01");
        used.setFixedPrice(new BigDecimal("0.01"));
        used.setStatus(CmsPromoCode.STATUS_USED);
        when(mapper.selectByCode("CYUSED01")).thenReturn(used);
        assertThrows(IllegalArgumentException.class, () -> service.validateAvailable("CYUSED01"));

        CmsPromoCode voided = new CmsPromoCode();
        voided.setCode("CYVOID01");
        voided.setFixedPrice(new BigDecimal("0.01"));
        voided.setStatus(CmsPromoCode.STATUS_VOIDED);
        when(mapper.selectByCode("CYVOID01")).thenReturn(voided);
        assertThrows(IllegalArgumentException.class, () -> service.validateAvailable("CYVOID01"));

        when(mapper.selectByCode("MISSING1")).thenReturn(null);
        assertThrows(IllegalArgumentException.class, () -> service.validateAvailable("MISSING1"));
    }

    @Test
    void consumeOrThrowAllowsOnlyFirstClaim() {
        when(mapper.claimOnce(eq("CY234567"), eq(10L), eq(99L), eq("R1001"), any()))
                .thenReturn(1)
                .thenReturn(0);
        assertDoesNotThrow(() -> service.consumeOrThrow("cy234567", 10L, 99L, "R1001"));
        assertThrows(IllegalArgumentException.class, () -> service.consumeOrThrow("cy234567", 10L, 99L, "R1001"));
    }

    /* 新人 1 元券(2026-12-13) */
    @Test
    void assignedCodeOnlyWorksForItsMember() {
        CmsPromoCode mine = new CmsPromoCode();
        mine.setCode("CYNEW234"); mine.setFixedPrice(new BigDecimal("1.00")); mine.setStatus(CmsPromoCode.STATUS_UNUSED); mine.setAssignedMemberId(10L);
        when(mapper.selectByCode("CYNEW234")).thenReturn(mine);
        assertEquals("CYNEW234", service.validateAvailable("cynew234", 10L).getCode());
        IllegalArgumentException other = assertThrows(IllegalArgumentException.class, () -> service.validateAvailable("CYNEW234", 11L));
        assertEquals("优惠码无效", other.getMessage());
        assertThrows(IllegalArgumentException.class, () -> service.validateAvailable("CYNEW234"));
    }

    @Test
    void newcomerStatusFollowsPaidHistoryAndClaimedCode() {
        when(mapper.selectByAssignedMember(10L)).thenReturn(null);
        when(mapper.countPaidRegistrations(10L)).thenReturn(0L);
        assertEquals("eligible", service.newcomerStatus(10L).get("state"));
        when(mapper.countPaidRegistrations(10L)).thenReturn(2L);
        assertEquals("ineligible", service.newcomerStatus(10L).get("state"));
        assertEquals("ineligible", service.newcomerStatus(null).get("state"));
        CmsPromoCode used = new CmsPromoCode();
        used.setCode("CYUSED99"); used.setStatus(CmsPromoCode.STATUS_USED); used.setAssignedMemberId(10L);
        when(mapper.selectByAssignedMember(10L)).thenReturn(used);
        assertEquals("used", service.newcomerStatus(10L).get("state"));
    }

    @Test
    void claimNewcomerIssuesOnePersonalOneYuanCode() {
        when(mapper.selectByAssignedMember(10L)).thenReturn(null);
        when(mapper.countPaidRegistrations(10L)).thenReturn(0L);
        when(mapper.insertPromoCode(any())).thenReturn(1);
        java.util.Map<String, Object> got = service.claimNewcomer(10L);
        assertEquals("claimed", got.get("state"));
        assertTrue(String.valueOf(got.get("code")).startsWith("CY"));
        org.mockito.ArgumentCaptor<CmsPromoCode> inserted = org.mockito.ArgumentCaptor.forClass(CmsPromoCode.class);
        verify(mapper).insertPromoCode(inserted.capture());
        assertEquals(Long.valueOf(10L), inserted.getValue().getAssignedMemberId());
        assertEquals(0, new BigDecimal("1.00").compareTo(inserted.getValue().getFixedPrice()));
    }

    @Test
    void claimNewcomerRefusesPayingMembersAndReturnsExistingCode() {
        when(mapper.selectByAssignedMember(10L)).thenReturn(null);
        when(mapper.countPaidRegistrations(10L)).thenReturn(1L);
        assertThrows(IllegalArgumentException.class, () -> service.claimNewcomer(10L));
        CmsPromoCode mine = new CmsPromoCode();
        mine.setCode("CYMINE22"); mine.setStatus(CmsPromoCode.STATUS_UNUSED); mine.setAssignedMemberId(12L);
        when(mapper.selectByAssignedMember(12L)).thenReturn(mine);
        assertEquals("CYMINE22", service.claimNewcomer(12L).get("code"));
        verify(mapper, never()).insertPromoCode(any());
    }

    @Test
    void concurrentClaimUsesTheWinnersCode() {
        CmsPromoCode winner = new CmsPromoCode();
        winner.setCode("CYWIN234"); winner.setStatus(CmsPromoCode.STATUS_UNUSED); winner.setAssignedMemberId(10L);
        when(mapper.selectByAssignedMember(10L)).thenReturn(null).thenReturn(winner);
        when(mapper.countPaidRegistrations(10L)).thenReturn(0L);
        when(mapper.insertPromoCode(any())).thenThrow(new org.springframework.dao.DuplicateKeyException("uk_cms_promo_code_assigned"));
        assertEquals("CYWIN234", service.claimNewcomer(10L).get("code"));
    }
}
