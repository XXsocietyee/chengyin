package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.domain.AiGenerationUsage;
import com.chengyinhub.business.mapper.AiGenerationLogMapper;
import com.chengyinhub.business.service.impl.AiGenerationUsageService;
import com.chengyinhub.web.controller.business.AiGenerationUsageController.Query;
import jakarta.servlet.http.HttpServletResponse;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AiGenerationUsageControllerTest {
    private final AiGenerationLogMapper mapper = mock(AiGenerationLogMapper.class);
    private final HttpServletResponse response = mock(HttpServletResponse.class);
    private final AiGenerationUsageController controller =
            new AiGenerationUsageController(new AiGenerationUsageService(mapper));

    @Test void adminOnlyTestGateAndNumericOutputContract() throws Exception {
        var type = AiGenerationUsageController.class;
        assertArrayEquals(new String[]{"studio-test & !prod & !production"},type.getAnnotation(Profile.class).value());
        var gate = type.getAnnotation(ConditionalOnProperty.class);
        assertArrayEquals(new String[]{"chengyin.studio.preview-enabled"},gate.name());
        assertEquals("true",gate.havingValue());
        assertEquals("@ss.hasPermi('business:ailog:list') and @ss.hasPermi('business:ailog:query')",
                type.getMethod("read",Query.class,HttpServletResponse.class).getAnnotation(PreAuthorize.class).value());
        assertEquals(Set.of("topicAttribution","logs","receipts"), Arrays.stream(AiGenerationUsage.class.getRecordComponents())
                .map(c -> c.getName()).collect(Collectors.toSet()));
        for (Class<?> counts : new Class<?>[]{AiGenerationUsage.Logs.class,AiGenerationUsage.Receipts.class})
            for (var field : counts.getRecordComponents()) assertEquals(long.class,field.getType());
    }

    @Test void invalidQueriesNeverReadAuditData() {
        for (Query query : new Query[]{null, new Query("ALL","9","2026-04-10"),
                new Query("MEMBER","0","2026-04-10"), new Query("TOPIC","1 OR 1=1","2026-04-10"),
                new Query("MEMBER","9223372036854775808","2026-04-10"),new Query("TOPIC","1","2026-02-30")})
            assertEquals(400,controller.read(query,response).get("code"));
        verifyNoInteractions(mapper);
    }

    @Test void oldSchemaDoesNotShowUnattributedCallsAsZeroOrLeakMemberReceiptsToTopics() {
        var result = controller.read(new Query("TOPIC","9","2026-04-10"),response);
        assertEquals(new AiGenerationUsage(false,null,null),result.get("data"));
        verify(response).setHeader("Cache-Control","no-store");
        verify(mapper).hasTopicColumn();
        verifyNoMoreInteractions(mapper);
    }

    @Test void noReceiptsAndReadFailureAreDistinctFromZeroEvidence() {
        var day = LocalDate.of(2026,4,10);
        var totals = new AiGenerationUsage.Logs(0,0,0,0,0,0,0,0,0,0);
        var query = new Query("MEMBER","9",day.toString());
        when(mapper.usageLogs(9L,null,false,day,day.plusDays(1))).thenReturn(totals);
        assertEquals(new AiGenerationUsage(false,totals,null),controller.read(query,response).get("data"));
        when(mapper.hasUsageReceipts()).thenReturn(true);
        when(mapper.usageReceipts(9L,"20260410")).thenThrow(new IllegalStateException("private details"));
        var failed = controller.read(query,response);
        assertEquals(503,failed.get("code"));
        assertFalse(failed.containsKey("data"));
        assertFalse(failed.toString().contains("private details"));
    }
}
