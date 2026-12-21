package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioCmsProjectionMapper;
import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioPublicReviewMapper;
import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioReleaseMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.service.impl.TeamTrailServiceImpl;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.support.StudioChannelService.Answer;
import com.chengyinhub.business.service.support.StudioDirectoryService.Launch;
import com.chengyinhub.business.service.support.StudioDirectoryService.Listing;
import com.chengyinhub.business.service.support.StudioVaultService.Change;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.framework.config.RedisConfig;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.KeyPairGenerator;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.data.redis.serializer.RedisSerializer;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Explicit scratch Redis only. Tests the production Lua with two devices at the same head. */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_STUDIO_REDIS_IT", matches = "1")
class StudioVaultRedisIT {
    private LettuceConnectionFactory factory;
    private StringRedisTemplate raw;

    @BeforeEach void setup() {
        factory = connect();
        raw = new StringRedisTemplate(factory);
    }

    @AfterEach void teardown() {
        if (factory != null) factory.destroy();
    }

    private static LettuceConnectionFactory connect() {
        assertEquals("github-hosted", System.getenv("RUNNER_ENVIRONMENT"));
        assertEquals("127.0.0.1", System.getenv("CHENGYIN_AI_REDIS_IT_HOST"));
        assertEquals("15", System.getenv("CHENGYIN_AI_REDIS_IT_DATABASE"));
        int port = Integer.parseInt(System.getenv("CHENGYIN_AI_REDIS_IT_PORT"));
        assertTrue(port > 0 && port <= 65535);
        var config = new RedisStandaloneConfiguration("127.0.0.1", port);
        config.setDatabase(15);
        String password = System.getenv("CHENGYIN_AI_REDIS_IT_PASSWORD");
        if (password != null && !password.isEmpty()) config.setPassword(password);
        var factory = new LettuceConnectionFactory(config);
        factory.afterPropertiesSet();
        return factory;
    }

