package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.GameRuntimeSession;
import com.chengyinhub.business.domain.PlayAttemptLog;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.business.service.ObjectCardService;
import com.chengyinhub.business.service.ai.*;
import com.chengyinhub.business.service.support.AdvancedGameClock;
import com.chengyinhub.business.service.support.AppMediaReferenceGuard;
import com.chengyinhub.business.service.support.CurrentPlayTestFixtures;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.*;

import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * 不跑 AI 审图的拍照站(开关关 / 没有供应商 / 美国路线):SUBMIT_PHOTO_CHECK 不要同意、不建意图、不调模型、
 * 不占额度、不铸卡,照片按记录收下;其余闸与幂等照旧。审图开着时一切同今天。单元编排测试,不是 MySQL 证据。
 */
class PhotoWithoutAiCheckOrchestrationTest {
    private static final String CONFIG = "{\"schemaVersion\":1,\"photoCheck\":{\"enabled\":true,\"fallback\":\"retake\",\"maxTries\":3,\"xp\":5}}";
    private static final String CARD_CONFIG = "{\"schemaVersion\":1,\"photoCheck\":{\"enabled\":true,\"mode\":\"CARD\",\"maxTries\":3,\"xp\":5}}";
    private final ObjectMapper json = new ObjectMapper();
    private final AtomicReference<GameRuntimeSession> row = new AtomicReference<>();
    private final Map<String, PlayAttemptLog> receipts = new HashMap<>();
    private AdvancedGameRuntimeServiceImpl service;
    private GameRuntimeSessionMapper sessions;
    private PlayAttemptLogMapper attempts;
    private PhotoCheckIntentService intents;
    private ITopicRouteRuntimeService route;
    private ObjectCardService cards;
    private AppMediaReferenceGuard media;
    private PhotoCheckIntentCommand original;
    private PhotoCheckIntentView intent;
    private PhotoCheckVisionResult providerResult;
    private AbstractPlatformTransactionManager transactions;
    private int providerCalls;
    private String country;
    private final AtomicInteger evidenceChecks = new AtomicInteger();

