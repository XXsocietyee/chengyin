package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.util.ReflectionTestUtils.setField;

import com.chengyinhub.business.domain.*;
import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.EventSignupMapper;
import com.chengyinhub.business.mapper.MemberCollectibleMapper;
import com.chengyinhub.business.mapper.OfficialEventMapper;
import com.chengyinhub.business.mapper.OfficialEventV2Mapper;
import com.chengyinhub.business.service.IOfficialEventService;
import com.chengyinhub.business.service.IOfficialEventV2Service;
import com.chengyinhub.common.exception.ServiceException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
import org.aopalliance.intercept.MethodInterceptor;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;

/** Synthetic scheduled events and upstream theme-completion notifications, not a player/device test.
 * No progress, evidence, issuance or collectible rows are seeded. Only the existing event badge is enabled. */
class OfficialEventLifecycleMySqlIT {
    private static final long PARTICIPANT = 710L, WITHOUT_PROOF = 711L;
    private String url;
    private JdbcTemplate db;

    @BeforeEach void schema() throws Exception {
        assertEquals("1", System.getenv("CHENGYIN_MYBATIS_IT"));
        String host = System.getenv("CHENGYIN_MYBATIS_IT_HOST");
        assertTrue("127.0.0.1".equals(host) || "localhost".equals(host));
        url = MybatisItDatabase.url("event_flow_" + UUID.randomUUID().toString().substring(0, 8));
        var source = dataSource();
        db = new JdbcTemplate(source);
        try (var connection = source.getConnection()) {
            // Stop at the business schema boundary, before permission, system config and menu changes.
            businessDDL(connection, "migration_official_event.sql", "SET @exist :=");
            businessDDL(connection, "migration_official_event_p0_v2_20260722.sql", "INSERT INTO sys_config");
            ItSchema.applyMigrations(connection, "sql/migration_member_collectible.sql");
        }
    }

    private static void businessDDL(Connection connection, String file, String boundary) throws Exception {
        String sql = Files.readString(Path.of("sql", file));
        int end = sql.indexOf(boundary);
        assertTrue(end > 0, file);
        ScriptUtils.executeSqlScript(connection,
                new ByteArrayResource(sql.substring(0, end).getBytes(StandardCharsets.UTF_8)));
    }

    private DriverManagerDataSource dataSource() {
        return new DriverManagerDataSource(url, MybatisItDatabase.user(), MybatisItDatabase.password());
    }

    private record Engine(IOfficialEventService events, IOfficialEventV2Service v2, OfficialEventV2Mapper facts,
                          TransactionTemplate tx, JdbcTemplate inside) {}

    /** Rebuild all business objects, transaction proxies and MyBatis sessions over the same durable database. */
    private Engine start(Runnable afterV2Scan) throws Exception {
        var source = dataSource();
        var tx = new DataSourceTransactionManager(source);
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliases(OfficialEvent.class, EventSignup.class, MemberCollectible.class,
                OfficialEventBinding.class, OfficialEventMission.class, OfficialEventParty.class,
                OfficialEventFulfillmentRequirement.class, OfficialEventParticipation.class,
                OfficialEventMissionEvidence.class, OfficialEventArrivalVerification.class,
                OfficialEventRewardIssuance.class, OfficialEventOperatorAuthorization.class);
        factory.setMapperLocations(new ClassPathResource("mapper/business/OfficialEventMapper.xml"),
                new ClassPathResource("mapper/business/OfficialEventV2Mapper.xml"),
                new ClassPathResource("mapper/business/EventSignupMapper.xml"),
                new ClassPathResource("mapper/business/MemberCollectibleMapper.xml"));
        var session = new SqlSessionTemplate(factory.getObject());
        var events = session.getMapper(OfficialEventMapper.class);
        var signups = session.getMapper(EventSignupMapper.class);
        var facts = session.getMapper(OfficialEventV2Mapper.class);
        var helper = new OfficialEventV2SettlementHelper();
        setField(helper, "v2Mapper", facts);
        setField(helper, "collectibleMapper", session.getMapper(MemberCollectibleMapper.class));
        var v2 = new OfficialEventV2ServiceImpl();
        setField(v2, "eventMapper", afterV2Scan == null ? events : interceptScan(events, afterV2Scan));
        setField(v2, "signupMapper", signups);
        setField(v2, "v2Mapper", facts);
        setField(v2, "settlementHelper", transactional(helper, tx));
        var service = new OfficialEventServiceImpl();
        setField(service, "eventMapper", events);
        setField(service, "signupMapper", signups);
        var lifecycle = transactional(v2, tx);
        setField(service, "officialEventV2Service", lifecycle);
        return new Engine(transactional(service, tx), lifecycle, facts, new TransactionTemplate(tx), new JdbcTemplate(source));
    }

