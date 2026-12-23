package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.NpcProfile;
import com.chengyinhub.business.mapper.ConsentRecordMapper;
import com.chengyinhub.business.mapper.NpcChatRequestMapper;
import com.chengyinhub.business.mapper.NpcProfileMapper;
import com.chengyinhub.business.mapper.NpcVoiceDeletionMapper;
import com.chengyinhub.business.mapper.NpcVoiceEnrollmentMapper;
import com.chengyinhub.business.service.ai.NpcVoiceDeletionJob;
import com.chengyinhub.business.service.ai.NpcVoiceEnrollmentService;
import com.chengyinhub.business.service.ai.NpcVoiceRetirement;
import com.chengyinhub.business.service.ai.NpcVoiceWithdrawalService;
import com.chengyinhub.business.service.ai.VoiceCloneClient;
import com.chengyinhub.business.service.ai.VoiceDeletionClient;
import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.business.service.impl.ConsentRecordServiceImpl;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.Timeout;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Withdrawing the voice agreement stops the voice — on real MySQL 8, real DDL (base snapshot + the repository's
 * migrations, the new one run twice), real mapper XML and the real services; only the voice provider and the
 * media deletion queue are stand-ins. The provider stand-in for deletion fails the test whenever the switch is off.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@Timeout(120)
class NpcVoiceWithdrawalMySqlIT {
    private static final String SUITE = "npc_voice_withdrawal";
    private static final long ME = 7L, OTHER = 9L;
    private static final long SHOP = 101L, STOP = 102L, COPY = 103L, OTHER_SHOP = 104L, LEGACY = 105L;

    private DriverManagerDataSource source;
    private JdbcTemplate db;
    private SqlSessionTemplate sql;
    private DataSourceTransactionManager manager;
    private TransactionTemplate tx;
    private VoiceCloneClient provider;
    private NpcVoiceEnrollmentService enrollments;
    private NpcVoiceRetirement retirement;
    private NpcVoiceWithdrawalService withdrawal;
    private ConsentRecordServiceImpl consents;
    private final AtomicInteger voiceSeq = new AtomicInteger();

    @BeforeAll
    void schema() throws Exception {
        source = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(source);
        P0AcceptanceSchema.baseTables(db, "npc_profile", "consent_record", "npc_chat_request");
        P0AcceptanceSchema.migrations(source,
                "migration_merchant_onsite_consent_scope_20260815.sql",
                "migration_npc_profile_merchant_fields_20260905.sql",
                "migration_merchant_npc_voice_20260909.sql",
                "migration_20261011_npc_voice_version.sql",
                "migration_npc_voice_enrollment_intent_20261024.sql",
                "migration_npc_voice_confirmed_attempt_20261024.sql",
                "migration_20261012_npc_chat_media_asset.sql",
                "migration_20261223_npc_voice_withdrawal.sql",
                "migration_20261223_npc_voice_withdrawal.sql");
        sql = P0AcceptanceSchema.sql(source, "NpcProfileMapper", "NpcVoiceEnrollmentMapper", "NpcVoiceDeletionMapper",
                "ConsentRecordMapper", "NpcChatRequestMapper");
        manager = new DataSourceTransactionManager(source);
        tx = new TransactionTemplate(manager);
        provider = mock(VoiceCloneClient.class);
        NpcProfileMapper profiles = sql.getMapper(NpcProfileMapper.class);
        retirement = new NpcVoiceRetirement(profiles, sql.getMapper(NpcVoiceDeletionMapper.class));
        enrollments = new NpcVoiceEnrollmentService(sql.getMapper(NpcVoiceEnrollmentMapper.class), profiles, provider, manager, retirement);
        withdrawal = new NpcVoiceWithdrawalService(enrollments, retirement, profiles);
        consents = new ConsentRecordServiceImpl();
        ReflectionTestUtils.setField(consents, "consentRecordMapper", sql.getMapper(ConsentRecordMapper.class));
        ReflectionTestUtils.setField(consents, "voiceWithdrawal", withdrawal);
    }

    @AfterAll
    void dropSchema() {
        P0AcceptanceSchema.drop(db, SUITE);
    }

