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
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.service.impl.TeamTrailServiceImpl;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.support.StudioChannelService.Answer;
import com.chengyinhub.business.service.support.StudioVaultService.Change;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.framework.config.RedisConfig;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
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
        var service = new StudioVaultService(new StudioPreviewService(), raw);
        UUID vault = service.open(member).vaultId();
        try {
            assertTrue(raw.getExpire(key, TimeUnit.SECONDS) > 86000);
            // Shorten only this fixture's key. A sliding refresh would reset this to 24 h.
            assertEquals(Boolean.TRUE, raw.expire(key, 60, TimeUnit.SECONDS));
            UUID project = UUID.randomUUID();
            Change left = new Change(vault, project, 0, UUID.randomUUID());
            Change right = new Change(vault, project, 0, UUID.randomUUID());
            var racing = concurrentWriters(key);
            var contender = new StudioVaultService(new StudioPreviewService(), racing);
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

    private static boolean trySave(StudioVaultService service, long member, Change change, String title) {
        try {
            return service.save(member, change, StudioVaultServiceTest.document(title)).revision() == 1;
        } catch (ServiceException e) {
            assertEquals(409, e.getCode());
            return false;
        }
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
        UUID start = UUID.randomUUID();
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
                assertEquals(completed, service.answer(second, fresh));
                assertEquals(leader, resumed.start(captain, teamId, start, document));
                assertDeadlineAndExpire(key);
                assertEquals(404, assertThrows(ServiceException.class, () -> resumed.state(first, teamId)).getCode());
                assertEquals(404, assertThrows(ServiceException.class, () -> service.answer(second, fresh)).getCode());
                assertEquals(404, assertThrows(ServiceException.class, () -> service.signal(captain, help)).getCode());
                assertEquals(Boolean.FALSE, raw.hasKey(key));
            } finally {
                anotherConnection.destroy();
            }
        } finally {
            String value = raw.opsForValue().get(key);
            if (value != null && value.contains(initial.roomId())) raw.delete(key);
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
