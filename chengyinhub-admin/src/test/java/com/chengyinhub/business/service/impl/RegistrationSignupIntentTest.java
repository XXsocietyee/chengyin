package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.service.*;
import com.chengyinhub.business.service.support.CommittedBusinessNotice;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.*;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.util.*;
import java.util.function.Supplier;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Producer decisions only. Manual synchronization here does not establish JDBC commit/rollback. */
class RegistrationSignupIntentTest {
    private CmsRegistrationServiceImpl service;
    private CmsRegistrationMapper registrations;
    private CmsTopicMapper topics;
    private ISystemNotificationIntentService intents;
    private IImService im;
    private INotifyService wx;
    private CommittedBusinessNotice notices;
    private CmsRegistration paid;

    @BeforeEach void fixture() {
        service = new CmsRegistrationServiceImpl();
        registrations = mock(CmsRegistrationMapper.class);
        topics = mock(CmsTopicMapper.class);
        intents = mock(ISystemNotificationIntentService.class);
        im = mock(IImService.class);
        wx = mock(INotifyService.class);
        notices = mock(CommittedBusinessNotice.class);
        ReflectionTestUtils.setField(service, "cmsRegistrationMapper", registrations);
        ReflectionTestUtils.setField(service, "cmsTopicMapper", topics);
        ReflectionTestUtils.setField(service, "systemNotificationIntents", intents);
        ReflectionTestUtils.setField(service, "imService", im);
        ReflectionTestUtils.setField(service, "notifyService", wx);
        ReflectionTestUtils.setField(service, "committedBusinessNotice", notices);
        paid = new CmsRegistration(); paid.setId(99L); paid.setMemberId(9L);
        paid.setOwnerType(1L); paid.setOwnerId(88L); paid.setPaymentStatus(2);
        when(registrations.selectCmsRegistrationById(99L)).thenReturn(paid);
        CmsTopic topic = new CmsTopic(); topic.setId(88L);
        when(topics.selectCmsTopicById(88L)).thenReturn(topic);
        when(intents.findIntentId(anyString())).thenReturn(null); // boxed Long default 0 is not absence
        when(intents.enqueue(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenReturn(501L);
        when(im.deliverSystemNotification(501L)).thenReturn(701L);
        doAnswer(call -> {
            if ("registration-signup".equals(call.getArgument(0))) ((Supplier<?>) call.getArgument(2)).get();
            return null;
        }).when(notices).dispatchInNewTransaction(anyString(), any(), any());
    }

    @AfterEach void releaseFixtureSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) TransactionSynchronizationManager.clearSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(false);
    }

    private void begin() {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        TransactionSynchronizationManager.initSynchronization();
    }
    private void register(List<Long> ids, Long member, boolean fresh) {
        ReflectionTestUtils.invokeMethod(service, "registerPaymentAfterCommit", ids, member, "原活动标题", fresh);
    }
    private void commitCallbacks() {
        for (TransactionSynchronization synchronization : TransactionSynchronizationManager.getSynchronizations()) synchronization.afterCommit();
    }