    @BeforeEach
    void rows() throws Exception {
        for (String table : new String[]{"npc_voice_deletion", "npc_voice_enrollment_intent", "npc_profile", "consent_record", "npc_chat_request"}) {
            db.update("DELETE FROM " + table);
        }
        character(SHOP, 2, 31);
        character(STOP, 4, 41);
        character(OTHER_SHOP, 2, 32);
        character(LEGACY, 2, 33);
        db.update("UPDATE npc_profile SET voice_id='voice-legacy', voice_status=2, voice_sample='https://legacy.invalid/a.mp3' WHERE id=?", LEGACY);
        reset(provider);
        when(provider.usable()).thenReturn(true);
        when(provider.isReady(anyString())).thenReturn(true);
        when(provider.enroll(anyString())).thenAnswer(call -> "voice-" + voiceSeq.incrementAndGet());
    }

    private void character(long id, int scope, long scopeId) {
        db.update("INSERT INTO npc_profile(id,scope_type,scope_id,name,persona,audit_status,enabled,del_flag,active_slot,create_time,update_time) "
                + "VALUES(?,?,?,'角色','',1,1,'0',?,NOW(),NOW())", id, scope, scopeId, scope == 4 ? 1 : null);
    }

    private void copyOf(long id, long from, long nodeId) {
        character(id, 4, nodeId);
        db.update("UPDATE npc_profile c JOIN npc_profile s ON s.id=? SET c.voice_id=s.voice_id, c.voice_status=s.voice_status, "
                + "c.voice_sample=s.voice_sample WHERE c.id=?", from, id);
    }

    private void consent(long member, String event) {
        consent(member, event, "consent-" + UUID.randomUUID());
    }

    private void consent(long member, String event, String requestId) {
        tx.executeWithoutResult(s -> consents.record(member, "voice_clone_processing", "v1.1", "merchant_voice",
                event, requestId, null));
    }

    private NpcProfile enroll(long member, long npc, String sample) {
        int scope = npc == STOP || npc == COPY ? 4 : 2;
        long scopeId = db.queryForObject("SELECT scope_id FROM npc_profile WHERE id=?", Long.class, npc);
        return enrollments.enroll(member, scope, scopeId, npc, sample, () -> "approved-private-input");
    }

    private String voice(long npc) {
        return db.queryForObject("SELECT voice_id FROM npc_profile WHERE id=?", String.class, npc);
    }

    private Map<String, Object> voiceRow(long npc) {
        return db.queryForMap("SELECT voice_id, voice_status, voice_sample FROM npc_profile WHERE id=?", npc);
    }

    private List<Map<String, Object>> list() {
        return db.queryForList("SELECT voice_hash, voice_id, intent_id, reason, state, attempts, reason_code FROM npc_voice_deletion ORDER BY id");
    }

    private int listed(String voiceId) {
        return db.queryForObject("SELECT COUNT(*) FROM npc_voice_deletion WHERE voice_hash=SHA2(?,256)", Integer.class, voiceId);
    }

    private void assertSilent(long npc) {
        Map<String, Object> row = voiceRow(npc);
        assertNull(row.get("voice_id"), "character " + npc + " has no voice");
        assertEquals(0, ((Number) row.get("voice_status")).intValue());
        assertNull(row.get("voice_sample"));
    }

