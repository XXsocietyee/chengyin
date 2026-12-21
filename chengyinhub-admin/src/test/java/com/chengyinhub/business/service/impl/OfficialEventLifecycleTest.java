package com.chengyinhub.business.service.impl;

import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;

import com.chengyinhub.business.domain.EventSignup;
import com.chengyinhub.business.domain.OfficialEvent;
import com.chengyinhub.business.mapper.EventSignupMapper;
import com.chengyinhub.business.mapper.MemberCollectibleMapper;
import com.chengyinhub.business.mapper.OfficialEventMapper;
import com.chengyinhub.business.service.IGrowthService;
import com.chengyinhub.business.service.IOfficialEventV2Service;
import com.chengyinhub.business.service.ISmsCouponHistoryService;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class OfficialEventLifecycleTest {

    @Test
    void runStatusFlow_V1活动结束与结算同刻时同轮先结算再结束() {
        OfficialEventMapper eventMapper = mock(OfficialEventMapper.class);
        EventSignupMapper signupMapper = mock(EventSignupMapper.class);
        IOfficialEventV2Service v2Service = mock(IOfficialEventV2Service.class);
        OfficialEventServiceImpl service = service(eventMapper, signupMapper, v2Service);

        Date boundary = new Date(System.currentTimeMillis() - 60_000L);
        OfficialEvent event = event(OfficialEvent.ST_LIVE, boundary, boundary);
        EventSignup signup = signup();
        when(eventMapper.selectActiveForFlow()).thenReturn(Collections.singletonList(event));
        when(eventMapper.selectOfficialEventById(1L)).thenReturn(event);
        allowTransitions(eventMapper, event);
        when(signupMapper.selectByEvent(1L)).thenReturn(Collections.singletonList(signup));
        when(signupMapper.claimReward(101L, EventSignup.ST_REWARDED)).thenReturn(1);

        service.runStatusFlow();

        InOrder lifecycle = inOrder(eventMapper, signupMapper);
        lifecycle.verify(eventMapper).transitionV1Status(1L, OfficialEvent.ST_LIVE, OfficialEvent.ST_SETTLING);
        lifecycle.verify(eventMapper).selectOfficialEventById(1L);
        lifecycle.verify(signupMapper).selectByEvent(1L);
        lifecycle.verify(signupMapper).claimReward(101L, EventSignup.ST_REWARDED);
        lifecycle.verify(eventMapper).transitionV1Status(1L, OfficialEvent.ST_SETTLING, OfficialEvent.ST_ENDED);
        assertEquals(OfficialEvent.ST_ENDED, event.getStatus());
        verify(signupMapper, times(1)).claimReward(101L, EventSignup.ST_REWARDED);
        verify(eventMapper, times(2)).transitionV1Status(eq(1L), anyInt(), anyInt());
        verify(eventMapper, never()).updateOfficialEvent(any());
        verify(v2Service).runLifecycle();
    }

    @Test
    void runStatusFlow_V1常规结算窗口保持SETTLING并执行结算() {
        OfficialEventMapper eventMapper = mock(OfficialEventMapper.class);
        EventSignupMapper signupMapper = mock(EventSignupMapper.class);
        IOfficialEventV2Service v2Service = mock(IOfficialEventV2Service.class);
        IGrowthService growthService = mock(IGrowthService.class);
        OfficialEventServiceImpl service = service(eventMapper, signupMapper, v2Service,
                mock(ISmsCouponHistoryService.class), growthService);

        OfficialEvent event = event(OfficialEvent.ST_LIVE,
                new Date(System.currentTimeMillis() - 60_000L),
                new Date(System.currentTimeMillis() + 60_000L));
        event.setRewardJson("{\"settleXp\":50}");
        EventSignup signup = signup();
        signup.setProgress(1);
        when(eventMapper.selectActiveForFlow()).thenReturn(Collections.singletonList(event));
        when(eventMapper.selectOfficialEventById(1L)).thenReturn(event);
        allowTransitions(eventMapper, event);
        when(signupMapper.selectByEvent(1L)).thenReturn(Collections.singletonList(signup));
        when(signupMapper.claimReward(101L, EventSignup.ST_REWARDED)).thenReturn(1, 0);

        service.runStatusFlow();
        service.runStatusFlow();

        assertEquals(OfficialEvent.ST_SETTLING, event.getStatus());
        verify(eventMapper).transitionV1Status(1L, OfficialEvent.ST_LIVE, OfficialEvent.ST_SETTLING);
        verify(eventMapper, never()).updateOfficialEvent(any());
        verify(signupMapper, times(2)).claimReward(101L, EventSignup.ST_REWARDED);
        verify(growthService, times(1)).addExp(501L, 50, "官方活动结算奖 event=1");
        verify(v2Service, times(2)).runLifecycle();
    }

    @Test
    void runStatusFlow_V1结算发奖失败时保留SETTLING供下轮重试() {
        OfficialEventMapper eventMapper = mock(OfficialEventMapper.class);
        EventSignupMapper signupMapper = mock(EventSignupMapper.class);
        IOfficialEventV2Service v2Service = mock(IOfficialEventV2Service.class);
        ISmsCouponHistoryService couponService = mock(ISmsCouponHistoryService.class);
        OfficialEventServiceImpl service = service(eventMapper, signupMapper, v2Service,
                couponService, mock(IGrowthService.class));

        Date boundary = new Date(System.currentTimeMillis() - 60_000L);
        OfficialEvent event = event(OfficialEvent.ST_LIVE, boundary, boundary);
        event.setRewardJson("{\"settleCouponId\":77}");
        EventSignup signup = signup();
        signup.setProgress(1);
        when(eventMapper.selectActiveForFlow()).thenReturn(Collections.singletonList(event));
        when(eventMapper.selectOfficialEventById(1L)).thenReturn(event);
        allowTransitions(eventMapper, event);
        when(signupMapper.selectByEvent(1L)).thenReturn(Collections.singletonList(signup));
        when(signupMapper.claimReward(101L, EventSignup.ST_REWARDED)).thenReturn(1);
        when(couponService.grantCouponById(501L, 77L)).thenReturn(false);

        service.runStatusFlow();

        assertEquals(OfficialEvent.ST_SETTLING, event.getStatus());
        verify(eventMapper).transitionV1Status(1L, OfficialEvent.ST_LIVE, OfficialEvent.ST_SETTLING);
        verify(eventMapper, never()).transitionV1Status(1L, OfficialEvent.ST_SETTLING, OfficialEvent.ST_ENDED);
        verify(eventMapper, never()).updateOfficialEvent(any());
        verify(signupMapper, times(1)).claimReward(101L, EventSignup.ST_REWARDED);
        verify(v2Service).runLifecycle();
    }

    @Test
    void runStatusFlow_V2活动保持委托现有生命周期且V1路径不写入() {
        OfficialEventMapper eventMapper = mock(OfficialEventMapper.class);
        EventSignupMapper signupMapper = mock(EventSignupMapper.class);
        IOfficialEventV2Service v2Service = mock(IOfficialEventV2Service.class);
        OfficialEventServiceImpl service = service(eventMapper, signupMapper, v2Service);

        Date boundary = new Date(System.currentTimeMillis() - 60_000L);
        OfficialEvent event = event(OfficialEvent.ST_LIVE, boundary, boundary);
        event.setContractVersion(2);
        when(eventMapper.selectActiveForFlow()).thenReturn(Collections.singletonList(event));

        service.runStatusFlow();

        assertEquals(OfficialEvent.ST_LIVE, event.getStatus());
        verify(eventMapper, never()).transitionV1Status(any(), anyInt(), anyInt());
        verify(eventMapper, never()).updateOfficialEvent(any(OfficialEvent.class));
        verify(signupMapper, never()).selectByEvent(any(Long.class));
        verify(v2Service).runLifecycle();
    }

    @Test
    void lifecycleStatementChecksIdScannedStatusAndLegacyContract() throws Exception {
        var config = new Configuration();
        config.getTypeAliasRegistry().registerAlias(OfficialEvent.class);
        String resource = "mapper/business/OfficialEventMapper.xml";
        try (var in = getClass().getClassLoader().getResourceAsStream(resource)) {
            assertNotNull(in);
            new XMLMapperBuilder(in, config, resource, config.getSqlFragments()).parse();
        }
        var sql = config.getMappedStatement(OfficialEventMapper.class.getName() + ".transitionV1Status")
                .getBoundSql(Map.of("id", 1L, "expected", 3, "next", 4));
        assertEquals("update official_event set status = ?, update_time = now() "
                        + "where id = ? and status = ? and status in (1, 2, 3, 4) "
                        + "and (contract_version = 1 or contract_version is null)",
                sql.getSql().trim().replaceAll("\\s+", " "));
        assertEquals(List.of("next", "id", "expected"),
                sql.getParameterMappings().stream().map(p -> p.getProperty()).toList());
    }

    @Test
    void staleScanCannotReopenOrSettleAfterLosingTheTransition() {
        var events = mock(OfficialEventMapper.class);
        var signups = mock(EventSignupMapper.class);
        var v2 = mock(IOfficialEventV2Service.class);
        var service = service(events, signups, v2);
        Date past = new Date(System.currentTimeMillis() - 60_000);
        var scheduled = event(OfficialEvent.ST_SCHEDULED, null, null);
        scheduled.setContractVersion(null);
        scheduled.setActivityStart(past);
        var expired = event(OfficialEvent.ST_LIVE, past, past);
        expired.setId(2L);
        when(events.selectActiveForFlow()).thenReturn(List.of(scheduled, expired));
        when(events.transitionV1Status(1L, OfficialEvent.ST_SCHEDULED, OfficialEvent.ST_LIVE)).thenReturn(0);
        when(events.transitionV1Status(2L, OfficialEvent.ST_LIVE, OfficialEvent.ST_SETTLING)).thenReturn(0);

        service.runStatusFlow();

        verify(events).transitionV1Status(1L, OfficialEvent.ST_SCHEDULED, OfficialEvent.ST_LIVE);
        verify(events).transitionV1Status(2L, OfficialEvent.ST_LIVE, OfficialEvent.ST_SETTLING);
        verify(events, times(2)).transitionV1Status(any(), anyInt(), anyInt());
        verify(events, never()).selectOfficialEventById(any());
        verify(signups, never()).selectByEvent(any());
        verify(events, never()).updateOfficialEvent(any());
        verify(v2).runLifecycle();
    }

    @Test
    void pendingRetryRereadsTheContractAndCannotOverwriteTakedownDuringSettlement() {
        var events = mock(OfficialEventMapper.class);
        var signups = mock(EventSignupMapper.class);
        var v2 = mock(IOfficialEventV2Service.class);
        var service = service(events, signups, v2);
        Date past = new Date(System.currentTimeMillis() - 60_000);
        var pending = event(OfficialEvent.ST_SETTLING, past, past);
        var offline = event(OfficialEvent.ST_OFFLINE, past, past);
        var replaced = event(OfficialEvent.ST_SETTLING, past, past);
        replaced.setContractVersion(2);
        when(events.selectActiveForFlow()).thenReturn(List.of(pending));
        when(events.selectOfficialEventById(1L)).thenReturn(offline, replaced, pending);
        service.runStatusFlow();
        service.runStatusFlow();
        verify(events, never()).transitionV1Status(any(), anyInt(), anyInt());
        verify(signups, never()).selectByEvent(any());
        verify(v2, never()).settle(any());

        when(signups.selectByEvent(1L)).thenReturn(List.of());
        when(events.transitionV1Status(1L, OfficialEvent.ST_SETTLING, OfficialEvent.ST_ENDED)).thenReturn(0);
        service.runStatusFlow();
        verify(signups).selectByEvent(1L);
        verify(events).transitionV1Status(1L, OfficialEvent.ST_SETTLING, OfficialEvent.ST_ENDED);
        verify(events, never()).updateOfficialEvent(any());
    }

    @Test
    void expiredOrStoppedV1EventsKeepHistoryButLoseThePlayableEntry() {
        var events = mock(OfficialEventMapper.class);
        var signups = mock(EventSignupMapper.class);
        var v2 = mock(IOfficialEventV2Service.class);
        var service = service(events, signups, v2);
        Date past = new Date(System.currentTimeMillis() - 60_000);
        Date future = new Date(System.currentTimeMillis() + 60_000);
        var live = event(OfficialEvent.ST_LIVE, future, future);
        var scheduled = event(OfficialEvent.ST_SCHEDULED, future, future);
        scheduled.setSignupStart(future);
        var paused = event(OfficialEvent.ST_LIVE, future, future);
        paused.setControlState("PAUSED");
        var list = List.of(live, scheduled, paused, event(OfficialEvent.ST_LIVE, past, future),
                event(OfficialEvent.ST_SIGNUP, null, past), event(OfficialEvent.ST_SETTLING, null, null),
                event(OfficialEvent.ST_ENDED, null, null), event(OfficialEvent.ST_REVIEWED, null, null));
        for (int i = 0; i < list.size(); i++) {
            var row = list.get(i);
            row.setId(i + 1L);
            row.setContentJson("{\"roam\":true}");
            row.setBannerEnabled(1);
        }
        when(events.selectPublicList(null)).thenReturn(list);
        when(events.selectOfficialEventById(4L)).thenReturn(list.get(3));
        var publicRows = service.listPublic(null, null);
        assertEquals(list.size(), publicRows.size());
        assertEquals(1, publicRows.get(0).get("bannerEnabled"));
        assertEquals(1, publicRows.get(1).get("bannerEnabled"));
        assertEquals(Boolean.TRUE, publicRows.get(0).get("roamEnabled"));
        for (int i = 2; i < list.size(); i++) {
            assertEquals(list.get(i).getStatus(), publicRows.get(i).get("status"));
            assertEquals(0, publicRows.get(i).get("bannerEnabled"));
            assertEquals(Boolean.FALSE, publicRows.get(i).get("roamEnabled"));
        }
        assertEquals(0, service.detail(4L, null).get("bannerEnabled"));
        var active = service.activeForRoam(null, null);
        assertEquals(1, active.size());
        assertEquals(1L, active.get(0).get("id"));
        assertTrue(list.stream().allMatch(e -> e.getBannerEnabled() == 1));

        var offline = event(OfficialEvent.ST_OFFLINE, future, future);
        offline.setContentJson("{\"roam\":true}");
        offline.setBannerEnabled(1);
        when(events.selectOfficialEventById(1L)).thenReturn(offline);
        when(signups.selectByMember(501L)).thenReturn(List.of(signup()));
        assertNull(service.detail(1L, 501L));
        var history = service.myEvents(501L);
        assertEquals(1, history.size());
        assertEquals(OfficialEvent.ST_OFFLINE, history.get(0).get("status"));
        assertEquals(0, history.get(0).get("bannerEnabled"));
        assertEquals(Boolean.FALSE, history.get(0).get("roamEnabled"));
    }

    private void allowTransitions(OfficialEventMapper events, OfficialEvent event) {
        when(events.transitionV1Status(eq(event.getId()), anyInt(), anyInt())).thenAnswer(call -> {
            if (!event.getStatus().equals(call.getArgument(1))) return 0;
            event.setStatus(call.getArgument(2));
            return 1;
        });
    }

    private OfficialEventServiceImpl service(OfficialEventMapper eventMapper,
                                             EventSignupMapper signupMapper,
                                             IOfficialEventV2Service v2Service) {
        return service(eventMapper, signupMapper, v2Service,
                mock(ISmsCouponHistoryService.class), mock(IGrowthService.class));
    }

    private OfficialEventServiceImpl service(OfficialEventMapper eventMapper,
                                             EventSignupMapper signupMapper,
                                             IOfficialEventV2Service v2Service,
                                             ISmsCouponHistoryService couponService,
                                             IGrowthService growthService) {
        OfficialSettlementHelper settlementHelper = new OfficialSettlementHelper();
        ReflectionTestUtils.setField(settlementHelper, "signupMapper", signupMapper);
        ReflectionTestUtils.setField(settlementHelper, "collectibleMapper", mock(MemberCollectibleMapper.class));
        ReflectionTestUtils.setField(settlementHelper, "couponHistoryService", couponService);
        ReflectionTestUtils.setField(settlementHelper, "growthService", growthService);
        ReflectionTestUtils.setField(settlementHelper, "alarmService", mock(AlarmService.class));

        OfficialEventServiceImpl service = new OfficialEventServiceImpl();
        ReflectionTestUtils.setField(service, "eventMapper", eventMapper);
        ReflectionTestUtils.setField(service, "signupMapper", signupMapper);
        ReflectionTestUtils.setField(service, "settlementHelper", settlementHelper);
        ReflectionTestUtils.setField(service, "officialEventV2Service", v2Service);
        return service;
    }

    private OfficialEvent event(int status, Date activityEnd, Date settleTime) {
        OfficialEvent event = new OfficialEvent();
        event.setId(1L);
        event.setStatus(status);
        event.setContractVersion(1);
        event.setActivityEnd(activityEnd);
        event.setSettleTime(settleTime);
        return event;
    }

    private EventSignup signup() {
        EventSignup signup = new EventSignup();
        signup.setId(101L);
        signup.setEventId(1L);
        signup.setMemberId(501L);
        signup.setProgress(0);
        signup.setRewardClaimed(0);
        signup.setStatus(EventSignup.ST_DOING);
        return signup;
    }
}