    private static <T> T transactional(T target, DataSourceTransactionManager tx) {
        var proxy = new ProxyFactory(target);
        proxy.setProxyTargetClass(true);
        proxy.addAdvice(new TransactionInterceptor(tx, new AnnotationTransactionAttributeSource()));
        @SuppressWarnings("unchecked") T bean = (T) proxy.getProxy();
        return bean;
    }

    private static OfficialEventMapper interceptScan(OfficialEventMapper mapper, Runnable afterScan) {
        var proxy = new ProxyFactory(mapper);
        proxy.addAdvice((MethodInterceptor) invocation -> {
            Object rows = invocation.proceed();
            if ("selectActiveForFlow".equals(invocation.getMethod().getName())) afterScan.run();
            return rows;
        });
        return (OfficialEventMapper) proxy.getProxy();
    }

    private void schedule(int count, boolean arrival) {
        // Distinct topic per event. #99 has no reward. #100 receives no completion notification.
        db.batchUpdate("""
                insert into official_event(id,title,city,contract_version,status,signup_start,
                    activity_start,activity_end,settle_time,reward_json)
                values (?,'IT','城市样本',2,1,now()-interval 2 hour,now()-interval 1 hour,
                    now()+interval 1 hour,now()+interval 2 hour,?)
                """, IntStream.rangeClosed(1, count).mapToObj(i -> new Object[]{
                        i, arrival || i == 99 ? "{}" : "{\"settleBadge\":true}"}).toList());
        db.update("""
                insert into official_event_binding(id,event_id,binding_code,binding_type,source_mode,source_ref_id,status)
                select id,id,'source',?,?,if(?=1,null,id+2000),'ACTIVE' from official_event
                """, arrival ? "EVENT_OWNED_POINT" : "THEME", arrival ? "EVENT_OWNED" : "REFERENCE", arrival ? 1 : 0);
        db.update("""
                insert into official_event_mission(event_id,binding_id,mission_code,mission_type,title,rule_json,status)
                select id,id,'task',?,'IT','{}','ACTIVE' from official_event
                """, arrival ? "EVENT_POINT_ARRIVAL" : "THEME_VERIFIED_FINISH");
    }

