package com.chengyinhub.web.service.play;

import com.chengyinhub.business.service.IReactiveLineService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** L13:companionLine 唯一的反应式接入点(与 L10 Cast 台词合并后也只留这一处)。 */
class CompanionReactiveHookTest {

    private PlayPlayerQueryApplication app(IReactiveLineService service) {
        PlayPlayerQueryApplication app = new PlayPlayerQueryApplication();
        ReflectionTestUtils.setField(app, "reactiveLineService", service);
        return app;
    }

    @Test
    void hitBecomesSpeakerPrefixedBubbleAndRawPayload() {
        IReactiveLineService service = mock(IReactiveLineService.class);
        Map<String, Object> hit = new LinkedHashMap<>();
        hit.put("text", "前面那家老店还开着");
        hit.put("speaker", "老李");
        when(service.query(any())).thenReturn(hit);
        Map<String, Object> out = app(service).reactiveCompanion(9L, 0L, 3L, 1, 4);
        assertEquals("老李：前面那家老店还开着", out.get("line"));
        assertEquals(hit, out.get("reactiveLine"));
    }

    @Test
    void missOrFailureFallsBackToOldPath() {
        IReactiveLineService service = mock(IReactiveLineService.class);
        when(service.query(any())).thenReturn(null);
        assertNull(app(service).reactiveCompanion(9L, 0L, 3L, 1, 4));
        when(service.query(any())).thenThrow(new IllegalStateException("db down"));
        assertNull(app(service).reactiveCompanion(9L, 0L, 3L, 1, 4));
        assertNull(app(null).reactiveCompanion(9L, 0L, 3L, 1, 4));
    }
}