    @BeforeEach void fixture() {
        service = new AdvancedGameRuntimeServiceImpl();
        sessions = mock(GameRuntimeSessionMapper.class); attempts = mock(PlayAttemptLogMapper.class);
        intents = mock(PhotoCheckIntentService.class); route = mock(ITopicRouteRuntimeService.class);
        cards = mock(ObjectCardService.class); media = mock(AppMediaReferenceGuard.class);
        ReflectionTestUtils.setField(service, "sessionMapper", sessions);
        ReflectionTestUtils.setField(service, "attemptMapper", attempts);
        ReflectionTestUtils.setField(service, "photoCheckIntentService", intents);
        ReflectionTestUtils.setField(service, "topicRouteRuntimeService", route);
        ReflectionTestUtils.setField(service, "objectCardService", cards);
        ReflectionTestUtils.setField(service, "mediaReferences", media);
        ReflectionTestUtils.setField(service, "photoEvidenceVerifier", (java.util.function.BiConsumer<String, Long>) (url, actor) -> {
            if (!url.startsWith("owned-") && !url.equals("processing:media-asset:701")) throw new IllegalArgumentException("照片不属于当前会员");
            evidenceChecks.incrementAndGet();
        });
        ReflectionTestUtils.setField(service, "clock", (AdvancedGameClock) () -> new Date(1_775_000_000_000L));
        CurrentPlayTestFixtures.installOn(service);
        gate(true, "unit-key");
        country = "CN";
        when(route.frozenRouteCountry(eq(7L), eq(19L), any())).thenAnswer(i -> country);
        when(media.processingUrl(anyString(), anyLong(), eq("IMAGE"))).thenAnswer(i -> "processing:" + i.getArgument(0));
        when(intents.requireOwnPhoto(7L, "media-asset:701")).thenReturn("media-asset:701");
        GameRuntimeSession s = new GameRuntimeSession(); s.setId(51L); s.setActivityId(0L); s.setTopicId(19L); s.setNodeId(29L);
        s.setOwnerType(1); s.setOwnerId(7L); s.setPlayInstanceId("default"); s.setVersion(0); s.setStatus(0);
        s.setStartedAt(new Date(1_774_999_000_000L)); s.setScore(0); s.setCompletedUnits(0); s.setStateJson("{}");
        s.setConfigSnapshotJson(CONFIG);
        row.set(s); receipts.clear(); original = null; intent = null; providerCalls = 0; evidenceChecks.set(0);
        providerResult = PhotoCheckVisionResult.concluded(true, 99, "original result");
        transactions = new AbstractPlatformTransactionManager() {
            protected Object doGetTransaction() { return new Snapshot(copy(row.get()), new HashMap<>(receipts), intent); }
            protected void doBegin(Object tx, TransactionDefinition def) { }
            protected void doCommit(DefaultTransactionStatus status) { }
            protected void doRollback(DefaultTransactionStatus status) {
                Snapshot before = (Snapshot) status.getTransaction();
                row.set(before.row()); receipts.clear(); receipts.putAll(before.receipts()); intent = before.intent();
            }
        };
        ReflectionTestUtils.setField(service, "transactionManager", transactions);
        when(sessions.selectAccessibleById(51L, 7L)).thenAnswer(i -> copy(row.get()));
        when(sessions.selectByIdForUpdate(51L)).thenAnswer(i -> { assertTx(); return copy(row.get()); });
        when(sessions.selectAccessibleByIdForUpdate(51L, 7L)).thenAnswer(i -> { assertTx(); return copy(row.get()); });
        when(sessions.updateStateCas(any())).thenAnswer(i -> {
            assertTx();
            GameRuntimeSession next = copy(i.getArgument(0)); next.setVersion(next.getVersion() + 1); row.set(next); return 1;
        });
        when(attempts.selectByIdempotencyKey(anyString())).thenAnswer(i -> receipts.get(i.getArgument(0)));
        when(attempts.selectByIdempotencyKeyForUpdate(anyString())).thenAnswer(i -> { assertTx(); return receipts.get(i.getArgument(0)); });
        when(attempts.insertPlayAttemptLog(any())).thenAnswer(i -> {
            assertTx(); PlayAttemptLog log = i.getArgument(0); log.setId(91L); receipts.put(log.getIdempotencyKey(), log); return 1;
        });
        when(intents.read(anyLong(), anyLong(), anyString(), anyString())).thenAnswer(i -> {
            assertTx(); if (intent == null) return null;
            if (!Objects.equals(i.getArgument(3), intent.requestFingerprint())) throw new ServiceException("original intent mismatch", 409);
            return intent;
        });
        when(intents.prepare(any())).thenAnswer(i -> {
            assertTx(); original = i.getArgument(0); intent = view(PhotoCheckIntentState.PREPARED, null, "NOT_SENT"); return intent;
        });
        when(intents.executeOnce(eq(7L), eq(81L), anyString())).thenAnswer(i -> {
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            providerCalls++;
            intent = view(PhotoCheckIntentState.RESULT_READY, providerResult, providerResult.isDegraded() ? "NOT_SENT" : "RECEIVED");
            return intent;
        });
        doAnswer(i -> {
            assertTx(); intent = view(PhotoCheckIntentState.APPLIED, intent.result(), intent.providerState()); return null;
        }).when(intents).markApplied(eq(81L), anyString(), eq(91L));
    }