    @Test
    void withdrawalStopsOwnVoicesAtShopStopAndCopiesAndLeavesOthersAlone() {
        consent(ME, "AGREE");
        consent(OTHER, "AGREE");
        String shopVoice = enroll(ME, SHOP, "media-asset:11").getVoiceId();
        String stopVoice = enroll(ME, STOP, "media-asset:12").getVoiceId();
        String otherVoice = enroll(OTHER, OTHER_SHOP, "media-asset:13").getVoiceId();
        copyOf(COPY, STOP, 42);
        assertEquals(stopVoice, voice(COPY));
        db.update("INSERT INTO npc_chat_request(user_id,request_id,session_id,status,safety_decision,retryable,safe_text,ai,create_time,update_time) "
                + "VALUES(5,'req-audio',-31,'SUCCEEDED','PASS',0,'你好',1,NOW(),NOW())");
        assertEquals(1, sql.getMapper(NpcChatRequestMapper.class).bindApprovedVoiceAudio(5L, "req-audio", 12L, NpcVoiceRetirement.hash(shopVoice)));
        int intentsBefore = db.queryForObject("SELECT COUNT(*) FROM npc_voice_enrollment_intent", Integer.class);

        consent(ME, "REVOKE", "consent-withdraw-1");

        assertSilent(SHOP);
        assertSilent(STOP);
        assertSilent(COPY);
        assertEquals(otherVoice, voice(OTHER_SHOP), "a voice recorded by someone else stays");
        assertEquals("voice-legacy", voice(LEGACY), "unknown recorder: only counted, never removed automatically");
        List<Map<String, Object>> rows = list();
        assertEquals(2, rows.size());
        for (Map<String, Object> row : rows) {
            assertEquals("WITHDRAWN", row.get("reason"));
            assertEquals("WAITING", row.get("state"));
            assertNotNull(row.get("intent_id"));
        }
        assertEquals(1, listed(shopVoice));
        assertEquals(1, listed(stopVoice));
        assertEquals(0, listed(otherVoice));
        assertEquals(intentsBefore, db.queryForObject("SELECT COUNT(*) FROM npc_voice_enrollment_intent", Integer.class),
                "enrollment rows stay");
        assertEquals(List.of("READY", "READY", "READY"), db.queryForList("SELECT state FROM npc_voice_enrollment_intent ORDER BY id", String.class));
        assertEquals(java.util.Set.of(NpcVoiceRetirement.hash(shopVoice)), retirement.listedHashes(List.of(
                db.queryForObject("SELECT audio_voice_hash FROM npc_chat_request WHERE request_id='req-audio'", String.class))),
                "the stored reply audio of that voice is found as stopped");

        Map<String, Object> summary = withdrawal.summary();
        assertEquals(2L, summary.get("waiting"));
        assertEquals(0L, summary.get("awaitingId"));
        assertEquals(1, summary.get("unknownRecorder"));
        assertNotNull(summary.get("oldestRequestedAt"));
        assertFalse(summary.toString().contains("voice-"), "the figure never shows voice ids");

        // Repeat: same request replayed, then a new withdrawal: nothing changes and both succeed.
        List<Map<String, Object>> before = list();
        consent(ME, "REVOKE", "consent-withdraw-1");
        consent(ME, "REVOKE");
        assertEquals(before, list());
        assertEquals(2, db.queryForObject("SELECT COUNT(*) FROM consent_record WHERE member_id=? AND event_type='REVOKE'", Integer.class, ME),
                "the replayed request id adds no row");
    }

    @Test
    void withdrawalWithoutAnyVoiceChangesNothingAndSucceeds() {
        consent(ME, "AGREE");
        consent(ME, "REVOKE");
        consent(ME, "REVOKE");
        assertEquals(List.of(), list());
        assertEquals("voice-legacy", voice(LEGACY));
    }

    @Test
    void agreeingAgainDoesNotBringTheOldVoiceBackAndTheSameRecordingIsRefused() {
        consent(ME, "AGREE");
        String old = enroll(ME, SHOP, "media-asset:21").getVoiceId();
        consent(ME, "REVOKE");
        consent(ME, "AGREE");
        verify(provider, times(1)).enroll(anyString());

        NpcVoiceEnrollmentService.Rejected same = assertThrows(NpcVoiceEnrollmentService.Rejected.class,
                () -> enroll(ME, SHOP, "media-asset:21"));
        assertEquals("这段录音的声音已停用，请重新录制", same.getMessage());
        assertThrows(NpcVoiceEnrollmentService.Rejected.class, () -> enrollments.enroll(ME, 2, 31L, SHOP, "media-asset:21",
                UUID.randomUUID().toString(), null, false, () -> "approved-private-input"),
                "a new request id for the same recording cannot reuse the unique key (npc_id, sample_sha256)");
        assertSilent(SHOP);
        assertNull(enrollments.status(ME, 2, 31L, SHOP, null).getVoiceId());
        verify(provider, times(1)).isReady(old);
        verify(provider, times(1)).enroll(anyString());

        String fresh = enroll(ME, SHOP, "media-asset:22").getVoiceId();
        assertNotEquals(old, fresh);
        assertEquals(fresh, voice(SHOP), "a new recording gives a new voice");
    }

