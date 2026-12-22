package com.chengyinhub.business.perf;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubLeader;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.domain.CmsRegistrationMerchant;
import com.chengyinhub.business.service.impl.ClubLeaderServiceImpl;
import com.chengyinhub.business.service.impl.ClubMemberServiceImpl;
import com.chengyinhub.business.service.impl.ClubServiceImpl;
import com.chengyinhub.business.util.OrganiserPersonName;
import com.chengyinhub.system.domain.SysCategory;
import com.chengyinhub.system.mapper.SysCategoryMapper;
import com.chengyinhub.system.service.impl.SysCategoryServiceImpl;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * K1:每个批量 / 计数 / 分页 / 缓存改动都与它替换掉的逐条读<b>逐字段同口径</b>。
 * 跑在生产 mapper XML + H2 合成数据上(见 {@link AppEndpointPerfFixture})。
 */
class AppEndpointBatchEquivalenceTest {

    private static AppEndpointPerfFixture fx;

    @BeforeAll
    static void setUp() throws Exception { fx = new AppEndpointPerfFixture(); }

    @AfterAll
    static void tearDown() { fx.close(); }

    private static List<Club> directory() {
        Club q = new Club();
        q.setStatus(1L);
        return fx.clubs().selectClubList(q);
    }

    @Test
    void batchedMemberCountsMatchPerClubCountsForEveryDirectoryClub() {
        ClubMemberServiceImpl svc = new ClubMemberServiceImpl();
        ReflectionTestUtils.setField(svc, "clubMemberMapper", fx.members());
        List<Club> clubs = directory();
        assertTrue(clubs.size() > 150, "fixture must exercise a realistic directory");
        Map<Long, Integer> batched = svc.countEffectiveMembersByClub(clubs);
        for (Club club : clubs) {
            assertEquals(svc.countEffectiveMembers(club), batched.get(club.getId()), "club " + club.getId());
        }
    }

    @Test
    void batchedJoinPoliciesLeadersAndOwnerNamesMatchSingleReads() {
        ClubServiceImpl clubService = new ClubServiceImpl();
        ReflectionTestUtils.setField(clubService, "clubMapper", fx.clubs());
        ClubLeaderServiceImpl leaderService = new ClubLeaderServiceImpl();
        ReflectionTestUtils.setField(leaderService, "clubLeaderMapper", fx.leaders());
        List<Club> clubs = directory();
        List<Long> ids = new ArrayList<>();
        List<Long> owners = new ArrayList<>();
        for (Club c : clubs) { ids.add(c.getId()); if (c.getMemberId() != null) owners.add(c.getMemberId()); }

        // H2 的 information_schema 口径与 MySQL 不同,这里直接比较 SQL 层的批量与单条。
        Map<Long, Integer> policies = new java.util.HashMap<>();
        for (Map<String, Object> row : fx.clubs().selectJoinPolicies(ids)) {
            policies.put(((Number) value(row, "id")).longValue(), ((Number) value(row, "join_policy")).intValue());
        }
        for (Long id : ids) assertEquals(fx.clubs().selectJoinPolicy(id), policies.get(id), "join_policy club " + id);

        Map<Long, ClubLeader> leaders = leaderService.selectClubLeadersByMemberIds(owners);
        for (Long owner : owners) {
            ClubLeader single = leaderService.selectClubLeaderByMemberId(owner);
            ClubLeader batched = leaders.get(owner);
            if (single == null) { assertFalse(leaders.containsKey(owner), "no leader profile for " + owner); continue; }
            assertEquals(single.getId(), batched.getId());
            assertEquals(single.getLevel(), batched.getLevel());
            assertEquals(single.getTags(), batched.getTags());
        }

        Map<Long, String> names = clubService.ownerDisplayNames(clubs);
        for (Club c : clubs) {
            String expected = OrganiserPersonName.ownerName(c.getMemberId() == null ? null : "player-" + c.getMemberId());
            assertEquals(expected, names.get(c.getId()), "owner name club " + c.getId());
        }
    }