    private void gate(boolean enabled, String key) {
        ReflectionTestUtils.setField(service, "photoAiCheckAvailability",
                new PhotoAiCheckAvailability(PhotoAiCheckAvailabilityTest.config(enabled, key), mock(LlmClient.class)));
    }
    private record Snapshot(GameRuntimeSession row, Map<String, PlayAttemptLog> receipts, PhotoCheckIntentView intent) { }
    private void assertTx() {
        assertTrue(TransactionSynchronizationManager.isActualTransactionActive());
        assertFalse(TransactionSynchronizationManager.isCurrentTransactionReadOnly());
    }
    private GameRuntimeSession copy(GameRuntimeSession s) { return json.convertValue(s, GameRuntimeSession.class); }
    private PhotoCheckIntentView view(PhotoCheckIntentState state, PhotoCheckVisionResult result, String providerState) {
        return new PhotoCheckIntentView(81L, 7L, 51L, state == PhotoCheckIntentState.APPLIED ? 91L : null,
                original.actionKey(), original.requestFingerprint(), state, result, "UNIT_RESULT", providerState);
    }
    private Map<String, Object> act() { return act("photo-original", 0); }
    private Map<String, Object> act(String key, int expected) {
        return service.act(7L, 51L, expected, key, "SUBMIT_PHOTO_CHECK", Map.of("imageUrl", "media-asset:701"));
    }
    private JsonNode photoState() throws Exception { return json.readTree(row.get().getStateJson()).path("photoCheck"); }
    @SuppressWarnings("unchecked")
    private Map<String, Object> photoView(Map<String, Object> result) {
        return (Map<String, Object>) ((Map<String, Object>) result.get("playKit")).get("photoCheck");
    }
    private void assertRecordedWithoutCheck(Map<String, Object> result) throws Exception {
        JsonNode photo = photoState();
        assertEquals("RECORDED", photo.path("verdict").asText());
        assertTrue(photo.path("passed").asBoolean());
        assertEquals("media-asset:701", photo.path("lastUrl").asText());
        assertEquals(0, row.get().getScore(), "no extra xp");
        assertEquals(1, row.get().getVersion());
        assertEquals(1, receipts.size());
        Map<String, Object> view = photoView(result);
        assertEquals(Boolean.FALSE, view.get("photoVerified"));
        assertEquals("XP_BADGE_ONLY", view.get("rewardCeiling"));
        assertEquals(Boolean.FALSE, view.get("agreementRequired"));
        assertFalse(result.containsKey(AdvancedGameRuntimeServiceImpl.PENDING_CARD_MINT));
        verify(intents, never()).prepare(any());
        verify(intents, never()).executeOnce(anyLong(), anyLong(), anyString());
        verify(intents, never()).markApplied(anyLong(), anyString(), anyLong());
        assertEquals(0, providerCalls);
        verifyNoInteractions(cards);
    }

    // ---- AI on: unchanged ----

    @Test void aiOnWithoutAgreementRefusesExactlyAsToday() {
        doThrow(new ServiceException("请先单独同意照片发送第三方模型处理", 400)
                .setData(Map.of("reason", "PHOTO_MODEL_CONSENT_REQUIRED"))).when(intents).prepare(any());
        ServiceException refusal = assertThrows(ServiceException.class, this::act);
        assertEquals(400, refusal.getCode());
        assertEquals(Map.of("reason", "PHOTO_MODEL_CONSENT_REQUIRED", "intentNotExecuted", true), refusal.getData());
        assertTrue(receipts.isEmpty()); assertEquals("{}", row.get().getStateJson());
        verify(intents, never()).requireOwnPhoto(anyLong(), anyString());
    }

    @Test void aiOnStillChecksAndViewAsksForAgreement() throws Exception {
        Map<String, Object> result = act();
        assertEquals(1, providerCalls); assertEquals("PASS", photoState().path("verdict").asText());
        assertEquals(5, row.get().getScore());
        assertEquals(Boolean.TRUE, photoView(result).get("agreementRequired"));
        verify(intents).prepare(any()); verify(intents, never()).requireOwnPhoto(anyLong(), anyString());
    }

    @Test void providerFailureIsNotOffAndKeepsDegradedPathWithAgreement() throws Exception {
        providerResult = PhotoCheckVisionResult.degraded("照片暂时无法审核");
        act();
        verify(intents).prepare(any()); assertEquals(1, providerCalls);
        assertEquals("DEGRADED", photoState().path("verdict").asText());
        assertTrue(photoState().path("degraded").asBoolean());
    }

    @Test void unknownCountryWithAiOnStillChecks() {
        country = null;
        act();
        verify(intents).prepare(any()); assertEquals(1, providerCalls);
    }