    @Test
    void runningEnrollmentDoesNotAttachItsLateVoiceAndListsItOnceTheIdIsKnown() throws Exception {
        consent(ME, "AGREE");
        CountDownLatch sent = new CountDownLatch(1), release = new CountDownLatch(1);
        when(provider.enroll(anyString())).thenAnswer(call -> {
            sent.countDown();
            assertTrue(release.await(30, TimeUnit.SECONDS));
            return "voice-late";
        });
        ExecutorService executor = Executors.newSingleThreadExecutor();
        try {
            Future<NpcProfile> running = executor.submit(() -> enroll(ME, SHOP, "media-asset:31"));
            assertTrue(sent.await(30, TimeUnit.SECONDS));
            consent(ME, "REVOKE");
            assertEquals("AWAITING_ID", list().get(0).get("state"));
            assertEquals(1L, withdrawal.summary().get("awaitingId"));
            release.countDown();
            running.get(30, TimeUnit.SECONDS);
        } finally {
            release.countDown();
            executor.shutdownNow();
        }
        assertSilent(SHOP);
        List<Map<String, Object>> rows = list();
        assertEquals(1, rows.size());
        assertEquals("WAITING", rows.get(0).get("state"));
        assertEquals("voice-late", rows.get(0).get("voice_id"));
        assertEquals(1, listed("voice-late"));
        verify(provider, never()).isReady("voice-late");
        assertEquals("PENDING", db.queryForObject("SELECT state FROM npc_voice_enrollment_intent", String.class));
        // Polling the original request later still never attaches nor queries the stopped voice.
        enrollments.status(ME, 2, 31L, SHOP, db.queryForObject("SELECT request_id FROM npc_voice_enrollment_intent", String.class));
        assertSilent(SHOP);
        verify(provider, never()).isReady("voice-late");
    }

    @Test
    void enrollmentWithUnknownResultStaysAwaitingItsId() {
        consent(ME, "AGREE");
        when(provider.enroll(anyString())).thenThrow(new RuntimeException("timeout"));
        NpcProfile unknown = enroll(ME, SHOP, "media-asset:41");
        assertEquals("UNKNOWN", unknown.getVoiceIntentState());

        consent(ME, "REVOKE");

        List<Map<String, Object>> rows = list();
        assertEquals(1, rows.size());
        assertEquals("AWAITING_ID", rows.get(0).get("state"));
        assertNull(rows.get(0).get("voice_hash"));
        assertEquals(0, ((Number) voiceRow(SHOP).get("voice_status")).intValue(), "the character no longer shows a pending voice");
        assertEquals(1L, withdrawal.summary().get("awaitingId"));
    }

    @Test
    void anEnrollmentClaimedAfterTheWithdrawalIsRolledBack() {
        consent(ME, "AGREE");
        consent(ME, "REVOKE");
        // The caller's agreement check ran before the withdrawal; the claim itself re-reads the newest event.
        NpcVoiceEnrollmentService.Rejected refused = assertThrows(NpcVoiceEnrollmentService.Rejected.class,
                () -> enroll(ME, SHOP, "media-asset:51"));
        assertEquals("请先单独同意声音克隆处理", refused.getMessage());
        assertEquals(0, db.queryForObject("SELECT COUNT(*) FROM npc_voice_enrollment_intent", Integer.class));
        verify(provider, never()).enroll(anyString());
    }

    @Test
    void ifTheRemovalFailsTheWithdrawalIsNotSavedEither() {
        consent(ME, "AGREE");
        String shopVoice = enroll(ME, SHOP, "media-asset:61").getVoiceId();
        db.execute("RENAME TABLE npc_voice_deletion TO npc_voice_deletion_away");
        try {
            assertThrows(RuntimeException.class, () -> consent(ME, "REVOKE", "consent-failing"));
        } finally {
            db.execute("RENAME TABLE npc_voice_deletion_away TO npc_voice_deletion");
        }
        assertEquals(0, db.queryForObject("SELECT COUNT(*) FROM consent_record WHERE request_id='consent-failing'", Integer.class));
        assertEquals(shopVoice, voice(SHOP), "the voice stays when the withdrawal was not saved");
        assertEquals(2, ((Number) voiceRow(SHOP).get("voice_status")).intValue());

        consent(ME, "REVOKE", "consent-failing");
        assertSilent(SHOP);
        assertEquals(1, listed(shopVoice));
    }

