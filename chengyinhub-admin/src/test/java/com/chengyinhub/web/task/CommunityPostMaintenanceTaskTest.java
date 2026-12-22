package com.chengyinhub.web.task;

import com.chengyinhub.business.service.ICommunityPostService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CommunityPostMaintenanceTaskTest {

    @Test
    void skippedRowsMakeTheJobLogShowAFailure() {
        assertDoesNotThrow(() -> taskReturning(0).run());
        IllegalStateException failure = assertThrows(IllegalStateException.class, () -> taskReturning(2).run());
        assertTrue(failure.getMessage().contains("2 行"));
    }

    private static CommunityPostMaintenanceTask taskReturning(int failures) {
        ICommunityPostService service = mock(ICommunityPostService.class);
        when(service.runMaintenance(50)).thenReturn(
                Map.of("enforcements", 1, "outbox", 1, "erasures", 1, "guidelineNotices", 0, "failures", failures));
        CommunityPostMaintenanceTask task = new CommunityPostMaintenanceTask();
        ReflectionTestUtils.setField(task, "communityPostService", service);
        return task;
    }
}