    @Test
    void keysetPagesConcatenateToTheFullRosterInOrderIncludingTiesAndNullJoinTimes() {
        ClubMember full = new ClubMember();
        full.setClubId(AppEndpointPerfFixture.BIG_CLUB_ID);
        full.setStatus(1);
        List<ClubMember> all = fx.members().selectClubMemberList(full);
        assertTrue(all.stream().anyMatch(m -> m.getJoinTime() == null), "fixture must contain NULL join_time");

        List<Long> paged = new ArrayList<>();
        Date cursorTime = null;
        Long cursorId = null;
        int pages = 0;
        while (true) {
            ClubMember q = new ClubMember();
            q.setClubId(AppEndpointPerfFixture.BIG_CLUB_ID);
            q.setStatus(1);
            q.getParams().put("pageLimit", 37 + 1);
            if (cursorId != null) { q.getParams().put("cursorId", cursorId); q.getParams().put("cursorJoinTime", cursorTime); }
            List<ClubMember> rows = fx.members().selectClubMemberList(q);
            boolean more = rows.size() > 37;
            if (more) rows = rows.subList(0, 37);
            for (ClubMember m : rows) paged.add(m.getId());
            pages++;
            if (!more) break;
            ClubMember last = rows.get(rows.size() - 1);
            cursorTime = last.getJoinTime();
            cursorId = last.getId();
        }
        assertTrue(pages > 10);
        assertEquals(all.size(), paged.size(), "no row lost or duplicated across pages");
        assertEquals(new java.util.HashSet<>(ids(all)), new java.util.HashSet<>(paged));
        // 分页加了 id desc 作并列兜底;按 join_time 的相对顺序必须与旧整份名单一致。
        Map<Long, Date> joinTimes = new java.util.HashMap<>();
        for (ClubMember m : all) joinTimes.put(m.getId(), m.getJoinTime());
        for (int i = 1; i < paged.size(); i++) {
            Date prev = joinTimes.get(paged.get(i - 1));
            Date cur = joinTimes.get(paged.get(i));
            if (prev == null) assertEquals(null, cur, "NULL join_time rows sort last");
            else if (cur != null) assertFalse(cur.after(prev), "join_time desc preserved");
        }
    }

    @Test
    void merchantRegistrationCountMatchesListSizeForTopicDetailFilters() {
        CmsRegistrationMerchant byTopic = new CmsRegistrationMerchant();
        byTopic.setTopicId(AppEndpointPerfFixture.HOT_TOPIC_ID);
        byTopic.setStatus(1L);
        assertEquals(fx.merchants().selectCmsRegistrationMerchantList(byTopic).size(),
                fx.merchants().countCmsRegistrationMerchantList(byTopic));
        CmsRegistrationMerchant mine = new CmsRegistrationMerchant();
        mine.setTopicId(AppEndpointPerfFixture.HOT_TOPIC_ID);
        mine.setMemberId(101L);
        assertEquals(fx.merchants().selectCmsRegistrationMerchantList(mine).size(),
                fx.merchants().countCmsRegistrationMerchantList(mine));
        mine.setMemberId(999_999L);
        assertEquals(0, fx.merchants().countCmsRegistrationMerchantList(mine));
    }

