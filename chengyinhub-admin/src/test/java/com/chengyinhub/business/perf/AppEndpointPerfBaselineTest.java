package com.chengyinhub.business.perf;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.domain.CmsRegistrationMerchant;
import com.chengyinhub.business.service.impl.ClubLeaderServiceImpl;
import com.chengyinhub.business.service.impl.ClubMemberServiceImpl;
import com.chengyinhub.business.service.impl.ClubServiceImpl;
import com.chengyinhub.system.service.impl.SysCategoryServiceImpl;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * K1 简单计时集成测试:对本 PR 改到的读路径,按<b>旧代码实际发出的 SQL 序列</b>(before)与
 * 新实现(after)各跑一遍,记录每次「请求」的 SQL 条数与 p50/p95 耗时,写到
 * {@code target/k1-perf/app-endpoint-perf.md}。
 *
 * <p>只对<b>SQL 条数</b>做断言(确定性,可以挡回归);耗时只记录不断言——H2 内存库没有网络往返,
 * 绝对值只能看相对变化。生产 MySQL 上每条语句另加一次 RTT,条数下降带来的收益只会更大。
 */
class AppEndpointPerfBaselineTest {

    private static final int WARMUP = 30;
    private static final int RUNS = 200;

    private static AppEndpointPerfFixture fx;
    private static ClubServiceImpl clubService;
    private static ClubMemberServiceImpl memberService;
    private static ClubLeaderServiceImpl leaderService;
    private static SysCategoryServiceImpl categoryService;
    private static final List<String> rows = new ArrayList<>();

    @BeforeAll
    static void setUp() throws Exception {
        fx = new AppEndpointPerfFixture();
        clubService = new ClubServiceImpl();
        ReflectionTestUtils.setField(clubService, "clubMapper", fx.clubs());
        // 生产库已落 join_policy 列;H2 的 information_schema 口径不同,这里显式按「已支持」跑(与生产一致)。
        ReflectionTestUtils.setField(clubService, "joinPolicyKnownSupported", true);
        memberService = new ClubMemberServiceImpl();
        ReflectionTestUtils.setField(memberService, "clubMemberMapper", fx.members());
        leaderService = new ClubLeaderServiceImpl();
        ReflectionTestUtils.setField(leaderService, "clubLeaderMapper", fx.leaders());
        categoryService = new SysCategoryServiceImpl();
        ReflectionTestUtils.setField(categoryService, "sysCategoryMapper", fx.categories());
    }

    @AfterAll
    static void tearDown() throws Exception {
        fx.close();
        StringBuilder md = new StringBuilder();
        md.append("| Read path | SQL/request before | SQL/request after | p50 before (ms) | p50 after (ms) | p95 before (ms) | p95 after (ms) |\n");
        md.append("|---|---:|---:|---:|---:|---:|---:|\n");
        for (String r : rows) md.append(r).append('\n');
        Path out = Paths.get("target", "k1-perf", "app-endpoint-perf.md");
        Files.createDirectories(out.getParent());
        Files.write(out, md.toString().getBytes(StandardCharsets.UTF_8));
        System.out.println("[K1-PERF]\n" + md);
    }

    // ---------------------------------------------------------------- scenarios

    @Test
    void clubDirectoryList() {
        Measured before = measure(() -> {
            List<Club> clubs = directory();
            for (Club c : clubs) {
                // 旧 attachClubDisplay:isJoinPolicySupported() 探针两次(一次直接,一次在 selectJoinPolicy 里)
                fx.clubs().countJoinPolicyColumn();
                fx.clubs().countJoinPolicyColumn();
                fx.clubs().selectJoinPolicy(c.getId());
                if (c.getMemberId() != null) {
                    fx.leaders().selectClubLeaderByMemberId(c.getMemberId());
                    // ownerDisplayName → selectUmsMemberById(旧代码取整行;这里用单 id 昵称读做下界)
                    fx.clubs().selectOwnerNicknames(Collections.singletonList(c.getMemberId()));
                }
            }
            for (Club c : clubs) {
                // 旧 countEffectiveMembers:countByClub + selectByClubAndMember
                fx.members().countByClub(c.getId());
                if (c.getMemberId() != null) fx.members().selectByClubAndMember(c.getId(), c.getMemberId());
            }
        });
        Measured after = measure(() -> {
            List<Club> clubs = directory();
            List<Long> ids = new ArrayList<>();
            Set<Long> owners = new LinkedHashSet<>();
            for (Club c : clubs) { ids.add(c.getId()); if (c.getMemberId() != null) owners.add(c.getMemberId()); }
            if (clubService.isJoinPolicySupported()) clubService.selectJoinPolicies(ids);
            leaderService.selectClubLeadersByMemberIds(owners);
            clubService.ownerDisplayNames(clubs);
            memberService.countEffectiveMembersByClub(clubs);
        });
        int clubs = directory().size();
        assertTrue(before.statements >= 1 + clubs * 4, "fixture reproduces the per-club N+1: " + before.log);
        assertEquals(5, after.statements, "directory is a constant number of statements: " + after.log);
        record("`POST /api/club/list` (" + clubs + " clubs)", before, after);
    }

