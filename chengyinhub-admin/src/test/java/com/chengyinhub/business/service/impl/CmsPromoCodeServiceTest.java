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
}