    // ---- no AI check: (a) switch off, (b) no provider, (c) US route ----

    @Test void switchOffRecordsWithoutAgreementIntentQuotaOrProvider() throws Exception {
        gate(false, "unit-key");
        Map<String, Object> result = act();
        assertRecordedWithoutCheck(result);
        verify(intents).requireOwnPhoto(7L, "media-asset:701");
    }

    @Test void missingKeyRecordsWithoutCheck() throws Exception {
        gate(true, "");
        assertRecordedWithoutCheck(act());
    }

    @Test void missingClientRecordsWithoutCheck() throws Exception {
        ReflectionTestUtils.setField(service, "photoAiCheckAvailability",
                new PhotoAiCheckAvailability(PhotoAiCheckAvailabilityTest.config(true, "unit-key"), null));
        assertRecordedWithoutCheck(act());
    }

    @Test void usRouteWithAiOnRecordsWithoutCheck() throws Exception {
        country = "US";
        assertRecordedWithoutCheck(act());
    }

    @Test void pictureCardStopMintsNoCardAndCallsNoExternalService() throws Exception {
        row.get().setConfigSnapshotJson(CARD_CONFIG);
        gate(false, "unit-key");
        Map<String, Object> result = act();
        service.finishPendingCardMint(result);
        assertRecordedWithoutCheck(result);
        assertFalse(result.containsKey("objectCard"));
    }

    @Test void foreignPictureIsStillRefusedAndNothingIsRecorded() {
        gate(false, "unit-key");
        when(intents.requireOwnPhoto(7L, "media-asset:701")).thenThrow(new ServiceException("媒体不属于当前账号，请重新上传", 403));
        ServiceException refusal = assertThrows(ServiceException.class, this::act);
        assertEquals(403, refusal.getCode());
        assertEquals(Boolean.TRUE, ((Map<?, ?>) refusal.getData()).get("intentNotExecuted"));
        assertTrue(receipts.isEmpty()); assertEquals("{}", row.get().getStateJson()); assertEquals(0, row.get().getVersion());
        verify(intents, never()).prepare(any());
    }

    @Test void staleVersionIsStillRefusedBeforeThePictureCheck() {
        gate(false, "unit-key");
        assertThrows(ServiceException.class, () -> act("photo-original", 1));
        verify(intents, never()).requireOwnPhoto(anyLong(), anyString());
        assertTrue(receipts.isEmpty());
    }

    @Test void deadlinePassedIsStillRefused() {
        gate(false, "unit-key");
        row.get().setDeadlineAt(new Date(1_774_999_500_000L));
        assertThrows(ServiceException.class, this::act);
        assertTrue(receipts.isEmpty()); verify(intents, never()).requireOwnPhoto(anyLong(), anyString());
    }

    @Test void repeatedRequestReturnsTheSameAnswerOnce() throws Exception {
        gate(false, "unit-key");
        Map<String, Object> first = act();
        row.get().setVersion(9);
        Map<String, Object> again = act();
        assertEquals(json.valueToTree(first), json.valueToTree(again));
        assertEquals(1, receipts.size()); verify(intents, times(1)).requireOwnPhoto(anyLong(), anyString());
        assertEquals(1, photoState().path("tries").asInt());
    }

    @Test void secondPictureAfterRecordedIsRefused() {
        gate(false, "unit-key");
        act();
        // the stop is done: a new picture under a new key is refused, nothing is recorded twice
        assertThrows(RuntimeException.class, () -> act("photo-second", 1));
        assertEquals(1, receipts.size());
    }

    // ---- the switch changed between the first request and its repeat ----