    @Test void oneHundredEventsRebuildAtFiftyAndReplayEachSettlementWithoutDuplicateBadges() throws Exception {
        schedule(100, false);
        Engine first = start(null);
        first.events.runStatusFlow();
        assertEquals(100, count("select count(*) from official_event where status=3"));
        for (long id = 1; id <= 100; id++) {
            assertNull(first.events.signup(id, PARTICIPANT));
            assertNull(first.events.signup(id, WITHOUT_PROOF));
            if (id == 100) continue;
            // Same input boundary as TopicCompletionAwardServiceImpl's first-completion callback.
            Date occurred = new Date();
            first.v2.recordThemeCompletion(PARTICIPANT, 2000 + id, "badge:" + id, occurred);
            first.v2.recordThemeCompletion(PARTICIPANT, 2000 + id, "badge:" + id, occurred);
        }
        assertEquals(200, count("select count(*) from official_event_participation where state='ACTIVE'"));
        assertEquals(99, count("select count(*) from official_event_mission_evidence where status='VALID' and member_id=710"));
        assertEquals(0, count("select count(*) from official_event_mission_evidence where member_id=711 or event_id=100"));
        assertEquals(0, count("select count(*) from member_collectible"));
        // Move only the fixture deadlines. Status changes and all issuance writes belong to the service.
        db.update("update official_event set activity_end=now() where id<=50");
        first.tx.executeWithoutResult(status -> {
            first.v2.runLifecycle();
            assertEquals(50, first.inside.queryForObject("select count(*) from member_collectible", Integer.class));
            status.setRollbackOnly();
        });
        assertEquals(100, count("select count(*) from official_event where status=3"));
        assertEquals(0, count("select count(*) from official_event_reward_issuance"));
        assertEquals(0, count("select count(*) from member_collectible"));
        first.events.runStatusFlow();
        assertEquals(50, count("select count(*) from official_event where status=4 and id<=50"));
        assertEquals(50, count("select count(*) from official_event where status=3 and id>50"));
        var before = awards(50);
        assertEquals(50, before.size());
        var ineligible = ineligibleReceipts(first, 50);
        Engine restarted = start(null);
        assertEquals(ineligible, ineligibleReceipts(restarted, 50));
        db.update("update official_event set activity_end=least(activity_end,now()),settle_time=now()");
        restarted.events.runStatusFlow();
        assertEquals(100, count("select count(*) from official_event where status=5"));
        assertEquals(before, awards(50));
        var all = awards(100);
        assertEquals(98, all.size());
        var receipts = ineligibleReceipts(restarted, 100);
        assertEquals(ineligible, receipts.subList(0, 50));
        restarted.events.runStatusFlow();
        for (long id = 1; id <= 100; id++) {
            assertEquals(0, restarted.events.settle(id), "duplicate issuance for " + id);
            assertNotNull(restarted.events.signup(id, 712L));
        }
        assertEquals(all, awards(100));
        assertEquals(receipts, ineligibleReceipts(restarted, 100));
        assertEquals(98, count("select count(*) from member_collectible"));
        assertEquals(0, count("select count(*) from member_collectible where ref_id in (99,100)"));
        assertEquals(101, count("""
                select count(*) from official_event_reward_issuance where status='NOT_ELIGIBLE'
                  and (member_id=711 or (member_id=710 and event_id=100))
                """));
        assertEquals(0, count("select count(*) from official_event_participation where member_id=712"));
    }

    // The existing participant without proof has a durable decision even for the two events with no badge.
    private List<Long> ineligibleReceipts(Engine engine, int through) {
        return engine.tx.execute(tx -> IntStream.rangeClosed(1, through).mapToObj(id -> {
            var receipt = engine.facts.selectRewardIssuance((long) id, WITHOUT_PROOF, "1");
            assertNotNull(receipt, "event " + id);
            assertEquals(OfficialEventRewardIssuance.NOT_ELIGIBLE, receipt.getStatus());
            assertEquals(id + ":" + WITHOUT_PROOF + ":1", receipt.getIssuanceKey());
            assertNotNull(receipt.getId());
            return receipt.getId();
        }).toList());
    }

    private List<Map<String, Object>> awards(int through) {
        return db.queryForList("""
                select i.event_id, i.id issuance_id, c.id collectible_id
                from official_event_reward_issuance i join member_collectible c
                  on c.member_id=i.member_id and c.ref_id=i.event_id and c.coll_type=?
                where i.member_id=? and i.status='ISSUED' and i.reward_rule_version='1'
                  and i.event_id between 1 and ? order by i.event_id
                """, MemberCollectible.TYPE_EVENT_BADGE, PARTICIPANT, through);
    }

    private int count(String sql) {
        return db.queryForObject(sql, Integer.class);
    }

    @Test void hundredCityRoamEventsKeepOriginalOpenAndCloseReceiptsAcrossRestartAndReplay() throws Exception {
        schedule(100, true);
        assertEquals(100, db.update("update official_event set banner_enabled=1"));
        Engine first = start(null);
        assertTrue(first.events.activeForRoam("城市样本", null).isEmpty());
        first.events.runStatusFlow();
        assertCityEntries(first, 0);
        var opened = lifecycleReceipts(first, 0);
        assertTrue(first.events.activeForRoam("另一座城", null).isEmpty());

        // Move fixture deadlines only. Both cutoffs are due together, so there is no pending retry window.
        assertEquals(50, db.update("""
                update official_event set activity_end=now()-interval 2 minute,settle_time=now()-interval 1 minute
                where id<=50 and status=3
                """));
        assertCityEntries(first, 50); // cutoff must already hide the entries before the next sweep
        first.events.runStatusFlow();
        var halfway = lifecycleReceipts(first, 50);

        Engine restarted = start(null);
        assertEquals(halfway, lifecycleReceipts(restarted, 50));
        assertCityEntries(restarted, 50);
        assertEquals(50, db.update("""
                update official_event set activity_end=now()-interval 2 minute,settle_time=now()-interval 1 minute
                where id>50 and status=3
                """));
        restarted.events.runStatusFlow();
        var finished = lifecycleReceipts(restarted, 100);
        assertEquals(halfway.subList(0, 50), finished.subList(0, 50));
        for (int i = 0; i < 100; i++) {
            var history = finished.get(i);
            assertEquals(opened.get(i).get(0), history.get(history.size() - 1), "event " + (i + 1));
        }
        restarted.events.runStatusFlow();
        assertEquals(finished, lifecycleReceipts(restarted, 100));
        assertCityEntries(restarted, 100);
        assertEquals(0, count("select count(*) from official_event_participation"));
        assertEquals(0, count("select count(*) from official_event_reward_issuance"));
        assertEquals(0, count("select count(*) from member_collectible"));
    }