    @Test void outsideTransactionRejectsBeforeIntentOrDelivery() {
        assertThrows(ServiceException.class, () -> register(List.of(99L), 9L, true));
        verifyNoInteractions(intents, im, wx, notices);
    }
    @Test void freshWinnerUsesOriginalFirstIdAndOneCardOnlyAfterCommit() {
        begin(); register(List.of(99L, 98L), 9L, true);
        verify(intents).enqueue(9L, ImMessage.MSG_CARD, "报名成功",
                "{\"cardType\":\"signup\",\"topicId\":88,\"title\":\"报名成功\",\"sub\":\"你的报名已提交\"}", "registration-signup:99");
        verifyNoInteractions(im, wx, notices);
        commitCallbacks();
        verify(im, times(1)).deliverSystemNotification(501L);
        verify(im, never()).sendSystem(any(), any(), any(), any());
        verify(notices).dispatchInNewTransaction(eq("registration-qrcode"), eq(99L), any());
        verify(notices).dispatchInNewTransaction(eq("registration-qrcode"), eq(98L), any());
        verify(wx).notifySignupSuccess(9L, "原活动标题");
    }
    // 1226 #8:signup 卡副标题写报名时的活动名，自选日期票接参与日期；没有快照时退回主题名。
    @Test void freshSignupCardNamesTheThemeAndDateBesideTheOldKeys() {
        paid.setActivityTitle("外滩夜行"); paid.setParticipateDate("2026-12-30");
        begin(); register(List.of(99L), 9L, true);
        verify(intents).enqueue(9L, ImMessage.MSG_CARD, "报名成功",
                "{\"cardType\":\"signup\",\"topicId\":88,\"title\":\"报名成功\",\"sub\":\"外滩夜行 · 2026-12-30\"}", "registration-signup:99");
    }
    @Test void sessionSignupCardUsesSessionStartInChinaTime() {
        com.chengyinhub.business.mapper.CmsActivityMapper activities = mock(com.chengyinhub.business.mapper.CmsActivityMapper.class);
        ReflectionTestUtils.setField(service, "cmsActivityMapper", activities);
        com.chengyinhub.business.domain.CmsActivity activity = new com.chengyinhub.business.domain.CmsActivity();
        activity.setId(66L); activity.setTopicId(88L);
        activity.setStartDate(java.util.Date.from(java.time.Instant.parse("2026-12-30T11:00:00Z")));
        when(activities.selectCmsActivityById(66L)).thenReturn(activity);
        paid.setOwnerType(2L); paid.setOwnerId(66L);
        CmsTopic named = new CmsTopic(); named.setId(88L); named.setName("城市夜行");
        when(topics.selectCmsTopicById(88L)).thenReturn(named);
        begin(); register(List.of(99L), 9L, true);
        verify(intents).enqueue(9L, ImMessage.MSG_CARD, "报名成功",
                "{\"cardType\":\"signup\",\"topicId\":88,\"title\":\"报名成功\",\"sub\":\"城市夜行 · 2026-12-30 19:00\"}", "registration-signup:99");
    }
    // 订单带当地时区:副标题按 ClubEventZone.label 写当地时刻 + 缩写;没有时区、读失败都逐字同北京时间。
    @Test void sessionSignupCardUsesTheOrdersOwnTimeZoneWhenItHasOne() {
        com.chengyinhub.business.mapper.CmsActivityMapper activities = mock(com.chengyinhub.business.mapper.CmsActivityMapper.class);
        ReflectionTestUtils.setField(service, "cmsActivityMapper", activities);
        com.chengyinhub.business.domain.CmsActivity activity = new com.chengyinhub.business.domain.CmsActivity();
        activity.setId(66L); activity.setTopicId(88L);
        activity.setStartDate(java.util.Date.from(java.time.Instant.parse("2026-12-30T11:00:00Z")));
        when(activities.selectCmsActivityById(66L)).thenReturn(activity);
        paid.setOwnerType(2L); paid.setOwnerId(66L);
        CmsTopic named = new CmsTopic(); named.setId(88L); named.setName("城市夜行");
        when(topics.selectCmsTopicById(88L)).thenReturn(named);
        CmsRegistration zone = new CmsRegistration(); zone.setId(99L); zone.setTimezone("America/Los_Angeles");
        when(registrations.selectRegistrationTimezones(any())).thenReturn(List.of(zone));
        begin(); register(List.of(99L), 9L, true);
        verify(intents).enqueue(9L, ImMessage.MSG_CARD, "报名成功",
                "{\"cardType\":\"signup\",\"topicId\":88,\"title\":\"报名成功\",\"sub\":\"城市夜行 · 2026-12-30 03:00 PST\"}", "registration-signup:99");

        releaseFixtureSynchronization(); paid.setTimezone(null);
        when(registrations.selectRegistrationTimezones(any())).thenThrow(new IllegalStateException("read failed"));
        begin(); register(List.of(99L), 9L, true);
        verify(intents).enqueue(9L, ImMessage.MSG_CARD, "报名成功",
                "{\"cardType\":\"signup\",\"topicId\":88,\"title\":\"报名成功\",\"sub\":\"城市夜行 · 2026-12-30 19:00\"}", "registration-signup:99");
    }
    // 1226 B27:时区 = 订单的,否则活动 / 路线的,否则北京时间;中国时区逐字不变,不合法的存量值往下退且不报错。
    private com.chengyinhub.business.mapper.CmsActivityMapper sessionAt(String startUtc, String eventZone) {
        com.chengyinhub.business.mapper.CmsActivityMapper activities = mock(com.chengyinhub.business.mapper.CmsActivityMapper.class);
        ReflectionTestUtils.setField(service, "cmsActivityMapper", activities);
        ReflectionTestUtils.setField(service, "clubEventTimezoneResolver",
                new com.chengyinhub.business.service.support.ClubEventTimezoneResolver(activities));
        com.chengyinhub.business.domain.CmsActivity activity = new com.chengyinhub.business.domain.CmsActivity();
        activity.setId(66L); activity.setTopicId(88L);
        activity.setStartDate(java.util.Date.from(java.time.Instant.parse(startUtc)));
        when(activities.selectCmsActivityById(66L)).thenReturn(activity);
        Map<String, Object> zones = new HashMap<>();
        zones.put("eventTimezone", eventZone);
        when(activities.selectClubEventZones(66L)).thenReturn(zones);
        paid.setOwnerType(2L); paid.setOwnerId(66L);
        CmsTopic named = new CmsTopic(); named.setId(88L); named.setName("城市夜行");
        when(topics.selectCmsTopicById(88L)).thenReturn(named);
        return activities;
    }
    private void assertSignupSub(String sub) {
        begin(); register(List.of(99L), 9L, true);
        verify(intents).enqueue(9L, ImMessage.MSG_CARD, "报名成功",
                "{\"cardType\":\"signup\",\"topicId\":88,\"title\":\"报名成功\",\"sub\":\"" + sub + "\"}",
                "registration-signup:99");
        releaseFixtureSynchronization(); clearInvocations(intents);
    }
    @Test void shanghaiOrderSignupCardStaysByteIdentical() {
        sessionAt("2026-12-30T11:00:00Z", "America/Los_Angeles");
        paid.setTimezone("Asia/Shanghai");
        assertSignupSub("城市夜行 · 2026-12-30 19:00");
    }
    @Test void losAngelesOrderSignupCardInWinterAndSummer() {
        sessionAt("2027-01-15T03:00:00Z", null);
        paid.setTimezone("America/Los_Angeles");
        assertSignupSub("城市夜行 · 2027-01-14 19:00 PST");
        sessionAt("2027-07-15T02:00:00Z", null);
        assertSignupSub("城市夜行 · 2027-07-14 19:00 PDT");
    }
    @Test void orderWithoutZoneUsesTheEventZone() {
        sessionAt("2027-07-15T02:00:00Z", "America/Los_Angeles");
        when(registrations.selectRegistrationTimezones(any())).thenReturn(List.of());
        assertSignupSub("城市夜行 · 2027-07-14 19:00 PDT");
    }
    @Test void nothingKnownStaysBeijingTime() {
        sessionAt("2027-07-15T02:00:00Z", null);
        when(registrations.selectRegistrationTimezones(any())).thenReturn(List.of());
        assertSignupSub("城市夜行 · 2027-07-15 10:00");
    }
    @Test void invalidStoredZoneFallsBackWithoutError() {
        sessionAt("2027-01-15T03:00:00Z", "America/Los_Angeles");
        paid.setTimezone("+08:00");
        assertSignupSub("城市夜行 · 2027-01-14 19:00 PST");
        sessionAt("2027-01-15T03:00:00Z", "Not/AZone");
        paid.setTimezone("GMT+8");
        assertSignupSub("城市夜行 · 2027-01-15 11:00");
    }
    @Test void routeOrderWithoutZoneUsesThePublishedRouteZone() {
        CmsRegistration order = new CmsRegistration(); order.setId(77L); order.setOwnerType(1L); order.setOwnerId(88L);
        when(registrations.selectRegistrationTimezones(any())).thenReturn(List.of());
        com.chengyinhub.business.domain.vo.TopicContentRevisionView published = new com.chengyinhub.business.domain.vo.TopicContentRevisionView();
        published.setPublicManifestJson("{\"contentGeography\":{\"countryCode\":\"US\",\"timezone\":\"America/Los_Angeles\"}}");
        when(topics.selectLatestContentRevisionHeader(88L)).thenReturn(published);
        assertEquals(java.time.ZoneId.of("America/Los_Angeles"), service.noticeZone(order));
        when(topics.selectLatestContentRevisionHeader(88L)).thenThrow(new IllegalStateException("read failed"));
        order.setTimezone(null);
        assertNull(service.noticeZone(order), "读不到就是北京时间,不抛");
        assertNull(service.noticeZone(null));
    }
    @Test void historyWithoutOriginalIntentNeverCreatesOrSendsSignup() {
        begin(); register(List.of(99L), 9L, false); commitCallbacks();
        verify(intents).findIntentId("registration-signup:99");
        verify(intents, never()).enqueue(any(), any(), any(), any(), any());
        verifyNoInteractions(im, registrations, topics);
        verify(wx).notifySignupSuccess(9L, "原活动标题"); // existing WX branch is independent of the IM cut
    }
    @Test void historyWithOriginalIntentOnlyWakesThatIdentityWithoutLiveRebuild() {
        when(intents.findIntentId("registration-signup:99")).thenReturn(501L);
        begin(); register(List.of(99L), 9L, false); commitCallbacks();
        verify(im).deliverSystemNotification(501L);
        verify(intents, never()).enqueue(any(), any(), any(), any(), any());
        verifyNoInteractions(registrations, topics);
    }
    @Test void existingFreshIntentKeepsFrozenPayloadDespiteLiveChanges() {
        when(intents.findIntentId("registration-signup:99")).thenReturn(501L);
        paid.setMemberId(90L); paid.setOwnerId(888L);
        begin(); register(List.of(99L), 9L, true); commitCallbacks();
        verify(im).deliverSystemNotification(501L);
        verify(intents, never()).enqueue(any(), any(), any(), any(), any());
        verifyNoInteractions(registrations, topics);
    }
    @Test void missingOrMismatchedOriginalPaidRecipientRejectsBeforeEnqueue() {
        begin(); paid.setMemberId(19L);
        assertThrows(ServiceException.class, () -> register(List.of(99L), 9L, true));
        assertTrue(TransactionSynchronizationManager.getSynchronizations().isEmpty());
        verify(intents, never()).enqueue(any(), any(), any(), any(), any());
        verifyNoInteractions(im, wx, notices);
    }
    @Test void invalidIdentityRejectsWithoutAnyIntentLookup() {
        begin();
        for (List<Long> ids : List.of(Collections.<Long>emptyList(), List.of(0L), Arrays.asList((Long) null)))
            assertThrows(ServiceException.class, () -> register(ids, 9L, true));
        assertThrows(ServiceException.class, () -> register(List.of(99L), 0L, true));
        verifyNoInteractions(intents, im, wx, notices);
    }
    @Test void enqueueConflictCannotRegisterSuccessWakeOrExternalActions() {
        when(intents.enqueue(anyLong(), anyInt(), anyString(), anyString(), anyString()))
                .thenThrow(new ServiceException("原通知内容冲突"));
        begin(); assertThrows(ServiceException.class, () -> register(List.of(99L), 9L, true));
        assertTrue(TransactionSynchronizationManager.getSynchronizations().isEmpty());
        verifyNoInteractions(im, wx, notices);
    }
    @Test void missingOrInvalidIntentReceiptCannotBecomeAcceptedWake() {
        when(intents.enqueue(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenReturn(null, 0L);
        begin();
        assertThrows(ServiceException.class, () -> register(List.of(99L), 9L, true));
        assertThrows(ServiceException.class, () -> register(List.of(99L), 9L, true));
        assertTrue(TransactionSynchronizationManager.getSynchronizations().isEmpty());
        verifyNoInteractions(im, wx, notices);
    }
}
