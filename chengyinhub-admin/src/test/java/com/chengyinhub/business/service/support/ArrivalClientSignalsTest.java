package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayArriveReading;
import com.chengyinhub.business.mapper.PlayArriveGuardLogMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ArrivalClientSignalsTest
{
    @Test
    void absentOrUnrecognizedValuesAreNone()
    {
        assertSame(ArrivalClientSignals.NONE, ArrivalClientSignals.parse(null, null));
        assertSame(ArrivalClientSignals.NONE, ArrivalClientSignals.parse("maybe", "mercator"));
        assertSame(ArrivalClientSignals.NONE, ArrivalClientSignals.parse("", " "));
        assertFalse(ArrivalClientSignals.NONE.present());
        assertEquals(Collections.emptyList(), ArrivalClientSignals.NONE.fingerprintParts());
    }

    @Test
    void simulatedAcceptsBooleanAndBit()
    {
        assertEquals(Boolean.TRUE, ArrivalClientSignals.parse("true", null).simulated());
        assertEquals(Boolean.TRUE, ArrivalClientSignals.parse(" 1 ", null).simulated());
        assertEquals(Boolean.FALSE, ArrivalClientSignals.parse("FALSE", null).simulated());
        assertEquals(Boolean.FALSE, ArrivalClientSignals.parse("0", null).simulated());
    }

    @Test
    void coordSystemIsNormalized()
    {
        assertEquals("WGS84", ArrivalClientSignals.parse(null, "wgs-84").coordSystem());
        assertEquals("GCJ02", ArrivalClientSignals.parse(null, "gcj_02").coordSystem());
        assertEquals("BD09", ArrivalClientSignals.parse(null, "BD09").coordSystem());
        assertNull(ArrivalClientSignals.parse("1", "EPSG3857").coordSystem());
    }

    @Test
    void fingerprintOnlyContainsReportedParts()
    {
        assertEquals(List.of("sim:false"), ArrivalClientSignals.parse("0", null).fingerprintParts());
        assertEquals(List.of("crs:WGS84"), ArrivalClientSignals.parse(null, "WGS84").fingerprintParts());
        assertEquals(List.of("sim:true", "crs:GCJ02"), ArrivalClientSignals.parse("true", "GCJ02").fingerprintParts());
        assertTrue(ArrivalClientSignals.parse(null, "WGS84").present());
    }

    @Test
    void recorderStoresReadingWithoutPlayerCoordinates()
    {
        PlayArriveGuardLogMapper mapper = mock(PlayArriveGuardLogMapper.class);
        ArriveLocationReadingRecorder recorder = new ArriveLocationReadingRecorder();
        ReflectionTestUtils.setField(recorder, "readingMapper", mapper);

        recorder.record(1L, 2L, 3L, 4L, 12.5d, 1_700_000_000_000L, ArrivalClientSignals.parse("true", "WGS84"));

        ArgumentCaptor<PlayArriveReading> row = ArgumentCaptor.forClass(PlayArriveReading.class);
        verify(mapper).insertReading(row.capture());
        assertEquals(1L, row.getValue().getMemberId());
        assertEquals(2L, row.getValue().getActivityId());
        assertEquals(3L, row.getValue().getTopicId());
        assertEquals(4L, row.getValue().getNodeId());
        assertEquals(new BigDecimal("12.5"), row.getValue().getAccuracyM());
        assertEquals(1_700_000_000_000L, row.getValue().getLocationAt().getTime());
        assertEquals(1, row.getValue().getIsSimulated());
        assertEquals("WGS84", row.getValue().getCoordSystem());
    }

    @Test
    void recorderKeepsUnreportedSignalsNullAndSwallowsStorageFailure()
    {
        PlayArriveGuardLogMapper mapper = mock(PlayArriveGuardLogMapper.class);
        when(mapper.insertReading(any())).thenThrow(new IllegalStateException("table missing"));
        ArriveLocationReadingRecorder recorder = new ArriveLocationReadingRecorder();
        ReflectionTestUtils.setField(recorder, "readingMapper", mapper);

        assertDoesNotThrow(() -> recorder.record(1L, 0L, 3L, 4L, null, null, null));

        ArgumentCaptor<PlayArriveReading> row = ArgumentCaptor.forClass(PlayArriveReading.class);
        verify(mapper).insertReading(row.capture());
        assertNull(row.getValue().getAccuracyM());
        assertNull(row.getValue().getLocationAt());
        assertNull(row.getValue().getIsSimulated());
        assertNull(row.getValue().getCoordSystem());
    }
}
