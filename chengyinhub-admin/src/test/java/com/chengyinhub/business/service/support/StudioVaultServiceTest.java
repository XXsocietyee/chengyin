package com.chengyinhub.business.service.support;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.service.support.StudioVaultService.Change;
import com.chengyinhub.common.exception.ServiceException;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.script.RedisScript;

class StudioVaultServiceTest {
    private static final long MEMBER = 701, OTHER = 702;
    private static final Duration TTL = Duration.ofHours(24);
    private final UUID project = UUID.randomUUID();
    private final StringRedisTemplate redis = mock(StringRedisTemplate.class);
    @SuppressWarnings("unchecked")
    private final ValueOperations<String, String> values = mock(ValueOperations.class);
    private final AtomicLong now = new AtomicLong(10000);
    private final StudioAdaptationOrigin origins = org.mockito.Mockito.mock(StudioAdaptationOrigin.class);
    private final StudioVaultService vaults = new StudioVaultService(new StudioPreviewService(), redis, now::get, origins);
    private final Map<String, String> stored = new HashMap<>();
    private boolean loseComparisonReply;
    private UUID vault;

    @BeforeEach void init() {
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenAnswer(call -> stored.get(call.getArgument(0, String.class)));
        when(values.setIfAbsent(anyString(), anyString(), eq(TTL))).thenAnswer(call ->
                stored.putIfAbsent(call.getArgument(0, String.class), call.getArgument(1, String.class)) == null);
        when(redis.execute(anyScript(), anyList(), anyString(), anyString())).thenAnswer(call -> {
            List<String> keys = call.getArgument(1);
            assertEquals(1, keys.size());
            boolean written = stored.replace(keys.getFirst(), call.getArgument(2, String.class), call.getArgument(3, String.class));
            return written && !loseComparisonReply ? 1L : 0L;
        });
        vault = vaults.open(MEMBER).vaultId();
    }

    @SuppressWarnings("unchecked")
    private static RedisScript<Long> anyScript() { return any(RedisScript.class); }

    static byte[] document(String title) {
        return ("""
                {"format":"chein.studio/1","story":{"title":"%s","style":"paper","scenes":[
                {"id":"ed2237e0-1111-4210-bbaa-4356572700b9","game":"shake","prompt":"检查船铃",
                "items":"","payoff":"信已送到","route":"both","hint":"","clueA":"","clueB":""}]}}
                """).formatted(title).getBytes(UTF_8);
    }

    private Change change(int revision) { return new Change(vault, project, revision, UUID.randomUUID()); }
    private void cool() { now.addAndGet(3000); }
    private static void denied(int code, Executable block) {
        assertEquals(code, assertThrows(ServiceException.class, block).getCode());
    }

    @Test void adoptionIsServerBoundForSaveReadAndReplay() {
        var credit = new StudioAdaptationService.Credit(UUID.randomUUID(), 4, 2);
        var marker = new Change(vault, project, 0, UUID.randomUUID(), project);
        byte[] body = document("新作品");
        denied(409, () -> vaults.save(MEMBER, marker, body));
        when(origins.requireProject(MEMBER, project)).thenReturn(credit);
        denied(409, () -> vaults.save(MEMBER, change(0), body));
        var result = vaults.save(MEMBER, marker, body);
        assertEquals(result, vaults.save(MEMBER, marker, body));
        denied(409, () -> vaults.save(MEMBER, new Change(vault, project, 0, marker.requestId()), body));
        assertEquals(new StudioAdaptationService.Origin(project, credit),
                vaults.read(MEMBER, vault, project, 1).adaptation());
        var other = vaults.open(OTHER);
        when(origins.requireProject(OTHER,project)).thenThrow(new ServiceException("不可用",404));
        denied(404, () -> vaults.save(OTHER, new Change(other.vaultId(), project, 0, UUID.randomUUID(), project), body));
        assertTrue(vaults.open(OTHER).projects().isEmpty());
    }

    @Test void versionHistorySurvivesRollbackAndSavingFromAnOlderVersionAppends() {
        long deadline = vaults.open(MEMBER).expiresAt();
        vaults.save(MEMBER, change(0), document("旧稿"));
        cool();
        vaults.save(MEMBER, change(1), document("新稿"));
        cool();
        Change rollback = change(2);
        denied(404, () -> vaults.restore(MEMBER, rollback, 3));
        var head = vaults.restore(MEMBER, rollback, 1);
        assertEquals(1, head.currentVersion());
        assertEquals(2, head.latestVersion());
        assertEquals(3, head.revision());
        assertEquals("旧稿", head.title());
        assertEquals(head, vaults.restore(MEMBER, rollback, 1));
        denied(409, () -> vaults.restore(MEMBER, rollback, 2));
        cool();
        var appended = vaults.save(MEMBER, change(3), document("第三版"));
        assertEquals(3, appended.currentVersion());
        assertEquals(4, appended.revision());
        var device = new StudioVaultService(new StudioPreviewService(), redis, now::get, origins);
        assertEquals(List.of(appended), device.open(MEMBER).projects());
        assertEquals(deadline, device.open(MEMBER).expiresAt());
        for (int version = 1; version <= 3; version++) {
            String title = List.of("旧稿", "新稿", "第三版").get(version - 1);
            assertArrayEquals(document(title), device.read(MEMBER, vault, project, version).document().getBytes(UTF_8));
        }
        verify(values, times(1)).setIfAbsent(anyString(), anyString(), eq(TTL));
    }