    @Test
    void clearListsTheVoiceOnlyWhenNoOtherCharacterUsesIt() {
        consent(ME, "AGREE");
        String stopVoice = enroll(ME, STOP, "media-asset:71").getVoiceId();
        String shopVoice = enroll(ME, SHOP, "media-asset:72").getVoiceId();
        copyOf(COPY, STOP, 42);
        // Shop clear (the real /npc/voice/reset service path), nobody else uses the shop voice: listed CLEARED.
        NpcProfile shop = new NpcProfile();
        shop.setId(SHOP);
        shop.setVoiceId(shopVoice);
        shop.setVoiceVersion(db.queryForObject("SELECT voice_version FROM npc_profile WHERE id=?", Long.class, SHOP));
        assertEquals(Integer.valueOf(1), tx.execute(s -> withdrawal.clearMerchantVoice(shop, 31L)));
        assertNull(voice(SHOP));
        assertEquals("CLEARED", db.queryForObject("SELECT reason FROM npc_voice_deletion WHERE voice_hash=SHA2(?,256)", String.class, shopVoice));
        // Stop clear while a copied route still uses the voice: not listed, the copy keeps speaking.
        tx.executeWithoutResult(s -> {
            db.update("UPDATE npc_profile SET voice_id=NULL, voice_status=0, voice_version=voice_version+1 WHERE id=?", STOP);
            withdrawal.afterCleared(stopVoice);
        });
        assertEquals(0, listed(stopVoice));
        assertEquals(stopVoice, voice(COPY));
        // The copy clears too: now nobody uses it and it is listed.
        tx.executeWithoutResult(s -> {
            db.update("UPDATE npc_profile SET voice_id=NULL, voice_status=0, voice_version=voice_version+1 WHERE id=?", COPY);
            withdrawal.afterCleared(stopVoice);
        });
        assertEquals(1, listed(stopVoice));
        assertEquals(2, list().size());
    }

    @Test
    void replacingAVoiceListsTheOldOneOnlyWhenUnused() {
        consent(ME, "AGREE");
        String first = enroll(ME, SHOP, "media-asset:81").getVoiceId();
        String second = enroll(ME, SHOP, "media-asset:82").getVoiceId();
        assertEquals(second, voice(SHOP));
        assertEquals(1, listed(first), "replaced and unused: listed");
        assertEquals("CLEARED", list().get(0).get("reason"));

        String stopFirst = enroll(ME, STOP, "media-asset:83").getVoiceId();
        copyOf(COPY, STOP, 42);
        String stopSecond = enroll(ME, STOP, "media-asset:84").getVoiceId();
        assertEquals(stopSecond, voice(STOP));
        assertEquals(0, listed(stopFirst), "a copied route still uses the old voice");
        assertEquals(stopFirst, voice(COPY));
    }

    @Test
    void accountDeletionRemovesThePersonsVoicesEverywhere() {
        consent(ME, "AGREE");
        consent(OTHER, "AGREE");
        String stopVoice = enroll(ME, STOP, "media-asset:91").getVoiceId();
        copyOf(COPY, STOP, 42);
        String other = enroll(OTHER, OTHER_SHOP, "media-asset:92").getVoiceId();

        Integer changed = tx.execute(s -> withdrawal.eraseForDeregistration(ME));

        assertEquals(Integer.valueOf(2), changed);
        assertSilent(STOP);
        assertSilent(COPY);
        assertEquals(other, voice(OTHER_SHOP));
        assertEquals("ACCOUNT_DELETED", list().get(0).get("reason"));
        assertEquals(1, listed(stopVoice));
    }

