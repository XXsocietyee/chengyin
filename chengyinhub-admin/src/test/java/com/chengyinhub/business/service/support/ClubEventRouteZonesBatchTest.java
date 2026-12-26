package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.vo.TopicContentRevisionView;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.Collection;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 一页路线的已发布冻结时区:一次查询,只读最新修订的公共 manifest;没有声明就不在结果里。 */
class ClubEventRouteZonesBatchTest {

    static TopicContentRevisionView revision(Long topicId, String zone) {
        TopicContentRevisionView row = new TopicContentRevisionView();
        row.setTopicId(topicId);
        row.setPublicManifestJson(zone == null ? "{\"title\":\"x\"}"
                : "{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"US\",\"timezone\":\"" + zone + "\"}}");
        return row;
    }

    @Test
    void aPageOfRoutesIsReadInOneQueryAndUnknownRoutesStayAbsent() {
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        when(topics.selectLatestContentRevisionManifestsByTopicIds(any()))
                .thenReturn(Arrays.asList(revision(1L, "America/Los_Angeles"), revision(2L, null)));
        ClubEventTimezoneResolver resolver = new ClubEventTimezoneResolver(mock(CmsActivityMapper.class));
        resolver.setTopicMapper(topics);

        Map<Long, String> zones = resolver.routeZoneIdsOf(Arrays.asList(1L, 2L, 3L));

        assertEquals(Map.of(1L, "America/Los_Angeles"), zones);
        verify(topics, times(1)).selectLatestContentRevisionManifestsByTopicIds(any(Collection.class));
        verify(topics, never()).selectLatestContentRevisionHeader(any());
    }

    @Test
    void emptyInputNoMapperOrUnreadableStoreMeansUnknownNeverAGuess() {
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        ClubEventTimezoneResolver resolver = new ClubEventTimezoneResolver(mock(CmsActivityMapper.class));
        assertTrue(resolver.routeZoneIdsOf(List.of(1L)).isEmpty(), "未装配路线读口 = 未声明");
        resolver.setTopicMapper(topics);
        assertTrue(resolver.routeZoneIdsOf(List.of()).isEmpty());
        verify(topics, never()).selectLatestContentRevisionManifestsByTopicIds(any());
        when(topics.selectLatestContentRevisionManifestsByTopicIds(any())).thenThrow(new IllegalStateException("column missing"));
        assertTrue(resolver.routeZoneIdsOf(List.of(1L)).isEmpty());
    }

    @Test
    void utcMomentsAreGivenOnlyWhenTheZoneIsKnown() {
        Date winter = new Date(1_798_761_600_000L); // 2027-01-01T00:00:00Z = 洛杉矶 12-31 16:00 PST
        Date summer = new Date(1_814_400_000_000L); // 2027-07-01T00:00:00Z = 洛杉矶 06-30 17:00 PDT
        assertEquals("2027-01-01T00:00:00Z", ClubEventZone.isoUtcWhenZoned("America/Los_Angeles", winter));
        assertEquals("2027-07-01T00:00:00Z", ClubEventZone.isoUtcWhenZoned("America/Los_Angeles", summer));
        assertNull(ClubEventZone.isoUtcWhenZoned(null, winter));
        assertNull(ClubEventZone.isoUtcWhenZoned("America/Los_Angeles", null));
    }
}
