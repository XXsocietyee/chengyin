package com.chengyinhub.web.service.play;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

/** r17-L31:/api/play/nodes 加发主题级 totalTime / totalMileage(与详情页同一列),空值与非正数不发。 */
class PlayNodeRoutePacingTest
{
    @Test
    void putsPositiveTopicPacing()
    {
        Map<String, Object> data = new LinkedHashMap<>();
        PlayNodeQueryApplication.putRoutePacing(data, 4500L, new BigDecimal("0.95"));
        assertEquals(4500L, data.get("totalTime"));
        assertEquals(new BigDecimal("0.95"), data.get("totalMileage"));
    }

    @Test
    void omitsMissingOrNonPositive()
    {
        Map<String, Object> data = new LinkedHashMap<>();
        PlayNodeQueryApplication.putRoutePacing(data, null, null);
        PlayNodeQueryApplication.putRoutePacing(data, 0L, BigDecimal.ZERO);
        PlayNodeQueryApplication.putRoutePacing(data, -1L, new BigDecimal("-0.5"));
        assertFalse(data.containsKey("totalTime"));
        assertFalse(data.containsKey("totalMileage"));
        PlayNodeQueryApplication.putRoutePacing(null, 1L, BigDecimal.ONE);
    }
}