    private void assertCityEntries(Engine engine, int closed) {
        var expected = IntStream.rangeClosed(closed + 1, 100).boxed().toList();
        engine.tx.executeWithoutResult(tx -> {
            for (Long member : new Long[]{null, PARTICIPANT}) {
                var roam = engine.events.activeForRoam("城市样本", member);
                assertEquals(expected, roam.stream().map(r -> ((Number) r.get("id")).intValue()).sorted().toList());
            }
            // Ended rows remain in public history, but must no longer advertise a playable banner.
            var history = engine.events.listPublic("城市样本", null);
            assertEquals(100, history.size());
            assertEquals(expected, history.stream().filter(r -> ((Number) r.get("bannerEnabled")).intValue() == 1)
                    .map(r -> ((Number) r.get("id")).intValue()).sorted().toList());
        });
    }

    private List<List<Long>> lifecycleReceipts(Engine engine, int ended) {
        assertEquals(ended, count("select count(*) from official_event where status=5"));
        assertEquals(100 - ended, count("select count(*) from official_event where status=3"));
        return engine.tx.execute(tx -> IntStream.rangeClosed(1, 100).mapToObj(id -> {
            var audit = engine.facts.selectAuditLogs((long) id); // newest first, in a fresh read transaction
            var actions = id <= ended ? List.of("LIFECYCLE_5", "SETTLEMENT", "LIFECYCLE_4", "LIFECYCLE_3")
                    : List.of("LIFECYCLE_3");
            assertEquals(actions, audit.stream().map(r -> r.get("operatorAction")).toList(), "event " + id);
            return audit.stream().map(r -> ((Number) r.get("id")).longValue()).toList();
        }).toList());
    }

    @Test void shutdownAfterScanAndNaturalEndBothRemoveTheRoamEntry() throws Exception {
        schedule(2, true);
        Engine initial = start(null);
        initial.events.runStatusFlow();
        assertEquals(2, initial.events.activeForRoam("城市样本", null).size());
        assertEquals(2, initial.events.listPublic("城市样本", null).size());
        // Simulate a committed moderation takedown on a separate connection between scan and row lock.
        Engine racing = start(() -> assertEquals(1, db.update("update official_event set status=9 where id=2 and status=3")));
        db.update("update official_event set activity_end=now(),settle_time=now() where id=1");
        assertNotNull(initial.events.signup(1L, PARTICIPANT), "the scheduler has not picked up the cutoff yet");
        assertEquals(1, initial.events.activeForRoam("城市样本", null).size());
        racing.events.runStatusFlow();
        assertEquals(1, count("select count(*) from official_event where id=1 and status=5"));
        assertEquals(1, count("select count(*) from official_event where id=2 and status=9"));
        assertTrue(initial.events.activeForRoam("城市样本", null).isEmpty());
        assertTrue(initial.events.activeForRoam("城市样本", PARTICIPANT).isEmpty());
        assertTrue(initial.events.listPublic("城市样本", null).stream()
                .noneMatch(row -> ((Number) row.get("id")).longValue() == 2L));
        assertThrows(ServiceException.class, () -> initial.events.detail(2L, null));
        for (long id : List.of(1L, 2L)) assertNotNull(initial.events.signup(id, PARTICIPANT));
        assertEquals(0, count("select count(*) from official_event_participation"));
        assertEquals(0, count("select count(*) from official_event_reward_issuance"));
        assertEquals(0, count("select count(*) from member_collectible"));
    }
}