    @Test
    void clubDetailJoinPolicyProbe() {
        Measured before = measure(() -> {
            fx.clubs().countJoinPolicyColumn();
            fx.clubs().countJoinPolicyColumn();
            fx.clubs().selectJoinPolicy(AppEndpointPerfFixture.BIG_CLUB_ID);
        });
        Measured after = measure(() -> {
            if (clubService.isJoinPolicySupported()) clubService.selectJoinPolicy(AppEndpointPerfFixture.BIG_CLUB_ID);
            clubService.isJoinPolicySupported();
        });
        assertEquals(3, before.statements);
        assertEquals(1, after.statements, "information_schema probe is cached: " + after.log);
        record("`POST /api/club/detail` (join-policy part)", before, after);
    }

    @Test
    void clubMembersRoster() {
        Measured before = measure(() -> {
            ClubMember q = new ClubMember();
            q.setClubId(AppEndpointPerfFixture.BIG_CLUB_ID);
            q.setStatus(1);
            fx.members().selectClubMemberList(q);
        });
        Measured after = measure(() -> {
            ClubMember q = new ClubMember();
            q.setClubId(AppEndpointPerfFixture.BIG_CLUB_ID);
            q.setStatus(1);
            q.getParams().put("pageLimit", 21);
            List<ClubMember> page = fx.members().selectClubMemberList(q);
            assertEquals(21, page.size());
            fx.members().selectByClubAndMember(AppEndpointPerfFixture.BIG_CLUB_ID, 4001L); // 首页的主理人在册判断
        });
        record("`POST /api/club/members` (" + AppEndpointPerfFixture.BIG_CLUB_MEMBERS
                + "-row roster; after = opt-in `pageSize=20`)", before, after);
    }

    @Test
    void topicDetailMerchantRegistrationReads() {
        Measured before = measure(() -> {
            fx.merchants().selectCmsRegistrationMerchantList(byTopic()).size();
            fx.merchants().selectCmsRegistrationMerchantList(byMember()).size();
        });
        Measured after = measure(() -> {
            fx.merchants().countCmsRegistrationMerchantList(byTopic());
            fx.merchants().countCmsRegistrationMerchantList(byMember());
        });
        assertEquals(before.statements, after.statements, "same statement count, only rows shipped change");
        record("`POST /api/topic/info-to-user` (merchant count + is-registered part, "
                + AppEndpointPerfFixture.HOT_TOPIC_MERCHANT_ROWS + " rows)", before, after);
    }

    @Test
    void categoryLookupOnTopicAndActivityLists() {
        String[] ids = {"3", "7", "12", "21"};
        Measured before = measure(() -> fx.categories().selectSysCategoryListByIds(ids));
        categoryService.selectSysCategoryListByIds(ids);
        Measured after = measure(() -> categoryService.selectSysCategoryListByIds(ids));
        assertEquals(1, before.statements);
        assertEquals(0, after.statements, "warm category cache: " + after.log);
        record("`POST /api/topic/list`, `/api/activity/list`, topic detail (category part)", before, after);
    }

    // ---------------------------------------------------------------- harness

    private static List<Club> directory() {
        Club q = new Club();
        q.setStatus(1L);
        return fx.clubs().selectClubList(q);
    }

    private static CmsRegistrationMerchant byTopic() {
        CmsRegistrationMerchant q = new CmsRegistrationMerchant();
        q.setTopicId(AppEndpointPerfFixture.HOT_TOPIC_ID);
        q.setStatus(1L);
        return q;
    }

    private static CmsRegistrationMerchant byMember() {
        CmsRegistrationMerchant q = new CmsRegistrationMerchant();
        q.setTopicId(AppEndpointPerfFixture.HOT_TOPIC_ID);
        q.setMemberId(101L);
        return q;
    }

    private static final class Measured {
        int statements;
        String log;
        double p50;
        double p95;
    }

    private static Measured measure(Runnable request) {
        for (int i = 0; i < WARMUP; i++) request.run();
        fx.log.reset();
        request.run();
        Measured m = new Measured();
        m.statements = fx.log.total.get();
        m.log = fx.log.summary();
        long[] ns = new long[RUNS];
        for (int i = 0; i < RUNS; i++) {
            long t0 = System.nanoTime();
            request.run();
            ns[i] = System.nanoTime() - t0;
        }
        Arrays.sort(ns);
        m.p50 = ns[(int) Math.ceil(0.50 * RUNS) - 1] / 1e6;
        m.p95 = ns[(int) Math.ceil(0.95 * RUNS) - 1] / 1e6;
        return m;
    }

    private static synchronized void record(String name, Measured before, Measured after) {
        rows.add(String.format(Locale.ROOT, "| %s | %d | %d | %.3f | %.3f | %.3f | %.3f |", name,
                before.statements, after.statements, before.p50, after.p50, before.p95, after.p95));
        System.out.println("[K1-PERF] " + name + "\n  before: " + before.log + "\n  after:  " + after.log);
    }
}
