package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.GameSession;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.GameSessionRuntimeMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.IGameSessionRuntimeService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 路线冻结国家:只读冻结快照,共享队伍局优先;读不到、坏数据、无权一律 null(未知),从不抛出。 */
class FrozenRouteCountryTest {
    private static final String US_ROUTE = "{\"themeConfig\":{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"US\"}}}";

    private TopicRouteRuntimeServiceImpl routes(TopicRouteSessionMapper mapper, IGameSessionRuntimeService shared) {
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(mapper, null, null, null, null, null);
        ReflectionTestUtils.setField(service, "gameSessionRuntimeService", shared);
        return service;
    }

    private TopicRouteSession session(String snapshot) {
        TopicRouteSession s = new TopicRouteSession(); s.setId(5L); s.setMemberId(7L); s.setTopicId(19L); s.setActivityId(0L);
        s.setConfigSnapshotJson(snapshot); return s;
    }

    @Test void personalRunReadsItsFrozenCountry() {
        TopicRouteSessionMapper mapper = mock(TopicRouteSessionMapper.class);
        when(mapper.selectCurrentByOwner(0L, 19L, 7L)).thenReturn(session(US_ROUTE));
        assertEquals("US", routes(mapper, null).frozenRouteCountry(7L, 19L, 0L));
    }

    @Test void sharedTeamRunWinsOverPersonalRun() {
        TopicRouteSessionMapper mapper = mock(TopicRouteSessionMapper.class);
        IGameSessionRuntimeService shared = mock(IGameSessionRuntimeService.class);
        when(shared.sharedRouteCountry(19L, 88L)).thenReturn("CN");
        assertEquals("CN", routes(mapper, shared).frozenRouteCountry(7L, 19L, 88L));
        verifyNoInteractions(mapper);
    }

    @Test void missingBrokenOrForeignRunIsUnknownNeverAnError() {
        TopicRouteSessionMapper mapper = mock(TopicRouteSessionMapper.class);
        assertNull(routes(mapper, null).frozenRouteCountry(7L, 19L, 0L));
        when(mapper.selectCurrentByOwner(0L, 19L, 7L)).thenReturn(session("{not json"));
        assertNull(routes(mapper, null).frozenRouteCountry(7L, 19L, 0L));
        TopicRouteSession foreign = session(US_ROUTE); foreign.setMemberId(8L);
        when(mapper.selectCurrentByOwner(0L, 19L, 7L)).thenReturn(foreign);
        assertNull(routes(mapper, null).frozenRouteCountry(7L, 19L, 0L));
        when(mapper.selectCurrentByOwner(0L, 19L, 7L)).thenThrow(new IllegalStateException("db down"));
        assertNull(routes(mapper, null).frozenRouteCountry(7L, 19L, 0L));
        assertNull(routes(mapper, null).frozenRouteCountry(null, 19L, 0L));
        doReturn(session("{\"themeConfig\":{}}")).when(mapper).selectCurrentByOwner(0L, 19L, 7L);
        assertNull(routes(mapper, null).frozenRouteCountry(7L, 19L, 0L));
    }

    @Test void sharedRouteCountryReadsOnlyATeamRouteOfTheSameTopic() {
        GameSessionRuntimeServiceImpl service = new GameSessionRuntimeServiceImpl();
        GameSessionRuntimeMapper runtime = mock(GameSessionRuntimeMapper.class);
        ReflectionTestUtils.setField(service, "runtimeMapper", runtime);
        GameSession session = new GameSession(); session.setId(101L); session.setActivityId(88L); session.setTopicId(19L); session.setStatus("RUNNING");
        session.setModuleConfigSnapshotJson("{\"playMode\":\"ROUTE\",\"themeConfig\":{\"gameplayRuntime\":{\"runtimeScope\":\"TEAM\",\"worldMode\":\"TEAM_INDEPENDENT\"},"
                + "\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"US\"}}}");
        when(runtime.selectSessionByActivity(88L)).thenReturn(session);
        assertEquals("US", service.sharedRouteCountry(19L, 88L));
        assertNull(service.sharedRouteCountry(20L, 88L), "other topic");
        assertNull(service.sharedRouteCountry(19L, 0L), "no activity");
        session.setModuleConfigSnapshotJson("{\"playMode\":\"ROUTE\",\"themeConfig\":{\"contentGeography\":{\"countryCode\":\"US\"}}}");
        assertNull(service.sharedRouteCountry(19L, 88L), "not a team route");
        when(runtime.selectSessionByActivity(88L)).thenThrow(new IllegalStateException("db down"));
        assertNull(service.sharedRouteCountry(19L, 88L));
        for (org.mockito.invocation.Invocation call : mockingDetails(runtime).getInvocations())
            assertFalse(call.getMethod().getName().contains("ForUpdate"), call.getMethod().getName());
    }
}