    @Test
    void supportRemovesOneVoiceEverywhereWithoutTheMerchant() {
        consent(OTHER, "AGREE");
        String recorded = enroll(OTHER, STOP, "media-asset:101").getVoiceId();
        copyOf(COPY, STOP, 42);

        assertTrue(Boolean.TRUE.equals(tx.execute(s -> withdrawal.supportRemove(COPY))));

        assertSilent(STOP);
        assertSilent(COPY);
        assertEquals("SUPPORT_REQUEST", list().get(0).get("reason"));
        assertEquals(1, listed(recorded));
        assertFalse(Boolean.TRUE.equals(tx.execute(s -> withdrawal.supportRemove(COPY))), "no voice left: nothing to do");
        assertTrue(Boolean.TRUE.equals(tx.execute(s -> withdrawal.supportRemove(LEGACY))), "also for a voice of unknown recorder");
        assertNull(voice(LEGACY));
        assertNull(list().get(1).get("intent_id"));
    }

    @Test
    void theListHasOneRowPerVoice() {
        consent(ME, "AGREE");
        String v = enroll(ME, SHOP, "media-asset:111").getVoiceId();
        tx.executeWithoutResult(s -> withdrawal.supportRemove(SHOP));
        consent(ME, "REVOKE");
        tx.executeWithoutResult(s -> withdrawal.eraseForDeregistration(ME));
        assertEquals(1, list().size());
        assertEquals("SUPPORT_REQUEST", list().get(0).get("reason"), "the first reason stays");
        assertThrows(org.springframework.dao.DataAccessException.class, () -> db.update(
                "INSERT INTO npc_voice_deletion(voice_hash,voice_id,reason,state,requested_at,attempts,next_attempt_at,updated_at) "
                + "VALUES(SHA2(?,256),?,'CLEARED','WAITING',NOW(6),0,NOW(6),NOW(6))", v, v));
        assertThrows(org.springframework.dao.DataAccessException.class, () -> db.update(
                "INSERT INTO npc_voice_deletion(voice_hash,voice_id,reason,state,requested_at,attempts,updated_at) "
                + "VALUES(SHA2('x',256),NULL,'CLEARED','WAITING',NOW(6),0,NOW(6))"), "CHECK: a waiting row carries its voice id");
    }

    // ===================== deletion at the provider =====================

    private NpcVoiceDeletionJob job(VoiceDeletionClient deleter, boolean enabled) {
        AccountMediaErasureService media = mock(AccountMediaErasureService.class);
        when(media.queueVoiceSample(anyLong(), anyLong(), anyString())).thenReturn(true);
        NpcVoiceDeletionJob job = new NpcVoiceDeletionJob(sql.getMapper(NpcVoiceDeletionMapper.class),
                sql.getMapper(NpcProfileMapper.class), deleter, enrollments, media, manager);
        ReflectionTestUtils.setField(job, "enabled", enabled);
        return job;
    }

    private void waiting(String... voices) {
        tx.executeWithoutResult(s -> {
            for (String v : voices) {
                Map<String, Long> one = new java.util.LinkedHashMap<>();
                one.put(v, null);
                retirement.retire(one, NpcVoiceRetirement.SUPPORT_REQUEST);
            }
        });
    }

    @Test
    void withTheSwitchOffNothingIsEverSent() {
        waiting("voice-x", "voice-y");
        VoiceDeletionClient forbidden = voiceId -> fail("the provider must not be called with the switch off");
        NpcVoiceDeletionJob off = job(forbidden, false);
        assertEquals(0, off.runOnce());
        off.scheduled();
        assertEquals(List.of("WAITING", "WAITING"), db.queryForList("SELECT state FROM npc_voice_deletion ORDER BY id", String.class));
    }

