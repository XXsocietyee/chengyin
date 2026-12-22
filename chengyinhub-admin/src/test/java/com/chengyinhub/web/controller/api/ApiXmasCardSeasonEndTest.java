package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.festival.FestivalCalendarService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.system.service.ISysConfigService;
import com.chengyinhub.web.service.verify.XmasCardClaimApplication;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** r17-L16 §1 圣诞退役:2027-01-04T00:00+08:00 之前写接口原样调用;之后写接口返回 SEASON_ENDED,读接口照常。 */
class ApiXmasCardSeasonEndTest {
    private static final long PLAYER = 42L;
    private static final AjaxResult OK = AjaxResult.success("ok");

    private static ApiXmasCardController controller(XmasCardClaimApplication app, String now) {
        ApiXmasCardController c = new ApiXmasCardController() {
            @Override public Long getAppUserId() { return PLAYER; }
        };
        ReflectionTestUtils.setField(c, "xmasCardClaimApplication", app);
        if (now != null) {
            ISysConfigService config = mock(ISysConfigService.class);
            ReflectionTestUtils.setField(c, "festivalCalendarService", new FestivalCalendarService(config,
                    Clock.fixed(OffsetDateTime.parse(now).toInstant(), ZoneOffset.UTC)));
        }
        return c;
    }

    private static XmasCardClaimApplication app() {
        XmasCardClaimApplication app = mock(XmasCardClaimApplication.class);
        when(app.issue(anyLong(), any())).thenReturn(OK);
        when(app.redeem(anyLong(), any())).thenReturn(OK);
        when(app.lightTree(anyLong(), any(), any())).thenReturn(OK);
        when(app.recordEnding(anyLong(), any(), any())).thenReturn(OK);
        when(app.leaveWish(anyLong(), any(), any(), any(), any())).thenReturn(OK);
        when(app.itemEvent(anyLong(), any(), any(), any(), any())).thenReturn(OK);
        when(app.verifyTree(anyLong(), any(), any(), any(), any(), any())).thenReturn(OK);
        when(app.issueTreeGift(anyLong(), any())).thenReturn(OK);
        when(app.verify(anyLong(), any())).thenReturn(OK);
        when(app.wishes(anyLong(), any())).thenReturn(OK);
        when(app.notes(anyLong())).thenReturn(OK);
        when(app.items(anyLong(), any())).thenReturn(OK);
        when(app.trees(anyLong(), any())).thenReturn(OK);
        when(app.pulse()).thenReturn(Collections.<String, Object>emptyMap());
        return app;
    }

    private static List<Function<ApiXmasCardController, AjaxResult>> writes() {
        return Arrays.asList(
                c -> c.claimCode(1L),
                c -> c.redeem("CODE"),
                c -> c.light(1L, 2L),
                c -> c.ending(1L, "future"),
                c -> c.wish(1L, "hi", "other", null),
                c -> c.item(1L, "key", "found", "x"),
                c -> c.treeVerify(1L, 1, "p", 1.0, 2.0),
                c -> c.treeClaimCode(1L));
    }

    private static List<Function<ApiXmasCardController, AjaxResult>> reads() {
        return Arrays.asList(
                c -> c.verify("CODE"),
                c -> c.wishes(1L),
                c -> c.notes(),
                c -> c.items(1L),
                c -> c.trees(1L));
    }

    @Test
    void beforeRetirementEveryEndpointBehavesExactlyAsBefore() {
        for (String now : Arrays.asList("2026-12-22T16:11:00+08:00", "2027-01-03T23:59:59+08:00", "2027-01-03T15:59:59Z")) {
            ApiXmasCardController c = controller(app(), now);
            for (Function<ApiXmasCardController, AjaxResult> w : writes()) assertSame(OK, w.apply(c), now);
            for (Function<ApiXmasCardController, AjaxResult> r : reads()) assertSame(OK, r.apply(c), now);
        }
        // 日历未装配(老测试 / 局部装配):绝不提前关闭
        ApiXmasCardController bare = controller(app(), null);
        for (Function<ApiXmasCardController, AjaxResult> w : writes()) assertSame(OK, w.apply(bare));
    }

    @Test
    void afterRetirementWritesReturnSeasonEndedAndReadsStillWork() {
        for (String now : Arrays.asList("2027-01-04T00:00:00+08:00", "2027-01-03T16:00:00Z", "2027-03-01T10:00:00+08:00")) {
            XmasCardClaimApplication writeApp = mock(XmasCardClaimApplication.class);
            ApiXmasCardController c = controller(writeApp, now);
            for (Function<ApiXmasCardController, AjaxResult> w : writes()) {
                AjaxResult r = w.apply(c);
                assertFalse(r.isSuccess(), now);
                assertEquals("圣诞季已结束", r.get(AjaxResult.MSG_TAG));
                assertEquals("SEASON_ENDED", ((Map<?, ?>) r.get(AjaxResult.DATA_TAG)).get("code"));
            }
            verifyNoInteractions(writeApp);
            ApiXmasCardController reader = controller(app(), now);
            for (Function<ApiXmasCardController, AjaxResult> r : reads()) assertSame(OK, r.apply(reader), now);
            assertEquals(Boolean.TRUE, reader.pulse().isSuccess());
        }
    }
}
