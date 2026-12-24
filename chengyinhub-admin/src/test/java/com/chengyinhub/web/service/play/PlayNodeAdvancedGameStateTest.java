package com.chengyinhub.web.service.play;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.GameRuntimeSession;
import com.chengyinhub.business.service.IAdvancedGameRuntimeService;
import com.chengyinhub.common.constant.PlayMode;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** QA-097b:节点列表上每站高级玩法状态只加两个字段,其余回包一字不动。 */
class PlayNodeAdvancedGameStateTest {

    private static final String TIMER = "{\"schemaVersion\":1,\"timer\":{\"enabled\":true,\"durationSeconds\":60,\"timeoutResult\":\"FAILED\"}}";

    @Test
    void enabledStopGetsStateAndSessionIdFromOneRouteRead() {
        IAdvancedGameRuntimeService runtime = mock(IAdvancedGameRuntimeService.class);
        Fixture f = new Fixture(runtime, true);
        Map<String, Object> started = f.stop(11L, TIMER, false);
        Map<String, Object> notStarted = f.stop(12L, TIMER, false);
        Map<String, Object> before = new LinkedHashMap<>(started);
        List<GameRuntimeSession> own = List.of(new GameRuntimeSession());
        when(runtime.queryAdvancedGameStates(any(), any(), any(), anyCollection(), anyList())).thenAnswer(call -> {
            Collection<Long> ids = call.getArgument(3);
            assertEquals(List.of(11L, 12L), new ArrayList<>(ids));
            assertSame(own, call.getArgument(4), "复用 storyVoices 已读的个人局列表");
            Map<Long, Map<String, Object>> out = new LinkedHashMap<>();
            out.put(11L, Map.of("advancedGameState", "STARTED", "advancedGameSessionId", 51L));
            out.put(12L, Map.of("advancedGameState", "NOT_STARTED"));
            return out;
        });

        f.attach(own);

        assertEquals("STARTED", started.get("advancedGameState"));
        assertEquals(51L, started.get("advancedGameSessionId"));
        assertEquals("NOT_STARTED", notStarted.get("advancedGameState"));
        assertFalse(notStarted.containsKey("advancedGameSessionId"));
        started.remove("advancedGameState");
        started.remove("advancedGameSessionId");
        assertEquals(before, started, "既有字段原样");
    }

    @Test
    void stopWithoutEnabledSpecialGameGetsNeitherField() {
        IAdvancedGameRuntimeService runtime = mock(IAdvancedGameRuntimeService.class);
        Fixture f = new Fixture(runtime, true);
        Map<String, Object> basic = f.stop(11L, null, false);
        Map<String, Object> disabled = f.stop(12L, "{\"schemaVersion\":1,\"timer\":{\"enabled\":false}}", false);
        f.attach(List.of());
        assertFalse(basic.containsKey("advancedGameState"));
        assertFalse(disabled.containsKey("advancedGameState"));
        verify(runtime, never()).queryAdvancedGameStates(any(), any(), any(), any(), any());
    }

    @Test
    void lockedStopRevealsNothingNew() {
        IAdvancedGameRuntimeService runtime = mock(IAdvancedGameRuntimeService.class);
        Fixture f = new Fixture(runtime, true);
        Map<String, Object> locked = f.stop(11L, TIMER, true);
        f.attach(List.of());
        assertEquals(true, locked.get("locked"));
        assertFalse(locked.containsKey("advancedGameState"));
        assertFalse(locked.containsKey("advancedGameSessionId"));
        verify(runtime, never()).queryAdvancedGameStates(any(), any(), any(), any(), any());
    }

    @Test
    void notRegisteredViewerIsNotStartedWithoutReadingSessions() {
        IAdvancedGameRuntimeService runtime = mock(IAdvancedGameRuntimeService.class);
        Fixture f = new Fixture(runtime, false);
        Map<String, Object> stop = f.stop(11L, TIMER, false);
        f.attach(null);
        assertEquals("NOT_STARTED", stop.get("advancedGameState"));
        assertFalse(stop.containsKey("advancedGameSessionId"));
        verify(runtime, never()).queryAdvancedGameStates(any(), any(), any(), any(), any());
    }

    @Test
    void readFailureLeavesBothFieldsOutAndTheRestAsBefore() {
        IAdvancedGameRuntimeService runtime = mock(IAdvancedGameRuntimeService.class);
        when(runtime.queryAdvancedGameStates(any(), any(), any(), anyCollection(), any())).thenThrow(new IllegalStateException("db down"));
        Fixture f = new Fixture(runtime, true);
        Map<String, Object> stop = f.stop(11L, TIMER, false);
        Map<String, Object> before = new LinkedHashMap<>(stop);
        f.attach(List.of());
        assertEquals(before, stop);
    }

    @Test
    void stopMissingFromTheAnswerGetsNoField() {
        IAdvancedGameRuntimeService runtime = mock(IAdvancedGameRuntimeService.class);
        when(runtime.queryAdvancedGameStates(any(), any(), any(), anyCollection(), any())).thenReturn(Map.of());
        Fixture f = new Fixture(runtime, true);
        Map<String, Object> stop = f.stop(11L, TIMER, false);
        f.attach(List.of());
        assertFalse(stop.containsKey("advancedGameState"));
    }

    private static final class Fixture {
        final PlayNodeQueryApplication query = new PlayNodeQueryApplication();
        final PlayNodeQueryApplication.NodeProjection read;

        Fixture(IAdvancedGameRuntimeService runtime, boolean registered) {
            ReflectionTestUtils.setField(query, "advancedGameRuntimeService", runtime);
            read = new PlayNodeQueryApplication.NodeProjection(7L, false, 21L, 9L, null, registered, false, null,
                    new ArrayList<>(), new ArrayList<>(), Map.of(), Map.of(), new HashSet<>(Set.of()), 0, Set.of(),
                    new ArrayList<>(), null, PlayMode.LINEAR_ORIENTEERING, null, false, null);
        }

        Map<String, Object> stop(long nodeId, String config, boolean locked) {
            CmsTopicNode node = new CmsTopicNode();
            node.setId(nodeId);
            node.setTopicId(21L);
            CmsMemberTemplate template = new CmsMemberTemplate();
            template.setId(100L + nodeId);
            template.setAdvancedConfigJson(config);
            Map<String, Object> view = new LinkedHashMap<>();
            view.put("nodeId", nodeId);
            view.put("locked", locked);
            query.projectFrozenTemplate(read, new PlayNodeQueryApplication.NodeTask(node, view, 2, template), null);
            read.nodes.add(view);
            return view;
        }

        void attach(List<GameRuntimeSession> own) {
            ReflectionTestUtils.invokeMethod(query, "attachAdvancedGameStates", read, own);
        }
    }
}