    @Test @Timeout(45)
    void releaseJournalSurvivesRollbackAndOlderCommitCannotEraseTheNextBoard() throws Exception {
        var json = new ObjectMapper();
        String board = "studio:trial:v1:it-" + UUID.randomUUID();
        String release = UUID.randomUUID().toString(), id = UUID.randomUUID().toString();
        String digest = CanonicalDigest.sha256Hex("frozen story");
        String request = UUID.randomUUID().toString();
        String pending = "studio:pending:v1:" + release;
        String marker = "studio:launch:v1:" + CanonicalDigest.sha256Hex(board + ":" + request);
        var room = json.createObjectNode().put("start", request).put("release", release).put("roomId", id)
                .put("digest", digest).put("openedAt", System.currentTimeMillis()).put("index", 0)
                .put("route", "both").put("leader", 11).put("team", 12);
        var scenes = room.putObject("story").putArray("scenes");
        for (String route : List.of("both", "first", "second")) {
            scenes.addObject().put("route", route).put("items", "private answer");
        }
        var runs = mock(StudioReleaseRunMapper.class);
        when(runs.lockedRelease(id, digest)).thenReturn(release);
        var journal = new StudioReleaseJournal(raw, runs);
        var facts = raw.<String, String>opsForHash();
        TransactionSynchronizationManager.initSynchronization();
        try {
            journal.write(board, null, room, true);
            assertEquals(room.toString(), raw.opsForValue().get(board));
            String initial = facts.get(pending, id);
            assertNotNull(initial);
            assertFalse(initial.contains("private answer") || initial.contains("leader") || initial.contains("team")
                    || initial.contains(request));
            assertTrue(raw.getExpire(pending, TimeUnit.SECONDS) > 600000);
            TransactionSynchronizationManager.getSynchronizations().forEach(
                    sync -> sync.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
            TransactionSynchronizationManager.clearSynchronization();
            TransactionSynchronizationManager.initSynchronization();
            assertEquals(initial, facts.get(pending, id));
            journal.recoverRoom(room);
            verify(runs).stage(id, 1, false);
            var stale = TransactionSynchronizationManager.getSynchronizations();
            TransactionSynchronizationManager.clearSynchronization();
            TransactionSynchronizationManager.initSynchronization();

            String before = room.toString();
            room.put("index", 3).put("route", "second");
            assertTrue(raw.expire(board, 60, TimeUnit.SECONDS));
            journal.write(board, before, room, false);
            assertTrue(raw.getExpire(board, TimeUnit.SECONDS) <= 60);
            String last = facts.get(pending, id);
            assertNotEquals(initial, last);
            stale.forEach(TransactionSynchronization::afterCommit);
            assertEquals(last, facts.get(pending, id));
            assertEquals(409, assertThrows(ServiceException.class,
                    () -> journal.write(board, before, room, false)).getCode());
            // Even if the live room is gone, the author-side bounded repair can recover the final route.
            assertTrue(raw.delete(board));
            assertEquals(409, assertThrows(ServiceException.class,
                    () -> journal.write(board, null, room, true)).getCode());
            assertTrue(journal.recoverVersion(release));
            verify(runs).passed(id, List.of(1, 3));
            verify(runs).completeAt(eq(release), eq(id), anyLong());
            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
            assertFalse(raw.hasKey(pending));
            assertFalse(raw.hasKey(board));
            assertTrue(raw.hasKey(marker));
        } finally {
            if (TransactionSynchronizationManager.isSynchronizationActive())
                TransactionSynchronizationManager.clearSynchronization();
            raw.delete(List.of(board, pending, marker));
        }
    }

    private StringRedisTemplate concurrentWriters(String key) {
        var barrier = new CyclicBarrier(2);
        return new StringRedisTemplate(factory) {
            @Override public <T> T execute(RedisScript<T> script, List<String> keys, Object... args) {
                assertEquals(List.of(key), keys);
                try {
                    barrier.await(10, TimeUnit.SECONDS);
                } catch (Exception e) {
                    throw new AssertionError("Both devices must reach Redis", e);
                }
                return super.execute(script, keys, args);
            }
        };
    }

    private void assertDeadlineAndExpire(String key) throws InterruptedException {
        long remaining = raw.getExpire(key, TimeUnit.MILLISECONDS);
        assertTrue(remaining > 0 && remaining <= 60000);
        assertEquals(Boolean.TRUE, raw.expire(key, 1, TimeUnit.MILLISECONDS));
        long until = System.nanoTime() + TimeUnit.SECONDS.toNanos(3);
        while (Boolean.TRUE.equals(raw.hasKey(key)) && System.nanoTime() < until) Thread.sleep(10);
        assertEquals(Boolean.FALSE, raw.hasKey(key));
    }

    @Test @Timeout(45)
    void realConcurrentCasPreservesTheDeadlineAndDeletionCannotBeReplayedAfterExpiry() throws Exception {
        long member = 1000000000000L + Math.floorMod(UUID.randomUUID().getMostSignificantBits(), 8000000000000L);
        String key = "studio:vault:v1:" + member;
        assertEquals(Boolean.FALSE, raw.hasKey(key), "Refusing a pre-existing key");
        var service = new StudioVaultService(new StudioPreviewService(), raw, mock(StudioAdaptationOrigin.class));
        UUID vault = service.open(member).vaultId();
        try {
            assertTrue(raw.getExpire(key, TimeUnit.SECONDS) > 86000);
            // Shorten only this fixture's key. A sliding refresh would reset this to 24 h.
            assertEquals(Boolean.TRUE, raw.expire(key, 60, TimeUnit.SECONDS));
            UUID project = UUID.randomUUID();
            Change left = new Change(vault, project, 0, UUID.randomUUID());
            Change right = new Change(vault, project, 0, UUID.randomUUID());
            var racing = concurrentWriters(key);
            var contender = new StudioVaultService(new StudioPreviewService(), racing, mock(StudioAdaptationOrigin.class));
            boolean firstWon;
            try (var pool = Executors.newFixedThreadPool(2)) {
                var a = pool.submit(() -> trySave(contender, member, left, "甲稿"));
                var b = pool.submit(() -> trySave(contender, member, right, "乙稿"));
                firstWon = a.get(15, TimeUnit.SECONDS);
                assertNotEquals(firstWon, b.get(15, TimeUnit.SECONDS).booleanValue());
            }
            Change winner = firstWon ? left : right;
            var bytes = StudioVaultServiceTest.document(firstWon ? "甲稿" : "乙稿");
            assertEquals(1, service.save(member, winner, bytes).revision());
            assertArrayEquals(bytes, service.read(member, vault, project, 1).document().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            Change delete = new Change(vault, project, 1, UUID.randomUUID());
            assertTrue(service.delete(member, delete).deleted());
            assertTrue(service.delete(member, delete).deleted());
            assertFalse(raw.opsForValue().get(key).contains("检查船铃"));
            assertDeadlineAndExpire(key);
            assertEquals(404, assertThrows(ServiceException.class, () -> service.save(member, winner, bytes)).getCode());
            assertEquals(Boolean.FALSE, raw.hasKey(key));
        } finally {
            String value = raw.opsForValue().get(key);
            if (value != null && value.contains(vault.toString())) raw.delete(key);
        }
    }

    // Only the SQL/IM adapters are substitutes. The channel issues a real signed public
    // projection and both seats answer through the service before any memory is available.
    @Test @Timeout(45)
    void privateMemoryUsesOneExpiringVersionAndCannotResurrectAfterClear() throws Exception {
        long teamId = 1000000000000L + Math.floorMod(UUID.randomUUID().getMostSignificantBits(), 8000000000000L);
        long a = teamId + 1, b = teamId + 2;
        UUID release = UUID.randomUUID(), start = UUID.randomUUID(), edition = UUID.randomUUID(), work = UUID.randomUUID();
        String board = "studio:trial:v1:" + teamId, key = StudioMemoryService.key(a);
        var owned = List.of(board, key, StudioMemoryService.key(b), "studio:pending:v1:" + release,
                "studio:launch:v1:" + CanonicalDigest.sha256Hex(board + ":" + start));
        for (String path : owned) assertEquals(false, raw.hasKey(path), "Refusing a pre-existing key");
        var teams = mock(PlayTeamMapper.class);
        var im = mock(IImService.class);
        var runs = mock(StudioReleaseRunMapper.class);
        var team = new PlayTeam();
        team.setId(teamId);
        team.setStatus(PlayTeam.STATUS_RECRUITING);
        team.setLeaderMemberId(a);
        var players = List.of(a, b).stream().map(id -> {
            var player = new PlayTeamMember();
            player.setMemberId(id);
            return player;
        }).toList();
        when(teams.selectPlayTeamById(teamId)).thenReturn(team);
        when(teams.selectPlayTeamByIdForUpdate(teamId)).thenReturn(team);
        when(teams.selectActiveMembers(teamId)).thenReturn(players);
        when(im.readTeamChannel(anyLong(), eq(teamId))).thenReturn(Map.of("exists", true));
        String document = """
                {"format":"chein.studio/1","story":{"title":"引航灯","style":"paper","scenes":[
                  {"id":"%s","game":"partners","items":"蓝三\\n红三\\n蓝一","route":"both","prompt":"核对航标",
                   "payoff":"航线重合","hint":"","clueA":"红线断了","clueB":"一号停用"}]}}
                """.formatted(UUID.randomUUID());
        String digest = CanonicalDigest.sha256Hex(document);
        when(runs.approvedId(release.toString(), digest)).thenReturn(81L);
        when(runs.lockedRelease(anyString(), eq(digest))).thenReturn(release.toString());
        var channel = new StudioChannelService(new StudioPreviewService(), teams, im, raw, runs, null);
        var keys = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        ReflectionTestUtils.setField(channel, "compiler", new StudioStationCompiler(keys.getPrivate()));
        var memories = new StudioMemoryService(teams, channel, runs, raw);
        var manage = new StudioMemoryService.Read(null, null, null);
        var publication = new StudioChannelService.PublicEdition(work.toString(), 1, edition.toString(), 71, 72, List.of(73L));
        var tx = new TransactionTemplate(new DataSourceTransactionManager(new UnpooledDataSource(
                "org.h2.Driver", "jdbc:h2:mem:memory_" + System.nanoTime(), "sa", "")));
        try {
            var opening = tx.execute(s -> channel.startPublic(a, teamId, start, document.getBytes(StandardCharsets.UTF_8),
                    release, publication));
            UUID room = UUID.fromString(opening.roomId());
            var waiting = tx.execute(s -> channel.answer(a, new Answer(teamId, room, 0, UUID.randomUUID(), "蓝三")));
            assertFalse(waiting.finished());
            assertNull(waiting.recap());
            var closed = tx.execute(s -> channel.answer(b, new Answer(teamId, room, 1, UUID.randomUUID(), "蓝三")));
            assertTrue(closed.finished());
            assertEquals(new StudioChannelService.Recap(1, List.of(1), List.of()), closed.recap());
            var sameRoom = tx.execute(s -> channel.state(a, teamId));
            assertEquals(closed.recap(), sameRoom.recap());
            for (var completed : List.of(closed, sameRoom)) {
                var ending = StudioStationCompilerTest.verifyStation(keys.getPublic(), completed);
                assertEquals(new ObjectMapper().valueToTree(closed.recap()), ending.path("recap"));
            }
            verify(runs).stage(closed.roomId(), 1, true);
            verify(runs).finish(closed.roomId());
            when(runs.publishedRelease(closed.roomId(), work.toString(), 1, edition.toString())).thenReturn(release.toString());
            when(runs.completedStages(release.toString(), closed.roomId()))
                    .thenReturn(List.of(new StudioReleaseRunMapper.MemoryStage("partners", "")));

            var scope = new StudioMemoryService.Read(teamId, room, closed.revision());
            var before = memories.read(a, scope);
            assertEquals(List.of("COOP"), before.available());
            assertTrue(before.facts().isEmpty());
            var other = memories.read(b, manage);
            var save = new StudioMemoryService.Save(teamId, room, closed.revision(), before.version(), true);
            assertEquals(409, assertThrows(ServiceException.class, () -> memories.remember(b, save)).getCode());
            String original = raw.opsForValue().get(board);
            var saved = memories.remember(a, save);
            assertEquals(before.available(), saved.facts());
            assertNotEquals(before.version(), saved.version());
            assertEquals(saved, memories.read(a, scope));
            assertEquals(other, memories.read(b, manage));
            assertTrue(original.equals(raw.opsForValue().get(board)));
            String stored = raw.opsForValue().get(key);
            for (String hidden : List.of(work.toString(), room.toString(), release.toString(), edition.toString(), "蓝三", "红线断了"))
                assertFalse(stored.contains(hidden));
            long remaining = raw.getExpire(key, TimeUnit.MILLISECONDS);
            assertTrue(remaining > 86000000 && remaining <= 86400000);
            assertEquals(409, assertThrows(ServiceException.class, () -> memories.remember(a, save)).getCode());
            var cleared = memories.clear(a, new StudioMemoryService.Clear(saved.version()));
            assertTrue(cleared.facts().isEmpty());
            assertNull(cleared.expiresAt());
            assertEquals(1, new ObjectMapper().readTree(raw.opsForValue().get(key)).size());
            var delayed = new StudioMemoryService.Save(teamId, room, closed.revision(), saved.version(), true);
            assertEquals(409, assertThrows(ServiceException.class, () -> memories.remember(a, delayed)).getCode());
            assertEquals(cleared, memories.read(a, manage));

            var fresh = new StudioMemoryService.Save(teamId, room, closed.revision(), cleared.version(), true);
            var racing = new StudioMemoryService(teams, channel, runs, concurrentWriters(key));
            try (var pool = Executors.newFixedThreadPool(2)) {
                var one = pool.submit(() -> tryRemember(racing, a, fresh));
                var two = pool.submit(() -> tryRemember(racing, a, fresh));
                assertNotEquals(one.get(15, TimeUnit.SECONDS), two.get(15, TimeUnit.SECONDS));
            }
            var winner = memories.read(a, manage);
            assertEquals(List.of("COOP"), winner.facts());
            assertTrue(raw.expire(key, 60, TimeUnit.SECONDS));
            assertEquals(winner, memories.read(a, manage));
            assertDeadlineAndExpire(key);
            assertEquals(409, assertThrows(ServiceException.class,
                    () -> memories.clear(a, new StudioMemoryService.Clear(winner.version()))).getCode());
            var empty = memories.read(a, manage);
            assertNotEquals(winner.version(), empty.version());
            assertTrue(empty.facts().isEmpty());
            when(teams.selectPlayTeamByIdForUpdate(teamId)).thenReturn(null);
            assertNotEquals(empty.version(), memories.clear(a, new StudioMemoryService.Clear(empty.version())).version());
        } finally {
            raw.delete(owned);
        }
    }

    private static boolean tryRemember(StudioMemoryService service, long member, StudioMemoryService.Save input) {
        try {
            assertEquals(List.of("COOP"), service.remember(member, input).facts());
            return true;
        } catch (ServiceException e) {
            assertEquals(409, e.getCode());
            return false;
        }
    }

    private static boolean trySave(StudioVaultService service, long member, Change change, String title) {
        try {
            return service.save(member, change, StudioVaultServiceTest.document(title)).revision() == 1;
        } catch (ServiceException e) {
            assertEquals(409, e.getCode());
            return false;
        }
    }

    private record PublicCopy(UUID id, String document, long topic, long activity, List<Long> nodes, long review) {
        String digest() { return CanonicalDigest.sha256Hex(document); }
        Listing change(int prior, int rollout) {
            return new Listing(id, digest(), prior, review, rollout, "CN", "试映安排", UUID.randomUUID());
        }
    }

    // Real Redis, signing, projection checks and Spring transaction callbacks. The simulated SQL rows below
    // are the boundary; StudioDirectoryMySqlIT and StudioLoginHttpIT exercise real mapper and CMS writes.
    @Test @Timeout(45)
    void signedPublicLaunchPinsTheRoomAcrossReplacementWithdrawalAndExpiry() throws Exception {
        long teamId = 1000000000000L + Math.floorMod(UUID.randomUUID().getMostSignificantBits(), 8000000000000L);
        long author = 711, captain = 712, grant = 71;
        UUID work = UUID.randomUUID(), firstRequest = UUID.randomUUID(), nextRequest = UUID.randomUUID();
        String key = "studio:trial:v1:" + teamId;
        String document = """
                {"format":"chein.studio/1","story":{"title":"引航灯","style":"paper","scenes":[
                  {"id":"%s","game":"kit","items":"typeIn","route":"both","prompt":"写下船名字",
                   "payoff":"航线已复原","hint":"","clueA":"","clueB":"白鹭号"},
                  {"id":"%s","game":"field","items":"dial","route":"both","prompt":"校准仪表",
                   "payoff":"指针回正","hint":"","clueA":"","clueB":""},
                  {"id":"%s","game":"field","items":"tape","route":"both","prompt":"核对影像",
                   "payoff":"船已抵达","hint":"","clueA":"","clueB":""}]}}
                """.formatted(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
        var first = new PublicCopy(UUID.randomUUID(), document, 991, 437, List.of(307L, 280L, 605L), 93);
        String receipt = "bc".repeat(32), token = "video:41:3:" + receipt;
        UUID stop = UUID.randomUUID();
        String clipStory = """
                {"format":"chein.studio/1","story":{"title":"引航灯","style":"paper","scenes":[
                  {"id":"%s","game":"field","items":"clip","route":"both","prompt":"听辨汽笛",
                   "payoff":"已经记录","hint":"","clueA":"%s","clueB":"一声长鸣，随后两声短鸣"},
                  {"id":"%s","game":"field","items":"site","route":"both","prompt":"观察旧图上的三道纹",
                   "payoff":"方向已定","hint":"","clueA":"待核验的航标候选","clueB":"岸边图例有三道纹\\n答案：第三座引航灯"},
                  {"id":"%s","game":"kit","items":"typeIn","route":"both","prompt":"写下船名字",
                   "payoff":"航线已复原","hint":"","clueA":"","clueB":"白鸥号"},
                  {"id":"%s","game":"field","items":"tape","route":"both","prompt":"核对影像",
                   "payoff":"船已抵达","hint":"","clueA":"","clueB":""}]}}
                """.formatted(UUID.randomUUID(), token, stop, UUID.randomUUID(), UUID.randomUUID());
        var next = new PublicCopy(UUID.randomUUID(), clipStory,
                731, 609, List.of(420L, 421L, 604L, 515L), 94);
        String branchStory = """
                {"format":"chein.studio/1","story":{"title":"引航灯","style":"paper","scenes":[
                  {"id":"%s","game":"fork","items":"守住近灯\\n点亮远灯","route":"both","prompt":"选择一盏引航灯",
                   "payoff":"灯位已确认","hint":"","clueA":"暗线甲","clueB":"暗线乙"},
                  {"id":"%s","game":"kit","items":"typeIn","route":"first","prompt":"辨认旧船名",
                   "payoff":"近灯留在岸边","hint":"","clueA":"","clueB":"青鹭号"},
                  {"id":"%s","game":"shake","items":"","route":"second","prompt":"发出远灯信号",
                   "payoff":"远灯照亮航道","hint":"","clueA":"","clueB":""}]}}
                """.formatted(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
        var branch = new PublicCopy(UUID.randomUUID(), branchStory, 861, 736, List.of(141L, 143L, 147L), 95);
        var copies = List.of(first, next, branch);
        UUID branchRequest = UUID.randomUUID();
        var owned = List.of(key, "studio:pending:v1:" + first.id(), "studio:pending:v1:" + next.id(),
                "studio:pending:v1:" + branch.id(),
                "studio:launch:v1:" + CanonicalDigest.sha256Hex(key + ":" + branchRequest),
                "studio:launch:v1:" + CanonicalDigest.sha256Hex(key + ":" + firstRequest),
                "studio:launch:v1:" + CanonicalDigest.sha256Hex(key + ":" + nextRequest));
        for (String path : owned) assertEquals(false, raw.hasKey(path), "Refusing a pre-existing key");
        var tx = new TransactionTemplate(new DataSourceTransactionManager(new UnpooledDataSource(
                "org.h2.Driver", "jdbc:h2:mem:launch_" + System.nanoTime(), "sa", "")));
        var teams = mock(PlayTeamMapper.class);
        var im = mock(IImService.class);
        var team = new PlayTeam();
        team.setId(teamId);
        team.setStatus(PlayTeam.STATUS_RECRUITING);
        team.setLeaderMemberId(captain);
        var player = new PlayTeamMember();
        player.setMemberId(captain);
        when(teams.selectPlayTeamById(teamId)).thenReturn(team);
        when(teams.selectPlayTeamByIdForUpdate(teamId)).thenReturn(team);
        when(teams.selectActiveMembers(teamId)).thenReturn(List.of(player));
        when(im.readTeamChannel(captain, teamId)).thenReturn(Map.of("exists", true));
        var runs = mock(StudioReleaseRunMapper.class);
        var releases = mock(StudioReleaseMapper.class);
        var accounts = mock(StudioPublisherMapper.class);
        var approvals = mock(StudioPublicReviewMapper.class);
        var cms = mock(StudioCmsProjectionMapper.class);
        var works = mock(StudioDirectoryMapper.class);
        var preview = new StudioPreviewService();
        var sites = mock(StudioSiteBindingService.class);
        var channel = new StudioChannelService(preview, teams, im, raw, runs, sites);
        var publisher = new StudioPublisherService(accounts);
        var reviews = new StudioPublicReviewService(approvals, publisher, accounts, mock(StudioAdaptationOrigin.class));
        var projection = new StudioCmsProjectionService(cms, null, null, preview, null);
        var files = mock(StudioClipSource.class);
        var originals = mock(StudioSubmissionMapper.class);
        var binding = new StudioClipBinding(files, originals);
        var directory = new StudioDirectoryService(works, releases, publisher, reviews, projection, preview, channel, binding);
        var pointer = new AtomicReference<StudioDirectoryMapper.Row>();
        var expired = new AtomicBoolean();
        var withdrawn = new AtomicBoolean();
        when(accounts.member(author, true)).thenReturn(author);
        when(accounts.active(eq(author), anyBoolean())).thenAnswer(i -> expired.get() ? null : Long.valueOf(grant));
        when(works.current(eq(work.toString()), anyBoolean())).thenAnswer(i -> pointer.get());
        when(works.catalog(null, "CN")).thenAnswer(i -> List.of(pointer.get()));
        when(works.advance(eq(author), eq(work.toString()), anyInt())).thenReturn(1);
        var checks = new java.util.HashMap<Integer, StudioDirectoryMapper.Rehearsal>();
        when(works.saveRehearsal(eq(author), eq(work.toString()), anyString(), any())).thenAnswer(call -> {
            StudioDirectoryMapper.Rehearsal check = call.getArgument(3);
            return checks.putIfAbsent(check.revision(), check) == null ? 1 : 0;
        });
        when(works.rehearsals(eq(author), eq(work.toString()), anyList())).thenAnswer(call -> {
            List<Integer> revisions = call.getArgument(2);
            return revisions.stream().filter(checks::containsKey).map(checks::get).toList();
        });
        when(works.append(eq(author), eq(work.toString()), anyString(), eq(grant), anyString(), any()))
                .thenAnswer(call -> {
                    StudioDirectoryMapper.Change change = call.getArgument(5);
                    PublicCopy copy = copies.stream().filter(v -> v.id().toString().equals(change.submissionId()))
                            .findFirst().orElseThrow();
                    pointer.set(new StudioDirectoryMapper.Row(1, work.toString(), author, change.revision(),
                            call.getArgument(2), change.submissionId(), change.digest(), copies.indexOf(copy) + 1,
                            grant, change.reviewId(), change.rollout(), "CN", change.reason(),
                            copy.topic(), copy.activity(), true, "引航灯", copy.nodes().size()));
                    return 1;
                });
        for (var copy : copies) {
            String id = copy.id().toString(), digest = copy.digest();
            int version = copies.indexOf(copy) + 1;
            when(releases.info(author, id)).thenReturn(new StudioReleaseMapper.Entry(
                    900L + version, id, "引航灯", version, digest, 1, true, 0, 0));
            when(works.owned(eq(author), eq(id), anyBoolean())).thenAnswer(i -> new StudioDirectoryMapper.Work(
                    1, work.toString(), author, pointer.get() == null ? 0 : pointer.get().revision()));
            when(approvals.source(eq(author), eq(id), anyBoolean())).thenReturn(
                    new StudioPublicReviewMapper.Source(id, digest, version, copy.document()));
            when(approvals.latest(eq(author), eq(id), anyBoolean())).thenAnswer(i ->
                    new StudioPublicReviewMapper.Row(copy.review(), author, id, digest, grant,
                            withdrawn.get() ? "WITHDRAWN" : "APPROVED", "", Instant.EPOCH, true));
            when(releases.listedForUpdate(id)).thenReturn(new StudioReleaseMapper.Approved(copy.document(), digest));
            when(cms.approvedForUpdate(author, id, digest)).thenReturn(copy.document());
            when(cms.boundTopicForUpdate(author, id)).thenReturn(copy.topic());
            when(cms.read(author, id, digest)).thenReturn(java.util.stream.IntStream.range(0, copy.nodes().size())
                    .mapToObj(n -> new StudioCmsProjectionMapper.Row(copy.topic(), copy.activity(), copy.nodes().size(),
                            n + 1, copy.nodes().get(n), StudioCmsMetadata.label(n + 1))).toList());
            when(runs.approvedId(id, digest)).thenReturn(900L + version);
            when(runs.lockedRelease(anyString(), eq(digest))).thenReturn(id);
        }
        var keys = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        var signer = new StudioStationCompiler(keys.getPrivate());
        var capabilities = List.of("kit.typeIn@1", "field.dial@1", "field.tape@1");
        var launch = new Launch(work, 1, teamId, firstRequest, capabilities);
        var replacement = new Launch(work, 2, teamId, nextRequest,
                List.of("kit.typeIn@1", "field.clip@1", "field.site@1", "field.tape@1"));
        try {
            assertEquals(503, assertThrows(ServiceException.class, () -> directory.launch(captain, launch)).getCode());
            ReflectionTestUtils.setField(channel, "compiler", signer);
            var firstListing = first.change(0, 100);
            // A different version's bytes cannot be rehearsed under the reviewed digest.
            when(releases.listedForUpdate(first.id().toString())).thenReturn(
                    new StudioReleaseMapper.Approved(next.document(), first.digest()),
                    new StudioReleaseMapper.Approved(first.document(), first.digest()));
            assertEquals(409, assertThrows(ServiceException.class,
                    () -> tx.execute(s -> directory.change(author, firstListing))).getCode());
            assertNull(pointer.get());
            assertTrue(checks.isEmpty());
            var published = tx.execute(s -> directory.change(author, firstListing));
            assertTrue(published.visible());
            assertEquals(new StudioDirectoryMapper.Rehearsal(1, 3, 1, 3, 3, 0, 1), published.rehearsal());
            verify(works).saveRehearsal(author, work.toString(), firstListing.requestId().toString(), published.rehearsal());
            assertEquals(published, directory.status(author, first.id()));
            verifyNoInteractions(runs, teams, im);
            for (String path : owned) assertFalse(raw.hasKey(path));
            var card = directory.browse(captain, null, "CN").items().getFirst();
            assertEquals(first.topic(), card.topicId());
            assertEquals(first.activity(), card.activityId());
            assertEquals(409, assertThrows(ServiceException.class, () -> tx.execute(s -> directory.launch(captain,
                    new Launch(work, 1, teamId, firstRequest, List.of("field.dial@1", "field.tape@1"))))).getCode());
            assertFalse(raw.hasKey(key));
            var opened = tx.execute(s -> directory.launch(captain, launch));
            assertNotNull(opened);
            assertEquals(pointer.get().editionId(), opened.releaseId());
            assertNotEquals(first.id().toString(), opened.releaseId());
            assertEquals(new StudioChannelService.Reference(work.toString(), 1, first.topic(), first.activity(),
                    first.nodes().getFirst()), opened.publication());
            var theme = StudioStationCompilerTest.verifyStation(keys.getPublic(), opened);
            assertEquals("game.studiokittypein@1", theme.at("/chapters/0/stations/0/task").asText());
            assertEquals(opened.kit().challengeId().toString(), theme.at("/kit/challengeId").asText());
            assertEquals(5, theme.path("kit").size());
            var json = new ObjectMapper();
            for (String hidden : List.of(first.id().toString(), first.digest(), "白鹭号", "校准仪表", "核对影像")) {
                assertFalse(json.writeValueAsString(opened).contains(hidden));
                assertFalse(theme.toString().contains(hidden));
            }
            UUID room = UUID.fromString(opened.roomId());
            assertEquals(404, assertThrows(ServiceException.class,
                    () -> channel.resumeRelease(captain, teamId, firstRequest, first.id(), null)).getCode());
            ReflectionTestUtils.setField(channel, "compiler", null);
            assertEquals(404, assertThrows(ServiceException.class, () -> channel.state(captain, teamId)).getCode());
            ReflectionTestUtils.setField(channel, "compiler", signer);
            String liveRoom = raw.opsForValue().get(key);
            assertNotNull(liveRoom);
            var switched = tx.execute(s -> directory.change(author, next.change(1, 100)));
            assertTrue(switched.visible());
            assertEquals(new StudioDirectoryMapper.Rehearsal(2, 4, 1, 4, 4, 0, 1), switched.rehearsal());
            assertTrue(liveRoom.equals(raw.opsForValue().get(key)), "rehearsal modified a live room");
            var replay = tx.execute(s -> directory.launch(captain, launch));
            assertEquals(opened.roomId(), replay.roomId());
            assertArrayEquals(opened.stationPack().theme(), replay.stationPack().theme());
            assertEquals(409, assertThrows(ServiceException.class, () -> tx.execute(s -> directory.launch(captain,
                    new Launch(work, 2, teamId, firstRequest, capabilities)))).getCode());
            assertEquals(409, assertThrows(ServiceException.class,
                    () -> tx.execute(s -> directory.launch(captain, replacement))).getCode());
            String challenge = opened.kit().challengeId().toString();
            String reply = "kit1:" + json.writeValueAsString(Map.of("challengeId", challenge, "values", List.of("白鹭号")));
            assertEquals(422, assertThrows(ServiceException.class, () -> channel.answer(captain, new Answer(
                    teamId, room, 0, UUID.randomUUID(), reply.replace("白鹭号", "白鸥号")))).getCode());
            var dial = tx.execute(s -> channel.answer(captain, new Answer(teamId, room, 0, UUID.randomUUID(), reply)));
            assertEquals(first.nodes().get(1), dial.publication().nodeId());
            verifyMedia(StudioStationCompilerTest.verifyStation(keys.getPublic(), dial), "dial", "text/html",
                    "8d206ac4da196fc1f33df1b0421a2b19270cf10d158441c47f2864d83cb82c03", 1983, 0, "zh-Hans");
            var tape = tx.execute(s -> channel.answer(captain,
                    new Answer(teamId, room, 1, UUID.randomUUID(), "field:dial:002")));
            assertEquals(first.nodes().get(2), tape.publication().nodeId());
            verifyMedia(StudioStationCompilerTest.verifyStation(keys.getPublic(), tape), "tape", "video/mp4",
                    "a73cc13c355b8d8b52ed8da52d8264a8a306723df94bd9d9514a25cd4794ecd8", 15543, 5000, "zxx");
            var finish = tx.execute(s -> channel.answer(captain,
                    new Answer(teamId, room, 2, UUID.randomUUID(), "field:tape:1")));
            assertTrue(finish.finished());
            assertNull(finish.publication().nodeId());
            for (var active : List.of(opened, dial, tape)) assertNull(active.recap());
            assertEquals(new StudioChannelService.Recap(3, List.of(), List.of()), finish.recap());
            var ending = StudioStationCompilerTest.verifyStation(keys.getPublic(), finish);
            assertTrue(ending.path("fieldAssets").isEmpty());
            assertEquals(json.valueToTree(finish.recap()), ending.path("recap"));
            verify(runs).finish(room.toString());

            expired.set(true);
            assertTrue(directory.browse(captain, null, "CN").items().isEmpty());
            assertEquals(403, assertThrows(ServiceException.class,
                    () -> tx.execute(s -> directory.launch(captain, replacement))).getCode());
            expired.set(false);
            var newer = tx.execute(s -> directory.launch(captain, replacement));
            assertNotEquals(opened.roomId(), newer.roomId());
            assertNotEquals(opened.releaseId(), newer.releaseId());
            assertEquals(next.nodes().getFirst(), newer.publication().nodeId());
            var clipTheme = StudioStationCompilerTest.verifyStation(keys.getPublic(), newer);
            assertEquals("听辨汽笛\n一声长鸣，随后两声短鸣", newer.prompt());
            assertTrue(newer.clue().isEmpty() && newer.directorA().isEmpty() && newer.directorB().isEmpty());
            assertFalse(json.writeValueAsString(newer).contains(receipt));
            assertFalse(clipTheme.toString().contains(receipt));
            var clipRoom = UUID.fromString(newer.roomId());
            var clipRef = new StudioClipSource.Ref("VIDEO", 41, 3, receipt);
            verify(files).require(author, clipRef);
            when(runs.publishedRelease(newer.roomId(), work.toString(), 2, newer.releaseId()))
                    .thenReturn(next.id().toString());
            when(originals.layoutSource(author, next.id().toString()))
                    .thenReturn(new StudioSubmissionMapper.LayoutSource(clipStory, next.digest()));
            var sample = new StudioClipSource.Chunk("VIDEO", "mp4", 0, 1, "ae".repeat(32), "AQ==", "");
            when(files.read(author, clipRef, 0)).thenReturn(sample);
            for (var stale : List.of(room, UUID.randomUUID())) {
                assertThrows(ServiceException.class,
                        () -> directory.clip(captain, teamId, stale, newer.revision(), 1, 0));
            }
            assertThrows(ServiceException.class,
                    () -> directory.clip(author, teamId, clipRoom, newer.revision(), 1, 0));
            assertThrows(ServiceException.class,
                    () -> directory.clip(captain, teamId, clipRoom, newer.revision() + 1, 1, 0));
            assertThrows(ServiceException.class,
                    () -> directory.clip(captain, teamId, clipRoom, newer.revision(), 2, 0));
            verify(files, never()).read(anyLong(), any(), anyLong());
            assertEquals(sample, directory.clip(captain, teamId, clipRoom, newer.revision(), 1, 0));
            when(files.read(author, clipRef, 0)).thenAnswer(call -> {
                withdrawn.set(true);
                return sample;
            });
            assertThrows(ServiceException.class,
                    () -> directory.clip(captain, teamId, clipRoom, newer.revision(), 1, 0));
            verify(files, times(2)).read(author, clipRef, 0);
            withdrawn.set(false);

            // The site source is controlled; the room, on-demand readback and detached packs are real.
            var basic = new StudioSiteBindingService.PublicVisit("测试航标", "广场", 1, "看纹路", "读图",
                    null, null, null, 1_900_000_000_000L);
            var survey = new StudioSiteBindingService.PublicVisit("测试航标", "广场", 2, "看纹路", "读图",
                    "在安全区域停稳", "使用室内图例", 1_900_000_000_000L);
            when(sites.visitInstructions(next.id().toString(), stop.toString(), next.digest())).thenReturn(basic);
            var arriving = tx.execute(s -> channel.answer(captain, new Answer(teamId, clipRoom, 0,
                    UUID.randomUUID(), "field:clip")));
            assertEquals(basic, arriving.visit());
            assertEquals("测试航标\n岸边图例有三道纹", arriving.clue());
            when(sites.visitInstructions(next.id().toString(), stop.toString(), next.digest())).thenReturn(survey);
            var inspected = channel.state(captain, teamId);
            assertEquals(survey, inspected.visit());
            when(sites.visitInstructions(next.id().toString(), stop.toString(), next.digest())).thenReturn(null);
            var closed = channel.state(captain, teamId);
            assertNull(closed.visit());
            assertEquals("仅查档\n岸边图例有三道纹", closed.clue());
            var siteViews = List.of(arriving, inspected, closed);
            for (var view : siteViews) {
                assertEquals(newer.roomId(), view.roomId());
                assertEquals(1, view.revision());
                assertEquals(2, view.scene());
                assertEquals(next.nodes().get(1), view.publication().nodeId());
            }
            assertThrows(ServiceException.class, () -> directory.clip(captain, teamId, clipRoom, 0, 1, 0));
            assertEquals(404, assertThrows(ServiceException.class,
                    () -> tx.execute(s -> directory.launch(captain, launch))).getCode());
            withdrawn.set(true);
            assertTrue(directory.browse(captain, null, "CN").items().isEmpty());
            var newAttempt = new Launch(work, 2, teamId, UUID.randomUUID(), capabilities);
            assertEquals(403, assertThrows(ServiceException.class,
                    () -> tx.execute(s -> directory.launch(captain, newAttempt))).getCode());
            var off = tx.execute(s -> directory.change(author, next.change(2, 0)));
            assertFalse(off.visible());
            assertNull(off.rehearsal());
            assertFalse(checks.containsKey(3));
            assertEquals(newer.roomId(), tx.execute(s -> directory.launch(captain, replacement)).roomId());
            assertTrue(raw.expire(key, 60, TimeUnit.SECONDS));
            assertDeadlineAndExpire(key);
            assertEquals(404, assertThrows(ServiceException.class,
                    () -> tx.execute(s -> directory.launch(captain, replacement))).getCode());
            verify(runs, times(2)).opened(anyString(), anyString());
            assertFalse(raw.hasKey(key));

            // A fresh signed release after the original room expired. The second option skips scene 2.
            withdrawn.set(false);
            var listing = tx.execute(s -> directory.change(author, branch.change(3, 100)));
            assertTrue(listing.visible());
            assertEquals(4, listing.revision());
            assertEquals(new StudioDirectoryMapper.Rehearsal(4, 3, 2, 4, 4, 0, 1), listing.rehearsal());
            assertEquals(listing, directory.status(author, branch.id()));
            assertEquals(java.util.Set.of(1, 2, 4), checks.keySet());
            verify(works, times(3)).saveRehearsal(anyLong(), anyString(), anyString(), any());
            verify(runs, times(2)).opened(anyString(), anyString());
            assertFalse(raw.hasKey(key));
            var request = new Launch(work, listing.revision(), teamId, branchRequest,
                    List.of("fork@1", "kit.typeIn@1", "shake@1"));
            var fork = tx.execute(s -> directory.launch(captain, request));
            assertEquals(pointer.get().editionId(), fork.releaseId());
            assertEquals(branch.nodes().getFirst(), fork.publication().nodeId());
            assertEquals("fork", fork.game());
            assertEquals(List.of("守住近灯", "点亮远灯"), fork.options());
            assertNull(fork.lastRoute());
            UUID branchRoom = UUID.fromString(fork.roomId());
            var signal = tx.execute(s -> channel.answer(captain,
                    new Answer(teamId, branchRoom, 0, UUID.randomUUID(), fork.options().getLast())));
            assertEquals(3, signal.scene());
            assertEquals("shake", signal.game());
            assertEquals(branch.nodes().getLast(), signal.publication().nodeId());
            assertEquals("second", signal.lastRoute());
            var end = tx.execute(s -> channel.answer(captain,
                    new Answer(teamId, branchRoom, 1, UUID.randomUUID(), "continue")));
            assertTrue(end.finished());
            assertNull(end.publication().nodeId());
            assertEquals("second", end.lastRoute());
            assertEquals(new StudioChannelService.Recap(2, List.of(),
                    List.of(new StudioChannelService.Decision(1, "second", "点亮远灯"))), end.recap());
            assertEquals(end.recap(), tx.execute(s -> channel.state(captain, teamId)).recap());
            verify(runs).finish(branchRoom.toString());

            var views = List.of(opened, dial, tape, finish);
            var branchViews = List.of(fork, signal, end);
            var hidden = List.of(first.id().toString(), first.digest(), next.id().toString(), next.digest(),
                    branch.id().toString(), branch.digest(), firstRequest.toString(), nextRequest.toString(),
                    branchRequest.toString(), "待核验的航标候选", "第三座引航灯", "白鹭号", "白鸥号", "青鹭号", "暗线甲", "暗线乙", "辨认旧船名", "近灯留在岸边");
            // Check the wire view and layers hidden by base64 before exporting any vector.
            for (var group : List.of(views, branchViews, List.of(newer), siteViews)) {
                for (var view : group) {
                    if (!"site".equals(view.field())) assertTrue(view.clue().isEmpty());
                    assertTrue(view.directorA().isEmpty() && view.directorB().isEmpty());
                    var signedTheme = StudioStationCompilerTest.verifyStation(keys.getPublic(), view);
                    var envelope = json.readTree(view.stationPack().envelope());
                    var manifest = json.readTree(envelope.required("manifest").binaryValue());
                    for (var layer : List.of(json.writeValueAsString(view), signedTheme.toString(),
                            envelope.toString(), manifest.toString())) {
                        for (String secret : hidden) assertFalse(layer.contains(secret));
                    }
                }
            }
            byte[] encoded = keys.getPublic().getEncoded();
            assertEquals(44, encoded.length);
            var vector = json.writeValueAsBytes(Map.of(
                    "publicPin", java.util.Arrays.copyOfRange(encoded, 12, encoded.length),
                    "proof", signer.signingProof, "views", views, "branchViews", branchViews, "clipView", newer,
                    "siteViews", siteViews));
            String material = new String(vector, StandardCharsets.UTF_8);
            for (String secret : hidden) assertFalse(material.contains(secret));
            java.nio.file.Files.write(java.nio.file.Path.of("target", "studio-public-interop.json"), vector);
        } finally {
            raw.delete(owned);
        }
    }

    private static void verifyMedia(com.fasterxml.jackson.databind.JsonNode theme, String id, String mime,
                                    String hash, int size, int duration, String language) {
        assertFalse(theme.has("kit"));
        assertEquals(1, theme.path("fieldAssets").size());
        var entry = theme.at("/fieldAssets/0");
        assertEquals(id, entry.path("id").asText());
        assertEquals(mime, entry.path("mediaType").asText());
        assertEquals(hash, entry.path("sha256").asText());
        assertEquals(size, entry.path("size").asInt());
        assertEquals(duration, entry.path("durationMs").asInt(-1));
        assertEquals(language, entry.path("language").asText());
        assertEquals("chein-original-bundled-v1", entry.path("source").asText());
        assertFalse(entry.path("accessibility").asText().isBlank());
    }

    @Test @Timeout(45)
    void twoRealChannelWritesRequireASecondRoleAfterReconnectAndCannotReviveAnExpiredRoom() throws Exception {
        long teamId = 1000000000000L + Math.floorMod(UUID.randomUUID().getMostSignificantBits(), 8000000000000L);
        long captain = 701, partner = 702;
        String key = "studio:trial:v1:" + teamId;
        assertEquals(Boolean.FALSE, raw.hasKey(key), "Refusing a pre-existing key");
        var team = new PlayTeam();
        team.setId(teamId);
        team.setLeaderMemberId(captain);
        team.setStatus(PlayTeam.STATUS_STARTED);
        var teams = mock(PlayTeamMapper.class);
        var channels = mock(IImService.class);
        when(teams.selectPlayTeamById(teamId)).thenReturn(team);
        when(teams.selectPlayTeamByIdForUpdate(teamId)).thenReturn(team);
        when(teams.selectActiveMembers(teamId)).thenReturn(List.of(captain, partner).stream().map(id -> {
            PlayTeamMember member = new PlayTeamMember();
            member.setTeamId(teamId);
            member.setMemberId(id);
            member.setStatus(PlayTeamMember.STATUS_JOINED);
            return member;
        }).toList());
        when(channels.readTeamChannel(captain, teamId)).thenReturn(Map.of("exists", true));
        when(channels.readTeamChannel(partner, teamId)).thenReturn(Map.of("exists", true));
        byte[] document = """
                {"format":"chein.studio/1","story":{"title":"合作","style":"paper","scenes":[
                {"id":"ed2237e0-1111-4210-bbaa-4356572700b9","game":"partners","prompt":"选择接线",
                "items":"蓝三\\n红三\\n蓝一","payoff":"灯亮了","route":"both","hint":"",
                "clueA":"红线断了","clueB":"一号停用"}]}}
                """.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        UUID start = UUID.randomUUID(), nextStart = UUID.randomUUID();
        var markers = List.of(start, nextStart).stream()
                .map(id -> "studio:launch:v1:" + CanonicalDigest.sha256Hex(key + ":" + id)).toList();
        for (String marker : markers) assertFalse(raw.hasKey(marker), "Refusing a pre-existing marker");
        var service = new StudioChannelService(new StudioPreviewService(), teams, channels, raw, mock(StudioReleaseRunMapper.class), mock(StudioSiteBindingService.class));
        var initial = service.start(captain, teamId, start, document);
        try {
            UUID room = UUID.fromString(initial.roomId());
            assertTrue(raw.getExpire(key, TimeUnit.SECONDS) > 7100);
            assertEquals(Boolean.TRUE, raw.expire(key, 60, TimeUnit.SECONDS));
            assertEquals("红线断了", initial.clue());
            assertEquals("一号停用", service.state(partner, teamId).clue());
            var help = new StudioChannelService.Signal(teamId, room, 0, UUID.randomUUID(),
                    service.state(partner, teamId).mySlot(), "help");
            var sent = service.signal(captain, help);
            assertEquals(1, sent.signals().size());
            assertEquals(0, sent.revision());
            assertTrue(raw.getExpire(key, TimeUnit.SECONDS) <= 60);
            Answer a = new Answer(teamId, room, 0, UUID.randomUUID(), "蓝三");
            Answer b = new Answer(teamId, room, 0, UUID.randomUUID(), "蓝三");
            var competing = new StudioChannelService(new StudioPreviewService(), teams, channels, concurrentWriters(key), mock(StudioReleaseRunMapper.class), mock(StudioSiteBindingService.class));
            boolean captainWon;
            try (var pool = Executors.newFixedThreadPool(2)) {
                var left = pool.submit(() -> tryAnswer(competing, captain, a));
                var right = pool.submit(() -> tryAnswer(competing, partner, b));
                captainWon = left.get(15, TimeUnit.SECONDS);
                assertNotEquals(captainWon, right.get(15, TimeUnit.SECONDS).booleanValue());
            }
            long first = captainWon ? captain : partner, second = captainWon ? partner : captain;
            Answer firstInput = captainWon ? a : b;
            var anotherConnection = connect();
            try {
                var resumed = new StudioChannelService(new StudioPreviewService(), teams, channels,
                        new StringRedisTemplate(anotherConnection), mock(StudioReleaseRunMapper.class), mock(StudioSiteBindingService.class));
                var pending = resumed.state(first, teamId);
                assertEquals(initial.roomId(), pending.roomId());
                assertEquals(1, pending.revision());
                assertTrue(pending.waiting());
                assertFalse(pending.finished());
                assertEquals(captainWon ? "红线断了" : "一号停用", pending.clue());
                var other = resumed.state(second, teamId);
                assertFalse(other.waiting());
                assertEquals(captainWon ? "一号停用" : "红线断了", other.clue());
                assertEquals(1, resumed.answer(first, firstInput).revision());
                var fresh = new Answer(teamId, room, 1, UUID.randomUUID(), "蓝三");
                var completed = resumed.answer(second, fresh);
                assertTrue(completed.finished());
                assertEquals(2, completed.revision());
                assertEquals("灯亮了", completed.feedback());
                var leader = service.state(captain, teamId);
                var teammate = service.state(partner, teamId);
                assertNotEquals(leader.mySlot(), teammate.mySlot());
                assertEquals(leader.peers().getFirst().slot(), teammate.mySlot());
                assertEquals(teammate.peers().getFirst().slot(), leader.mySlot());
                assertTrue(leader.finished() && teammate.finished());
                assertEquals(completed.feedback(), leader.feedback());
                assertEquals(completed.feedback(), teammate.feedback());
                assertEquals(sent.signals(), leader.signals());
                assertEquals(sent.signals(), teammate.signals());
                assertEquals(leader, resumed.signal(captain, help));
                // Alternate connections after reconnect. Neither retries nor a conflicting payload can
                // replace the final board, issue another receipt or extend its lease.
                String sealed = raw.opsForValue().get(key);
                assertNotNull(sealed);
                long deadline = raw.getExpire(key, TimeUnit.MILLISECONDS);
                for (int replay = 0; replay < 100; replay++) {
                    var reader = (replay & 1) == 0 ? service : resumed;
                    assertEquals(completed, reader.answer(second, fresh));
                }
                var changed = new Answer(teamId, room, 1, fresh.requestId(), "红三");
                assertEquals(409, assertThrows(ServiceException.class, () -> service.answer(second, changed)).getCode());
                assertTrue(sealed.equals(raw.opsForValue().get(key)));
                long left = raw.getExpire(key, TimeUnit.MILLISECONDS);
                assertTrue(left > 0 && left <= deadline);
                assertEquals(leader, resumed.start(captain, teamId, start, document));
                assertTrue(raw.getExpire(key, TimeUnit.MILLISECONDS) <= left);
                // Replacing a finished room starts a new lease without extending the original.
                var replacement = service.start(captain, teamId, nextStart, document);
                assertNotEquals(initial.roomId(), replacement.roomId());
                assertEquals(0, replacement.revision());
                assertTrue(raw.getExpire(key, TimeUnit.SECONDS) > 7100);
                assertEquals(replacement, resumed.start(captain, teamId, nextStart, document));
                assertTrue(raw.expire(key, 60, TimeUnit.SECONDS));
                assertDeadlineAndExpire(key);
                for (UUID oldStart : List.of(start, nextStart)) {
                    assertEquals(409, assertThrows(ServiceException.class,
                            () -> resumed.start(captain, teamId, oldStart, document)).getCode());
                }
                for (String marker : markers) {
                    assertEquals("1", raw.opsForValue().get(marker));
                    long seconds = raw.getExpire(marker, TimeUnit.SECONDS);
                    assertTrue(seconds > 86300 && seconds <= 86400);
                }
                assertEquals(404, assertThrows(ServiceException.class, () -> resumed.state(first, teamId)).getCode());
                assertEquals(404, assertThrows(ServiceException.class, () -> service.answer(second, fresh)).getCode());
                assertEquals(404, assertThrows(ServiceException.class, () -> service.signal(captain, help)).getCode());
                assertEquals(Boolean.FALSE, raw.hasKey(key));
            } finally {
                anotherConnection.destroy();
            }
        } finally {
            String value = raw.opsForValue().get(key);
            if (value != null && (value.contains(initial.roomId()) || value.contains(nextStart.toString()))) raw.delete(key);
            raw.delete(markers);
        }
    }

    private static boolean tryAnswer(StudioChannelService service, long member, Answer input) {
        try {
            var pending = service.answer(member, input);
            assertEquals(1, pending.revision());
            assertTrue(pending.waiting());
            return true;
        } catch (ServiceException e) {
            assertEquals(409, e.getCode());
            return false;
        }
    }

    @Test @Timeout(45)
    void trailRevocationWinsAtTheRedisWriteBoundaryUsingExistingHashEncoding() throws Exception {
        long activityId = 1000000000000L + Math.floorMod(UUID.randomUUID().getMostSignificantBits(), 8000000000000L);
        String opt = "team_trail:opt:" + activityId, pts = "team_trail:pts:" + activityId;
        assertEquals(Boolean.FALSE, raw.hasKey(opt));
        assertEquals(Boolean.FALSE, raw.hasKey(pts));
        var production = new RedisConfig().redisTemplate(factory);
        RedisCache cache = new RedisCache();
        cache.redisTemplate = production;
        CountDownLatch ready = new CountDownLatch(1), resume = new CountDownLatch(1);
        RedisTemplate<Object, Object> paused = new RedisTemplate<>() {
            @Override public <T> T execute(RedisScript<T> script, RedisSerializer<?> argsSerializer,
                                           RedisSerializer<T> resultSerializer, List<Object> keys, Object... args) {
                assertEquals(List.of(opt, pts), keys);
                ready.countDown();
                try {
                    assertTrue(resume.await(15, TimeUnit.SECONDS));
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new AssertionError(e);
                }
                return production.execute(script, argsSerializer, resultSerializer, keys, args);
            }
        };
        paused.setConnectionFactory(factory);
        paused.setKeySerializer(production.getKeySerializer());
        paused.setValueSerializer(production.getValueSerializer());
        paused.setHashKeySerializer(production.getHashKeySerializer());
        paused.setHashValueSerializer(production.getHashValueSerializer());
        paused.afterPropertiesSet();
        RedisCache writer = new RedisCache();
        writer.redisTemplate = paused;
        var service = trailService(activityId, cache);
        var inFlight = trailService(activityId, writer);
        try {
            // Seed through the pre-existing RedisCache API, then read both raw and decoded values.
            cache.setCacheMapValue(opt, "701", "1");
            cache.setCacheMapValue(opt, "702", "1");
            cache.expire(opt, 60, TimeUnit.SECONDS);
            assertEquals("\"1\"", raw.opsForHash().get(opt, "701"));
            var points = List.of(List.of(31.123456, 121.123456));
            service.sync(702L, activityId, points, 1, false);
            var first = service.sync(701L, activityId, points, 1, false);
            assertEquals(true, first.get("share"));
            assertEquals(1, ((List<?>) first.get("teams")).size());
            String decoded = cache.getCacheMapValue(pts, "701");
            assertTrue(decoded.contains("[31.1235,121.1235]"));
            assertEquals(com.alibaba.fastjson2.JSON.toJSONString(decoded), raw.opsForHash().get(pts, "701"));
            assertTrue(raw.getExpire(pts, TimeUnit.SECONDS) > 0);
            Object other = raw.opsForHash().get(pts, "702");
            assertNotNull(other);
            assertEquals(Boolean.TRUE, raw.expire(pts, 60, TimeUnit.SECONDS));
            try (var worker = Executors.newSingleThreadExecutor()) {
                var syncing = worker.submit(() -> inFlight.sync(701L, activityId, points, 1, false));
                try {
                    assertTrue(ready.await(10, TimeUnit.SECONDS));
                    assertEquals(false, service.consent(701L, activityId, false).get("share"));
                    assertNull(raw.opsForHash().get(pts, "701"));
                } finally {
                    resume.countDown();
                }
                var result = syncing.get(10, TimeUnit.SECONDS);
                assertEquals(false, result.get("share"));
                assertEquals(List.of(), result.get("teams"));
            }
            assertEquals("\"0\"", raw.opsForHash().get(opt, "701"));
            assertNull(raw.opsForHash().get(pts, "701"));
            assertEquals(other, raw.opsForHash().get(pts, "702"));
            long remaining = raw.getExpire(pts, TimeUnit.MILLISECONDS);
            assertTrue(remaining > 0 && remaining <= 60000);
        } finally {
            raw.opsForHash().delete(opt, "701", "702");
            raw.opsForHash().delete(pts, "701", "702");
        }
    }

    private static TeamTrailServiceImpl trailService(long activityId, RedisCache cache) {
        CmsActivity activity = new CmsActivity();
        activity.setId(activityId);
        activity.setTopicId(77L);
        var activities = mock(CmsActivityMapper.class);
        when(activities.selectCmsActivityById(activityId)).thenReturn(activity);
        var topics = mock(CmsTopicMapper.class);
        when(topics.selectCmsTopicById(77L)).thenReturn(new CmsTopic());
        var teams = mock(PlayTeamMapper.class);
        when(teams.hasPaidRegistration(anyLong(), eq(2), eq(activityId))).thenReturn(1);
        when(teams.selectTrailParticipants(eq(activityId), any())).thenReturn(List.of(
                Map.of("memberId", 701L, "teamId", 1L), Map.of("memberId", 702L, "teamId", 2L)));
        var service = new TeamTrailServiceImpl();
        ReflectionTestUtils.setField(service, "redisCache", cache);
        ReflectionTestUtils.setField(service, "activityMapper", activities);
        ReflectionTestUtils.setField(service, "topicMapper", topics);
        ReflectionTestUtils.setField(service, "playTeamMapper", teams);
        return service;
    }
}