    @Test void ownerIsNeverTakenFromDraftOrAnotherMembersVaultId() {
        Change save = change(0);
        vaults.save(MEMBER, save, document("甲的故事"));
        var other = vaults.open(OTHER);
        assertNotEquals(other.vaultId(), vault);
        assertTrue(other.projects().isEmpty());
        denied(401, () -> vaults.open(null));
        denied(401, () -> vaults.read(0L, vault, project, 1));
        denied(404, () -> vaults.read(OTHER, vault, project, 1));
        denied(404, () -> vaults.read(OTHER, other.vaultId(), project, 1));
        denied(404, () -> vaults.delete(OTHER, change(1)));
        denied(404, () -> vaults.restore(OTHER, change(1), 1));
        denied(404, () -> vaults.save(OTHER, save, document("乙的故事")));
        var sameIds = new Change(other.vaultId(), project, 0, save.requestId());
        vaults.save(OTHER, sameIds, document("乙的故事"));
        assertEquals("甲的故事", vaults.open(MEMBER).projects().getFirst().title());
        assertEquals("乙的故事", vaults.open(OTHER).projects().getFirst().title());
    }

    @Test void retriesPreserveReceiptsAcrossCasLossAndRejectInputChanges() {
        Change first = change(0);
        loseComparisonReply = true;
        var saved = vaults.save(MEMBER, first, document("初稿"));
        loseComparisonReply = false;
        assertEquals(saved, vaults.save(MEMBER, first, document("初稿")));
        denied(409, () -> vaults.save(MEMBER, first, document("改写")));
        denied(409, () -> vaults.save(MEMBER, change(0), document("初稿")));
        denied(409, () -> vaults.delete(MEMBER, new Change(vault, project, 1, first.requestId())));
        denied(429, () -> vaults.save(MEMBER, change(1), document("新稿")));
        cool();
        var latest = vaults.save(MEMBER, change(1), document("新稿"));
        denied(409, () -> vaults.delete(MEMBER, change(1)));
        assertEquals(saved, vaults.save(MEMBER, first, document("初稿")));
        assertEquals(List.of(latest), vaults.open(MEMBER).projects());
    }

    @Test void deletionRemovesAllPrivateDataAndBlocksDelayedWritesEvenAfterNextOpen() {
        Change create = change(0);
        vaults.save(MEMBER, create, document("secret-title-one"));
        cool();
        vaults.save(MEMBER, change(1), document("secret-title-two"));
        Change remove = change(2);
        var deleted = vaults.delete(MEMBER, remove);
        assertTrue(deleted.deleted());
        assertEquals("", deleted.title());
        assertEquals(deleted, vaults.delete(MEMBER, remove));
        assertTrue(vaults.open(MEMBER).projects().isEmpty());
        assertFalse(stored.values().toString().contains("secret-title"));
        assertFalse(stored.values().toString().contains("检查船铃"));
        denied(404, () -> vaults.read(MEMBER, vault, project, 1));
        denied(404, () -> vaults.read(MEMBER, vault, project, 2));
        denied(409, () -> vaults.save(MEMBER, create, document("secret-title-one")));
        denied(409, () -> vaults.save(MEMBER, change(0), document("复活")));
        now.addAndGet(TTL.toMillis());
        denied(404, () -> vaults.delete(MEMBER, remove));
        stored.clear();
        denied(404, () -> vaults.save(MEMBER, create, document("secret-title-one")));
        assertTrue(stored.isEmpty());
        var fresh = vaults.open(MEMBER);
        assertNotEquals(vault, fresh.vaultId());
        denied(404, () -> vaults.save(MEMBER, create, document("secret-title-one")));
        assertTrue(vaults.open(MEMBER).projects().isEmpty());
    }

    @Test void quotaIsSharedByAllProjectsAndDeletionReleasesDocumentCapacity() {
        for (int i = 0; i < 6; i++) {
            vaults.save(MEMBER, change(i), document("版本" + i));
            cool();
        }
        denied(413, () -> vaults.save(MEMBER, change(6), document("第七版")));
        for (int i = 0; i < 2; i++) {
            vaults.save(MEMBER, new Change(vault, UUID.randomUUID(), 0, UUID.randomUUID()), document("项目" + i));
            cool();
        }
        var fourth = new Change(vault, UUID.randomUUID(), 0, UUID.randomUUID());
        denied(413, () -> vaults.save(MEMBER, fourth, document("新项目")));
        vaults.delete(MEMBER, change(6));
        assertEquals(1, vaults.save(MEMBER, fourth, document("新项目")).revision());
        assertEquals(3, vaults.open(MEMBER).projects().size());
    }

    @Test void invalidOversizedOrOverBudgetDocumentsNeverAdvanceTheHead() {
        denied(400, () -> vaults.save(MEMBER, change(0), document("javascript:alert(1)")));
        denied(413, () -> vaults.save(MEMBER, change(0), new byte[StudioPreviewService.MAX_BYTES + 1]));
        assertTrue(vaults.open(MEMBER).projects().isEmpty());
        String source = new String(document("大文件"), UTF_8);
        byte[] full = (source + " ".repeat(StudioPreviewService.MAX_BYTES - source.getBytes(UTF_8).length)).getBytes(UTF_8);
        vaults.save(MEMBER, change(0), full);
        cool();
        vaults.save(MEMBER, change(1), full);
        cool();
        denied(413, () -> vaults.save(MEMBER, change(2), document("多余")));
        assertEquals(2, vaults.open(MEMBER).projects().getFirst().revision());
    }

    @Test void operationLimitCannotPreventDeletingAnExistingProject() {
        vaults.save(MEMBER, change(0), document("初稿"));
        for (int revision = 1; revision < 48; revision++) {
            cool();
            vaults.restore(MEMBER, change(revision), 1);
        }
        cool();
        denied(429, () -> vaults.restore(MEMBER, change(48), 1));
        assertTrue(vaults.delete(MEMBER, change(48)).deleted());
    }
}