    @Test void resultReadyBeforeSwitchOffAppliesFirstResultWithoutRunningAgainOrMintingCard() throws Exception {
        row.get().setConfigSnapshotJson(CARD_CONFIG);
        new TransactionTemplate(transactions).execute(status -> {
            ReflectionTestUtils.invokeMethod(service, "admitPhoto", 7L, 51L, 0, "photo-original", Map.of("imageUrl", "media-asset:701"));
            return null;
        });
        intent = view(PhotoCheckIntentState.RESULT_READY, providerResult, "RECEIVED");
        gate(false, "unit-key");
        Map<String, Object> result = act();
        service.finishPendingCardMint(result);
        assertEquals(0, providerCalls);
        assertEquals("PASS", photoState().path("verdict").asText(), "first result kept");
        assertEquals(PhotoCheckIntentState.APPLIED, intent.state());
        verifyNoInteractions(cards);
    }

    @Test void preparedButNeverRunBeforeSwitchOffIsRecordedAndNeverRunsLater() throws Exception {
        new TransactionTemplate(transactions).execute(status -> {
            ReflectionTestUtils.invokeMethod(service, "admitPhoto", 7L, 51L, 0, "photo-original", Map.of("imageUrl", "media-asset:701"));
            return null;
        });
        assertEquals(PhotoCheckIntentState.PREPARED, intent.state());
        gate(false, "unit-key");
        Map<String, Object> first = act();
        assertEquals("RECORDED", photoState().path("verdict").asText());
        gate(true, "unit-key");
        Map<String, Object> again = act();
        assertEquals(json.valueToTree(first), json.valueToTree(again));
        verify(intents, never()).executeOnce(anyLong(), anyLong(), anyString());
        assertEquals(0, providerCalls); assertEquals(1, receipts.size());
    }

    @Test void inFlightBeforeSwitchOffStaysUnknownAndIsNotRecordedTwice() {
        new TransactionTemplate(transactions).execute(status -> {
            ReflectionTestUtils.invokeMethod(service, "admitPhoto", 7L, 51L, 0, "photo-original", Map.of("imageUrl", "media-asset:701"));
            return null;
        });
        intent = view(PhotoCheckIntentState.IN_FLIGHT, null, "UNKNOWN");
        gate(false, "unit-key");
        assertThrows(AiProviderOutcomeUnknownException.class, this::act);
        assertTrue(receipts.isEmpty()); assertEquals("{}", row.get().getStateJson());
        verify(intents, never()).requireOwnPhoto(anyLong(), anyString());
    }

    @Test void recordedWhileOffIsReplayedAfterSwitchOn() throws Exception {
        gate(false, "unit-key");
        Map<String, Object> first = act();
        gate(true, "unit-key");
        Map<String, Object> again = act();
        assertEquals(json.valueToTree(first), json.valueToTree(again));
        verify(intents, never()).prepare(any()); assertEquals(0, providerCalls);
    }

    @Test void intentPreparedByAnotherRequestMeanwhileIsNotRecordedOnTop() {
        gate(false, "unit-key");
        PhotoCheckIntentCommand command = new PhotoCheckIntentCommand(7L, 51L, 0L, 19L, 29L, 7L, null, null, 1, 0, null,
                "default", "photo-original", "0".repeat(64), "media-asset:701", "", "0".repeat(64));
        ServiceException conflict = assertThrows(ServiceException.class, () -> new TransactionTemplate(transactions).execute(status -> {
            original = command; intent = view(PhotoCheckIntentState.PREPARED, null, "NOT_SENT");
            return ReflectionTestUtils.invokeMethod(service, "commitPhotoWithoutCheck", command, "photo-original",
                    Map.of("imageUrl", "media-asset:701"), null);
        }));
        assertEquals(409, conflict.getCode());
        assertTrue(receipts.isEmpty());
    }

    // ---- team session ----

    @Test void teamSessionKeepsSharedRunChecks() throws Exception {
        String initial = "{\"runtimeAuthorityEpoch\":4,\"originalGameSessionId\":70}";
        row.get().setStateJson(initial); row.get().setOwnerType(2); row.get().setOwnerId(17L); row.get().setPlayInstanceId("shared-instance");
        com.chengyinhub.business.service.IGameSessionRuntimeService shared = mock(com.chengyinhub.business.service.IGameSessionRuntimeService.class);
        ReflectionTestUtils.setField(service, "gameSessionRuntimeService", shared);
        when(shared.sharedRouteSnapshot(7L, 19L, 0L, 29L)).thenReturn(json.createObjectNode()
                .put("teamId", 17).put("runtimeInstance", "shared-instance").put("authorityEpoch", 4));
        country = "US";
        act();
        verify(shared, atLeast(2)).assertSharedRouteWritable(7L, 19L, 0L, 29L, 4);
        assertEquals("RECORDED", photoState().path("verdict").asText());
        verify(intents, never()).prepare(any());
    }