    @Test
    void categoryCacheReturnsSameRowsAsSqlHonoursTtlAndInvalidatesOnWrite() {
        SysCategoryMapper mapper = fx.categories();
        SysCategoryServiceImpl svc = new SysCategoryServiceImpl();
        ReflectionTestUtils.setField(svc, "sysCategoryMapper", mapper);
        AtomicLong now = new AtomicLong(1_000_000L);
        ReflectionTestUtils.invokeMethod(svc, "setClock", (java.util.function.LongSupplier) now::get);

        String[] ids = {"7", "3", "3", "999", "12"};
        List<SysCategory> sql = mapper.selectSysCategoryListByIds(ids);
        List<SysCategory> cached = svc.selectSysCategoryListByIds(ids);
        assertEquals(names(sql), names(cached), "same rows, same (primary key) order, unknown id dropped");

        fx.log.reset();
        svc.selectSysCategoryListByIds(ids);
        assertEquals(0, fx.log.total.get(), "warm hit must not touch the database");

        cached.get(0).setCategoryName("mutated-by-caller");
        assertEquals("category-3", svc.selectSysCategoryListByIds(new String[] {"3"}).get(0).getCategoryName(),
                "callers get copies; mutations never leak into the cache");

        SysCategory rename = new SysCategory();
        rename.setId(3L);
        rename.setCategoryName("renamed");
        svc.updateSysCategory(rename);
        assertEquals("renamed", svc.selectSysCategoryListByIds(new String[] {"3"}).get(0).getCategoryName(),
                "write invalidates immediately");

        fx.session.update("com.chengyinhub.system.mapper.SysCategoryMapper.updateSysCategory", category(3L, "category-3"));
        assertEquals("renamed", svc.selectSysCategoryListByIds(new String[] {"3"}).get(0).getCategoryName(),
                "out-of-band change is served stale inside the TTL");
        now.addAndGet(5 * 60_000L + 1);
        assertEquals("category-3", svc.selectSysCategoryListByIds(new String[] {"3"}).get(0).getCategoryName(),
                "explicit TTL bounds staleness");
    }

    @Test
    void categoryCacheFallsBackToSqlForNonNumericIds() {
        SysCategoryMapper mapper = mock(SysCategoryMapper.class);
        when(mapper.selectSysCategoryListByIds(any())).thenReturn(Collections.emptyList());
        SysCategoryServiceImpl svc = new SysCategoryServiceImpl();
        ReflectionTestUtils.setField(svc, "sysCategoryMapper", mapper);
        String[] raw = {"1", "abc"};
        svc.selectSysCategoryListByIds(raw);
        svc.selectSysCategoryListByIds(raw);
        verify(mapper, times(2)).selectSysCategoryListByIds(raw);
    }

    @Test
    void joinPolicyProbeIsCachedPositiveForeverAndNegativeForAMinute() {
        com.chengyinhub.business.mapper.ClubMapper mapper = mock(com.chengyinhub.business.mapper.ClubMapper.class);
        ClubServiceImpl svc = new ClubServiceImpl();
        ReflectionTestUtils.setField(svc, "clubMapper", mapper);

        when(mapper.countJoinPolicyColumn()).thenReturn(0);
        assertFalse(svc.isJoinPolicySupported());
        assertFalse(svc.isJoinPolicySupported());
        verify(mapper, times(1)).countJoinPolicyColumn();

        ReflectionTestUtils.setField(svc, "joinPolicyNegativeUntil", 0L); // 一分钟过去
        when(mapper.countJoinPolicyColumn()).thenReturn(1);
        assertTrue(svc.isJoinPolicySupported());
        for (int i = 0; i < 50; i++) assertTrue(svc.isJoinPolicySupported());
        verify(mapper, times(2)).countJoinPolicyColumn();

        ClubServiceImpl failing = new ClubServiceImpl();
        com.chengyinhub.business.mapper.ClubMapper broken = mock(com.chengyinhub.business.mapper.ClubMapper.class);
        when(broken.countJoinPolicyColumn()).thenThrow(new RuntimeException("probe down"));
        ReflectionTestUtils.setField(failing, "clubMapper", broken);
        assertFalse(failing.isJoinPolicySupported());
        assertFalse(failing.isJoinPolicySupported());
        verify(broken, times(2)).countJoinPolicyColumn(); // 异常不缓存
    }

    private static SysCategory category(Long id, String name) {
        SysCategory c = new SysCategory();
        c.setId(id);
        c.setCategoryName(name);
        return c;
    }

    private static List<String> names(List<SysCategory> rows) {
        List<String> out = new ArrayList<>();
        for (SysCategory c : rows) out.add(c.getId() + ":" + c.getCategoryName());
        return out;
    }

    private static List<Long> ids(List<ClubMember> rows) {
        List<Long> out = new ArrayList<>();
        for (ClubMember m : rows) out.add(m.getId());
        return out;
    }

    private static Object value(Map<String, Object> row, String key) {
        return row.containsKey(key) ? row.get(key) : row.get(key.toUpperCase(java.util.Locale.ROOT));
    }
}