    @Test
    void confirmedAndNotFoundAreDeletedRefusalAndTimeoutStayWithAGrowingPause() {
        waiting("voice-ok", "voice-gone", "voice-no", "voice-slow");
        copyOf(COPY, LEGACY, 42);
        db.update("UPDATE npc_profile SET voice_id='voice-ok', voice_status=2 WHERE id=?", COPY); // a leftover (racing copy)
        List<String> sent = Collections.synchronizedList(new ArrayList<>());
        VoiceDeletionClient stand = voiceId -> {
            sent.add(voiceId);
            switch (voiceId) {
                case "voice-ok": return VoiceDeletionClient.Result.DELETED;
                case "voice-gone": return VoiceDeletionClient.Result.NOT_FOUND;
                case "voice-no": return VoiceDeletionClient.Result.REFUSED;
                default: throw new RuntimeException("timeout");
            }
        };
        assertEquals(2, job(stand, true).runOnce());
        assertEquals(4, sent.size());
        List<Map<String, Object>> rows = db.queryForList(
                "SELECT voice_hash, voice_id, state, attempts, reason_code, deleted_at, next_attempt_at FROM npc_voice_deletion ORDER BY id");
        assertEquals("DELETED", rows.get(0).get("state"));
        assertNull(rows.get(0).get("voice_id"), "only the fingerprint stays as proof");
        assertNotNull(rows.get(0).get("voice_hash"));
        assertEquals("VOICE_DELETED", rows.get(0).get("reason_code"));
        assertEquals("DELETED", rows.get(1).get("state"));
        assertEquals("VOICE_NOT_FOUND", rows.get(1).get("reason_code"));
        assertEquals("WAITING", rows.get(2).get("state"));
        assertEquals("VOICE_DELETE_REFUSED", rows.get(2).get("reason_code"));
        assertEquals("voice-no", rows.get(2).get("voice_id"));
        assertEquals("VOICE_DELETE_UNKNOWN", rows.get(3).get("reason_code"));
        assertEquals(1, ((Number) rows.get(3).get("attempts")).intValue());
        assertNull(voice(COPY), "npc_profile leftovers of a confirmed voice are cleared");
        assertTrue(retirement.isRetired("voice-ok"), "a deleted voice still counts as stopped");

        // Not due yet: the next round sends nothing.
        sent.clear();
        assertEquals(0, job(stand, true).runOnce());
        assertEquals(List.of(), sent);
        // Due again: the pause grows with every attempt.
        db.update("UPDATE npc_voice_deletion SET next_attempt_at=NOW(6) WHERE state='WAITING'");
        job(stand, true).runOnce();
        java.sql.Timestamp last = db.queryForObject("SELECT last_attempt_at FROM npc_voice_deletion WHERE voice_id='voice-no'", java.sql.Timestamp.class);
        java.sql.Timestamp next = db.queryForObject("SELECT next_attempt_at FROM npc_voice_deletion WHERE voice_id='voice-no'", java.sql.Timestamp.class);
        assertEquals(2, db.queryForObject("SELECT attempts FROM npc_voice_deletion WHERE voice_id='voice-no'", Integer.class));
        assertTrue(next.getTime() - last.getTime() >= 9 * 60_000L, "second pause is longer than the first");
    }

    @Test
    void twoServersAtTheSameTimeDeleteEachVoiceOnce() throws Exception {
        String[] voices = new String[12];
        for (int i = 0; i < voices.length; i++) voices[i] = "voice-batch-" + i;
        waiting(voices);
        CountDownLatch both = new CountDownLatch(2);
        List<String> sent = Collections.synchronizedList(new ArrayList<>());
        VoiceDeletionClient stand = voiceId -> {
            sent.add(voiceId);
            both.countDown();
            try { both.await(10, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            return sent.stream().filter(voiceId::equals).count() > 1 ? VoiceDeletionClient.Result.NOT_FOUND : VoiceDeletionClient.Result.DELETED;
        };
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            for (int round = 0; round < 4; round++) {
                Future<Integer> a = pool.submit(() -> job(stand, true).runOnce());
                Future<Integer> b = pool.submit(() -> job(stand, true).runOnce());
                a.get(60, TimeUnit.SECONDS);
                b.get(60, TimeUnit.SECONDS);
            }
        } finally {
            pool.shutdownNow();
        }
        assertEquals(voices.length, sent.size(), "every voice was sent exactly once");
        assertEquals(voices.length, new java.util.HashSet<>(sent).size());
        assertEquals(voices.length, db.queryForObject("SELECT COUNT(*) FROM npc_voice_deletion WHERE state='DELETED' AND voice_id IS NULL", Integer.class));
    }
}