    @Test void teamSessionOfAnotherTeamIsRefused() {
        row.get().setStateJson("{\"runtimeAuthorityEpoch\":4}"); row.get().setOwnerType(2); row.get().setOwnerId(17L); row.get().setPlayInstanceId("shared-instance");
        com.chengyinhub.business.service.IGameSessionRuntimeService shared = mock(com.chengyinhub.business.service.IGameSessionRuntimeService.class);
        ReflectionTestUtils.setField(service, "gameSessionRuntimeService", shared);
        when(shared.sharedRouteSnapshot(7L, 19L, 0L, 29L)).thenReturn(json.createObjectNode()
                .put("teamId", 18).put("runtimeInstance", "shared-instance").put("authorityEpoch", 4));
        gate(false, "unit-key");
        ServiceException refusal = assertThrows(ServiceException.class, this::act);
        assertEquals(409, refusal.getCode());
        assertTrue(receipts.isEmpty()); verify(intents, never()).requireOwnPhoto(anyLong(), anyString());
    }

    // ---- SUBMIT_PHOTO_RECORD at a stop with an AI check ----

    @Test void photoRecordWithPictureWorksOnlyWhenNoCheckRuns() throws Exception {
        Map<String, Object> picture = Map.of("imageUrl", "owned-7.jpg");
        IllegalArgumentException refused = assertThrows(IllegalArgumentException.class,
                () -> service.act(7L, 51L, 0, "record-on", "SUBMIT_PHOTO_RECORD", picture));
        assertEquals("这一站拍照需要审核", refused.getMessage());
        gate(false, "unit-key");
        Map<String, Object> result = service.act(7L, 51L, 0, "record-off", "SUBMIT_PHOTO_RECORD", picture);
        assertEquals("RECORDED", photoState().path("verdict").asText());
        assertEquals("owned-7.jpg", photoState().path("lastUrl").asText());
        assertEquals(1, evidenceChecks.get());
        assertEquals(Boolean.FALSE, photoView(result).get("photoVerified"));
        verify(intents, never()).prepare(any());
    }

    @Test void photoRecordWithForeignPictureIsRefusedWhenNoCheckRuns() {
        gate(false, "unit-key");
        assertThrows(IllegalArgumentException.class,
                () -> service.act(7L, 51L, 0, "record-foreign", "SUBMIT_PHOTO_RECORD", Map.of("imageUrl", "foreign.jpg")));
        assertTrue(receipts.isEmpty());
    }

    @Test void photoRecordTextConfirmedWorksOnAndOff() throws Exception {
        service.act(7L, 51L, 0, "text-on", "SUBMIT_PHOTO_RECORD", Map.of("textConfirmed", true));
        assertTrue(photoState().path("textConfirmed").asBoolean());
        assertTrue(photoState().path("passed").asBoolean());
        row.get().setStateJson("{}"); row.get().setVersion(0); receipts.clear();
        gate(false, "unit-key");
        service.act(7L, 51L, 0, "text-off", "SUBMIT_PHOTO_RECORD", Map.of("textConfirmed", true));
        assertTrue(photoState().path("textConfirmed").asBoolean());
        assertTrue(photoState().path("passed").asBoolean());
    }

    @Test void recordModeStopNeverAsksForAgreement() {
        row.get().setConfigSnapshotJson("{\"schemaVersion\":1,\"photoCheck\":{\"enabled\":true,\"mode\":\"RECORD\"}}");
        Map<String, Object> result = service.act(7L, 51L, 0, "record-mode", "SUBMIT_PHOTO_RECORD", Map.of("imageUrl", "owned-7.jpg"));
        assertEquals(Boolean.FALSE, photoView(result).get("agreementRequired"));
    }

    // ---- stops with several outcomes (outcomeRules version 1) ----

    private void r5Stop(String fallback) {
        String fb = fallback == null ? "" : ",\"fallback\":\"" + fallback + "\"";
        row.get().setConfigSnapshotJson("{\"schemaVersion\":1,\"photoCheck\":{\"enabled\":true,\"maxTries\":1" + fb + "},\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{}}}");
        // a frozen theme play-through settles the outcome on the route
        when(route.nodeRuntimeConfig(7L, 19L, 29L, 0L)).thenReturn(json.createObjectNode());
        when(route.genericPlayer(7L, 19L, 0L)).thenReturn(true);
        when(route.gameplayInstance(7L, 19L, 0L, 29L)).thenReturn("default");
    }

    private JsonNode settledDecision() {
        org.mockito.ArgumentCaptor<JsonNode> decision = org.mockito.ArgumentCaptor.forClass(JsonNode.class);
        verify(route).recordGameplayOutcome(eq(7L), eq(19L), any(), eq(29L), any(), any(), decision.capture(), any());
        return decision.getValue();
    }

    /** 不跑 AI 审图时交照片绝不比不交差:四种 fallback × 有照片/没照片 × 美国路线/开关关,一律走通过分支。 */
    @org.junit.jupiter.params.ParameterizedTest(name = "fallback={0} photo={1} us={2}")
    @org.junit.jupiter.params.provider.MethodSource("noCheckMatrix")
    void severalOutcomesWithoutCheckAlwaysTakePassBranch(String fallback, boolean photo, boolean usRoute) throws Exception {
        r5Stop(fallback);
        if (usRoute) country = "US"; else gate(false, "unit-key");
        if (photo) act();
        else service.act(7L, 51L, 0, "photo-text", "SUBMIT_PHOTO_RECORD", Map.of("textConfirmed", true));
        assertEquals("PASS", settledDecision().path("outcome").asText());
        JsonNode state = photoState();
        assertEquals("RECORDED", state.path("verdict").asText());
        assertTrue(state.path("passed").asBoolean());
        assertEquals(photo, !state.path("textConfirmed").asBoolean());
        assertEquals(0, row.get().getScore(), "no xp");
        assertEquals(photo ? 1 : 0, evidenceChecks.get(), "only the local provenance check of the picture");
        verify(intents, never()).prepare(any()); assertEquals(0, providerCalls);
        verifyNoInteractions(cards);
    }

    static java.util.stream.Stream<org.junit.jupiter.params.provider.Arguments> noCheckMatrix() {
        List<org.junit.jupiter.params.provider.Arguments> all = new ArrayList<>();
        for (String fallback : new String[] { "pass", "retake", "reject", null })
            for (boolean photo : new boolean[] { true, false })
                for (boolean us : new boolean[] { true, false })
                    all.add(org.junit.jupiter.params.provider.Arguments.of(fallback, photo, us));
        return all.stream();
    }

    /** 审过但失败(DEGRADED):作者的 fallback 照旧 —— 缺省走「没通过之后」,pass 走通过。 */
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({ "pass,PASS,FALLBACK_PASS", "retake,FAIL,REJECT", "reject,FAIL,REJECT", ",FAIL,REJECT" })
    void failedAttemptedCheckStillFollowsFallback(String fallback, String outcome, String verdict) throws Exception {
        r5Stop(fallback);
        ReflectionTestUtils.setField(service, "photoEvidenceVerifier", (java.util.function.BiConsumer<String, Long>) (url, actor) -> { });
        providerResult = PhotoCheckVisionResult.degraded("照片暂时无法审核");
        act();
        verify(intents).prepare(any()); assertEquals(1, providerCalls);
        assertEquals(outcome, settledDecision().path("outcome").asText());
        assertEquals(verdict, photoState().path("verdict").asText());
        assertTrue(photoState().path("degraded").asBoolean());
    }
}
