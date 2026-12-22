package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.SettlementRule;
import com.chengyinhub.business.domain.enums.TopicLifecycleState;
import com.chengyinhub.business.mapper.AuditRecordMapper;
import com.chengyinhub.business.mapper.AuditTaskMapper;
import com.chengyinhub.business.mapper.CmsTopicChapterMapper;
import com.chengyinhub.business.mapper.ClubLeaderMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CoopClubApplyMapper;
import com.chengyinhub.business.mapper.CoopInviteMapper;
import com.chengyinhub.business.mapper.CoopOrderMapper;
import com.chengyinhub.business.mapper.MerchantChapterOfferMapper;
import com.chengyinhub.business.mapper.OmsTicketMapper;
import com.chengyinhub.business.platformpass.PlatformPassProperties;
import com.chengyinhub.business.platformpass.PlatformPassService;
import com.chengyinhub.business.platformpass.mapper.PlatformPassMapper;
import com.chengyinhub.business.service.ICoopInviteService;
import com.chengyinhub.business.service.ISettlementRuleService;
import com.chengyinhub.business.service.ITopicCommercialReviewService;
import com.chengyinhub.business.service.ITrustedPublisherService;
import com.chengyinhub.business.service.impl.AuditTaskServiceImpl;
import com.chengyinhub.business.service.impl.PricingServiceImpl;
import com.chengyinhub.business.service.impl.TopicCommercialReviewServiceImpl;
import com.chengyinhub.business.service.impl.TopicLifecycleServiceImpl;
import com.chengyinhub.business.service.impl.TopicPublicationService;
import com.chengyinhub.business.service.impl.TopicSaleFinalizationServiceImpl;
import com.chengyinhub.business.service.impl.TrustedPublisherServiceImpl;
import com.chengyinhub.business.service.support.CommercialReviewStatusSourceImpl;
import com.chengyinhub.business.service.support.CommercialTopicPolicy;
import com.chengyinhub.business.service.support.CoopOrderLineupSource;
import com.chengyinhub.business.service.support.MerchantPublishedTopicTransferGate;
import com.chengyinhub.business.service.support.PendingRecruitWorkflowTerminator;
import com.chengyinhub.business.service.support.SaleAvailabilityPolicy;
import com.chengyinhub.business.service.support.TopicSaleCanonicalBuilder;
import com.chengyinhub.business.service.support.TrustedPublisherList;
import com.chengyinhub.business.mapper.TopicSaleSnapshotMapper;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.builder.xml.XMLMapperEntityResolver;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.parsing.XPathParser;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 可信发布者真库验收:真 MySQL 8 + 生产 mapper XML + 生产服务(立项/开售审核、生命周期、锁价、开售终检、通行证覆盖)。
 *
 * <p>每个「请求步骤」按控制器的真实切分各开一个事务(TransactionTemplate):
 * 发布 = submitPublishedProjectReview 那一步(建立项审核单);可信步骤 = afterPublish;
 * 确认终价 = confirmPrice 一个事务 + submitSaleReviewIfReady 一个事务 + afterPriceConfirm 一个事务。
 * 发布事务里的内容闸、额度、路线快照等不在本 IT 范围(代码未改动);Mockito 只替非存储边界
 * (费率规则读取、合作阵容、转让闸、待招募终结、canonical 构建、开售后押金提醒)。
 * 会员号与主题号全是合成值;一类一库,跑完删库。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class TrustedPublisherSaleMySqlIT {
    private static final String SUITE = "trusted_publisher_sale";
    private static final long OWNER = 7401L, OTHER = 7402L, TOPIC = 9401L, TOPIC_B = 9402L, PLAYER = 7501L,
            OWN_CLUB = 8401L;

    private static final Map<String, List<String>> MIGRATIONS = new LinkedHashMap<>();
    static {
        MIGRATIONS.put("cms_topic", List.of(
                "migration_20260815_tandianri_roam_referral.sql",
                "migration_20260820_new_city_setup_plan.sql",
                "migration_20260821_topic_beta_zone.sql",
                "migration_20260821_topic_team_config.sql",
                "migration_circle_theme_batch2_20260821.sql",
                "migration_circle_theme_primary_schema_20260821.sql",
                "migration_20260823_game_session_runtime.sql",
                "migration_20260823_topic_route_graph.sql",
                "migration_20260823_topic_route_published_snapshot.sql",
                "migration_club_topic_display_settings_20260906.sql",
                "migration_topic_journey_rules_20260916.sql",
                "migration_topic_journey_story_20260916.sql",
                "migration_theme_runtime_20261004.sql",
                "migration_audit_level_20261020.sql",
                "migration_content_safety_hold_20261020.sql",
                "migration_o14_cms_topic_city_code_20261022.sql",
                "migration_topic_location_contract_20261107.sql"));
        MIGRATIONS.put("cms_topic_chapter", List.of(
                "migration_20260820_new_city_setup_plan.sql",
                "migration_20260820_questo_puzzle_atmosphere.sql",
                "migration_circle_theme_batch2_20260821.sql",
                "migration_x10_chapter_audio_20260905.sql",
                "migration_topic_chapter_finish_time_20260910.sql",
                "migration_20261105_chapter_video.sql",
                "migration_20261112_chapter_reward.sql"));
        MIGRATIONS.put("merchant_chapter_offer", List.of(
                "migration_20261003_merchant_offer_withdrawal_columns.sql",
                "migration_20261118_chapter_offer_author_self_supply.sql",
                "migration_club_direct_merchant_receivable_20261004.sql",
                "migration_20261118_family_ticket.sql"));
    }

    private DriverManagerDataSource source;
    private JdbcTemplate db;
    private SqlSessionTemplate sql;
    private TransactionTemplate tx;
    private PlatformPassMapper passMapper;

    private java.util.TimeZone originalZone;

    @BeforeAll
    void createSchema() throws Exception {
        // 连接串是 serverTimezone=GMT+8(与生产一致);通行证读回的 LocalDateTime 按 JVM 默认时区换算,
        // 容器 JVM 是 UTC 时会把刚开售的时刻读成 8 小时后。本类运行期间按生产口径固定为 GMT+8,结束后还原。
        originalZone = java.util.TimeZone.getDefault();
        java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("GMT+8"));
        assertFalse(ForbiddenDbHosts.isForbidden(MybatisItDatabase.host(), System.getenv()),
                "IT 只许连本地/CI 专用库,禁止连生产库主机");
        source = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(source);
        assertEquals(MybatisItDatabase.databaseName(SUITE), db.queryForObject("select database()", String.class));
        assertTrue(db.queryForObject("select version()", String.class).startsWith("8."), "须 MySQL 8");
        P0AcceptanceSchema.baseTables(db, "cms_topic", "cms_topic_chapter", "merchant_chapter_offer", "oms_ticket",
                "audit_task", "audit_record", "coop_invite", "coop_club_apply", "coop_order", "product_role", "club",
                "cms_registration", "sys_job", "cms_activity", "club_leader");
        for (Map.Entry<String, List<String>> table : MIGRATIONS.entrySet()) {
            for (String migration : table.getValue()) {
                String script = new String(Files.readAllBytes(P0AcceptanceSchema.repoRoot()
                        .resolve("chengyinhub-admin/sql").resolve(migration)), StandardCharsets.UTF_8);
                for (String alter : FreeExploreNodeSupplyMySqlIT.alterStatements(script, table.getKey())) db.execute(alter);
            }
        }
        // 其余表:按文件名顺序套用仓库 migration 里对它们的 ALTER(已存在的列/索引跳过),让快照跟上 mapper。
        try (java.util.stream.Stream<java.nio.file.Path> files = Files.list(
                P0AcceptanceSchema.repoRoot().resolve("chengyinhub-admin/sql"))) {
            List<java.nio.file.Path> sorted = files.filter(f -> f.getFileName().toString().startsWith("migration_")
                    && f.getFileName().toString().endsWith(".sql")).sorted().toList();
            for (String table : List.of("oms_ticket", "cms_activity", "coop_invite", "coop_club_apply", "coop_order",
                    "audit_record", "product_role", "club", "club_leader")) {
                for (java.nio.file.Path file : sorted) {
                    String script = new String(Files.readAllBytes(file), StandardCharsets.UTF_8);
                    for (String alter : FreeExploreNodeSupplyMySqlIT.alterStatements(script, table)) {
                        try { db.execute(alter); } catch (RuntimeException alreadyThere) { /* 列/索引已存在 */ }
                    }
                }
            }
        }
        try { db.execute("ALTER TABLE coop_invite ADD COLUMN supply_station_id BIGINT NULL"); } catch (RuntimeException exists) { }
        P0AcceptanceSchema.migrations(source, "migration_20261029_topic_cancellation_receipt.sql",
                "migration_audit_report_lane_20261020.sql",
                "migration_20261110_platform_pass.sql", "migration_20261113_platform_pass_hardening.sql");

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setConfigLocation(new ClassPathResource("mybatis/mybatis-config.xml"));
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain,com.chengyinhub.system.domain");
        List<Resource> xml = new ArrayList<>();
        for (String name : List.of("CmsTopicMapper", "CmsTopicChapterMapper", "CmsTopicNodeMapper",
                "MerchantChapterOfferMapper", "OmsTicketMapper", "AuditTaskMapper", "AuditRecordMapper",
                "CoopInviteMapper", "CoopClubApplyMapper", "CoopOrderMapper", "ClubMapper", "ClubLeaderMapper")) {
            xml.add(new ClassPathResource("mapper/business/" + name + ".xml"));
        }
        factory.setMapperLocations(xml.toArray(new Resource[0]));
        sql = new SqlSessionTemplate(factory.getObject());
        tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        passMapper = passMapper(source);
    }

    @AfterAll
    void dropSchema() {
        if (originalZone != null) java.util.TimeZone.setDefault(originalZone);
        if (db != null) P0AcceptanceSchema.drop(db, SUITE);
    }

    @BeforeEach
    void seed() {
        for (String t : List.of("cms_topic", "oms_ticket", "audit_task", "audit_record", "product_role",
                "platform_pass_membership", "platform_pass_order")) {
            db.update("delete from " + t);
        }
        db.update("delete from club");
        db.update("delete from club_leader");
        // 发布者本人名下的俱乐部(本人是在任主理人):finalizeForSale 的 P-01 主办方判定认它,规则 2 不算「他方俱乐部」。
        db.update("insert into club(id,member_id,name,status,del_flag) values(?,?,'发布者自己的俱乐部',1,0)", OWN_CLUB, OWNER);
        db.update("insert into club_leader(id,member_id,status,del_flag) values(1,?,1,0)", OWNER);
        route(TOPIC, OWNER);
        route(TOPIC_B, OWNER);
        // 玩家的有效通行证(订单已付 + 有效期段),供覆盖判定读。
        db.update("insert into platform_pass_order(id,order_no,member_id,request_id,request_fingerprint,plan_id,plan_code,"
                + "price_fen,valid_days,channel,status,paid_time) values(1,'IT-PASS-1',?,'it-pass-1',repeat('0',64),1,'YEAR',"
                + "19900,365,'XPAY',1,now())", PLAYER);
        db.update("insert into platform_pass_membership(member_id,order_id,valid_from,valid_to,status)"
                + " values(?,1,date_sub(now(),interval 1 day),date_add(now(),interval 300 day),1)", PLAYER);
    }

    /** 作者刚发布的收费自玩城市定向:已公开(简易版免审直发)、没有商家/俱乐部/招募/活动票。 */
    private void route(long id, long owner) {
        db.update("insert into cms_topic(id,member_id,name,img_url,product_type,self_play,self_play_price,lifecycle,status,"
                + "user_status,check_status,is_draft,del_flag,is_template,publish_mode,merchant_status,club_id,start_date,end_date,sale_end_at,"
                + "create_time) values(?,?,?,'https://example.invalid/c.jpg',1,1,29.00,0,1,1,1,0,0,0,'simple',0," + OWN_CLUB + ","
                + "date_add(curdate(),interval 1 day),date_add(curdate(),interval 30 day),"
                + "date_add(curdate(),interval 29 day),now())", id, owner, "城市定向" + id);
        db.update("insert into product_role(topic_id,slot,entity_type,entity_id,status) values (?,'CONTENT','CLUB',?,1)",
                id, OWN_CLUB);
    }

    // ===================================================================== flows

    @Test
    void oneCallListedOwnerPublishesAndTheRouteIsOnSaleWithoutAPriceStep() {
        Wiring w = new Wiring(OWNER + "");
        ITrustedPublisherService.Outcome out = publish(w, TOPIC, OWNER);
        assertTrue(out.isApproved(), "发布一次即开售");
        assertEquals(TopicLifecycleState.SELLING.getCode(), lifecycle(TOPIC));
        assertNotNull(db.queryForObject("select selling_started_at from cms_topic where id=?", Date.class, TOPIC));
        assertEquals(1, trustedRecords(TOPIC, "TOPIC_PROJECT_REVIEW"));
        assertEquals(1, trustedRecords(TOPIC, "TOPIC_SALE_REVIEW"), "开售审核单由立项通过自动提交,再由同一入口通过");
        assertEquals(2, db.queryForObject("select count(*) from audit_record r join audit_task t on t.id=r.task_id"
                + " where t.biz_id=? and r.reason_code='TRUSTED_PUBLISHER' and r.operator_id=?", Integer.class, TOPIC, OWNER));
        // 与人工路径相同:没人确认终价 ⇒ 费率快照为空(通行证可开,单买自玩票由收款闸拒绝,本 PR 不改)。
        assertNull(db.queryForObject("select fee_platform_rate from cms_topic where id=?", BigDecimal.class, TOPIC));
        assertCoveredAndSellable(w, TOPIC);

        // 同一发布请求重发:没有待审单可处理,不产生第二张审核单或第二条记录。
        assertFalse(step(() -> w.trusted.afterPublish(TOPIC, OWNER)).isApproved());
        assertTrue(w.trusted.approvedByTrustedPublisher(TOPIC, OWNER, "TOPIC_PROJECT_REVIEW"), "重放据此回同样的回执");
        assertEquals(2, db.queryForObject("select count(*) from audit_task where biz_id=?"
                + " and biz_type in ('TOPIC_PROJECT_REVIEW','TOPIC_SALE_REVIEW')", Integer.class, TOPIC));
        assertEquals(2, db.queryForObject("select count(*) from audit_record where reason_code='TRUSTED_PUBLISHER'", Integer.class));
    }

    @Test
    void confirmPathSaleReviewFromPricingConfirmUsesTheSameEntry() {
        // 立项是名单生效前人工通过的;之后作者确认终价,/pricing/confirm 提交(刷新)的开售单走同一个自动入口。
        handFlow(new Wiring(""), TOPIC);
        handApprove(new Wiring(""), TOPIC, "TOPIC_PROJECT_REVIEW");
        assertEquals(TopicLifecycleState.PRICING.getCode(), lifecycle(TOPIC));
        Wiring w = new Wiring(OWNER + "");
        assertTrue(confirm(w, TOPIC, OWNER, "29.00").isApproved());
        assertEquals(TopicLifecycleState.SELLING.getCode(), lifecycle(TOPIC));
        assertNotNull(db.queryForObject("select fee_platform_rate from cms_topic where id=?", BigDecimal.class, TOPIC),
                "确认终价路径照常冻结费率");
        assertEquals(0, trustedRecords(TOPIC, "TOPIC_PROJECT_REVIEW"), "人工通过的立项不改写");
        assertEquals(1, trustedRecords(TOPIC, "TOPIC_SALE_REVIEW"));
        assertCoveredAndSellable(w, TOPIC);
        assertTrue(w.trusted.isTrustedSaleReplay(TOPIC, OWNER, new BigDecimal("29.00")));
        assertFalse(w.trusted.isTrustedSaleReplay(TOPIC, OWNER, new BigDecimal("39.00")));
    }

    private void assertCoveredAndSellable(Wiring w, long topicId) {
        // selling_started_at 是秒精度 DATETIME,MySQL 对毫秒四舍五入 ⇒ 开售后同一秒内可能读成「尚未开售」(既有行为,
        // 与本功能无关);这里按开售后 1 秒判定。
        Date afterOpen = new Date(System.currentTimeMillis() + 1000L);
        assertNotNull(w.pass.coverage(PLAYER, topicId, afterOpen), "平台通行证能打开它");
        assertNull(SaleAvailabilityPolicy.sellableBlockReason(w.topicMapper.selectCmsTopicById(topicId), null, afterOpen),
                "自玩下单的售卖闸放行");
    }

    @Test
    void memberNotOnTheListEndsInTheHandReviewExactlyLikeToday() {
        Map<String, Object> listed = handFlow(new Wiring(OTHER + ""), TOPIC);
        Map<String, Object> empty = handFlow(new Wiring(""), TOPIC_B);
        assertEquals(TopicLifecycleState.PENDING_REVIEW.getCode(), listed.get("lifecycle"));
        assertEquals(listed, empty, "名单外 = 空名单 = 今天的结果");
    }

    @Test
    void emptyListGivesTodaysResultAndTheHandApprovalStillWorks() {
        Wiring w = new Wiring("");
        Map<String, Object> state = handFlow(w, TOPIC);
        assertEquals(TopicLifecycleState.PENDING_REVIEW.getCode(), state.get("lifecycle"));
        assertEquals(1L, ((Number) state.get("pendingProject")).longValue());
        assertEquals(0L, ((Number) state.get("trusted")).longValue());
        // 今天的人工路径仍然可走:后台通过立项 → PRICING,确认终价 → 开售审核待审(不开售)。
        handApprove(w, TOPIC, "TOPIC_PROJECT_REVIEW");
        assertEquals(TopicLifecycleState.PRICING.getCode(), lifecycle(TOPIC));
        assertFalse(confirm(w, TOPIC, OWNER, "29.00").isApproved());
        assertEquals(TopicLifecycleState.PRICING.getCode(), lifecycle(TOPIC));
        assertEquals(1, db.queryForObject("select count(*) from audit_task where biz_id=? and biz_type='TOPIC_SALE_REVIEW'"
                + " and status=0", Integer.class, TOPIC));
        handApprove(w, TOPIC, "TOPIC_SALE_REVIEW");
        assertEquals(TopicLifecycleState.SELLING.getCode(), lifecycle(TOPIC));
    }

    @Test
    void ownerCheckMattersEvenForAListedEmployee() {
        // 名单里有员工也没用:主题归店主(OWNER),员工(OTHER)代办 ⇒ 人工。
        Wiring w = new Wiring(OTHER + "");
        step(() -> { w.publication.submitPublishedProjectReview(TOPIC, OWNER, null); return null; });
        assertFalse(step(() -> w.trusted.afterPublish(TOPIC, OTHER)).isApproved());
        assertEquals(TopicLifecycleState.PENDING_REVIEW.getCode(), lifecycle(TOPIC));
    }

    @Test
    void aRefusedSaleStepRollsBackTheWholeOneCallStepAndLeavesTheHandReviewOpen() {
        Wiring w = new Wiring(OWNER + "");
        step(() -> { w.publication.submitPublishedProjectReview(TOPIC, OWNER, null); return null; });
        // 售止已过 ⇒ 开售终检拒绝;立项通过与开售一起回滚,主题停在立项待审,立项单留给后台。
        db.update("update cms_topic set sale_end_at=date_sub(now(),interval 1 day) where id=?", TOPIC);
        boolean failed = false;
        try { step(() -> w.trusted.afterPublish(TOPIC, OWNER)); } catch (RuntimeException e) { failed = true; }
        assertTrue(failed, "被拒必须抛出,由发布入口记日志后回到人工");
        assertEquals(TopicLifecycleState.PENDING_REVIEW.getCode(), lifecycle(TOPIC));
        assertEquals(1, db.queryForObject("select count(*) from audit_task where biz_id=? and biz_type='TOPIC_PROJECT_REVIEW'"
                + " and status=0", Integer.class, TOPIC), "立项审核单仍待审,人工流程照常可走");
        assertEquals(0, db.queryForObject("select count(*) from audit_task where biz_id=? and biz_type='TOPIC_SALE_REVIEW'",
                Integer.class, TOPIC), "没有半截的开售审核单");
        assertEquals(0, db.queryForObject("select count(*) from audit_record where reason_code='TRUSTED_PUBLISHER'",
                Integer.class), "没有半截的通过记录");
    }

    @Test
    void twoPublishCallsAtTheSameTimeCreateOneSale() throws Exception {
        Wiring w = new Wiring(OWNER + "");
        step(() -> { w.publication.submitPublishedProjectReview(TOPIC, OWNER, null); return null; });
        List<Boolean> runs = race(() -> step(() -> w.trusted.afterPublish(TOPIC, OWNER)).isApproved());
        assertEquals(1, runs.stream().filter(Boolean::booleanValue).count(), "只开售一次");
        assertEquals(TopicLifecycleState.SELLING.getCode(), lifecycle(TOPIC));
        assertEquals(1, trustedRecords(TOPIC, "TOPIC_PROJECT_REVIEW"));
        assertEquals(1, trustedRecords(TOPIC, "TOPIC_SALE_REVIEW"));
        assertEquals(1, db.queryForObject("select count(*) from audit_task where biz_id=? and biz_type='TOPIC_SALE_REVIEW'",
                Integer.class, TOPIC), "只有一张开售审核单");
    }

    @Test
    void twoConfirmCallsAtTheSameTimeCreateOneSale() throws Exception {
        handFlow(new Wiring(""), TOPIC);
        handApprove(new Wiring(""), TOPIC, "TOPIC_PROJECT_REVIEW");
        Wiring w = new Wiring(OWNER + "");
        step(() -> w.pricing.confirmPrice(TOPIC, null, new BigDecimal("29.00"), null, null, null));
        List<Boolean> sales = race(() -> {
            step(() -> w.commercial.submitSaleReviewIfReady(TOPIC, OWNER));
            return step(() -> w.trusted.afterPriceConfirm(TOPIC, OWNER)).isApproved();
        });
        assertEquals(1, sales.stream().filter(Boolean::booleanValue).count(), "开售只发生一次");
        assertEquals(TopicLifecycleState.SELLING.getCode(), lifecycle(TOPIC));
        assertEquals(1, trustedRecords(TOPIC, "TOPIC_SALE_REVIEW"));
        assertEquals(1, db.queryForObject("select count(*) from audit_task where biz_id=? and biz_type='TOPIC_SALE_REVIEW'",
                Integer.class, TOPIC), "只有一张开售审核单");
    }

    // ===================================================================== helpers

    private ITrustedPublisherService.Outcome publish(Wiring w, long topicId, long actor) {
        step(() -> { w.publication.submitPublishedProjectReview(topicId, OWNER, null); return null; });
        return step(() -> w.trusted.afterPublish(topicId, actor));
    }

    private ITrustedPublisherService.Outcome confirm(Wiring w, long topicId, long actor, String selfPrice) {
        step(() -> w.pricing.confirmPrice(topicId, null, new BigDecimal(selfPrice), null, null, null));
        step(() -> w.commercial.submitSaleReviewIfReady(topicId, OWNER));
        return step(() -> w.trusted.afterPriceConfirm(topicId, actor));
    }

    private Map<String, Object> handFlow(Wiring w, long topicId) {
        publish(w, topicId, OWNER);
        Map<String, Object> state = new LinkedHashMap<>();
        state.put("lifecycle", lifecycle(topicId));
        state.put("pendingProject", db.queryForObject("select count(*) from audit_task where biz_id=?"
                + " and biz_type='TOPIC_PROJECT_REVIEW' and status=0", Long.class, topicId));
        state.put("trusted", db.queryForObject("select count(*) from audit_record where reason_code='TRUSTED_PUBLISHER'",
                Long.class));
        return state;
    }

    /** 后台人工通过所走的同一段生命周期后果(applyCommercialReviewLifecycle),由运营账号 1 执行。 */
    private void handApprove(Wiring w, long topicId, String bizType) {
        Long taskId = db.queryForObject("select id from audit_task where biz_id=? and biz_type=? and status=0",
                Long.class, topicId, bizType);
        step(() -> {
            com.chengyinhub.business.domain.AuditTask task = w.auditTaskMapper.selectAuditTaskByIdForUpdate(taskId);
            assertEquals(1, w.auditTaskMapper.updateAuditTaskReviewCas(taskId, 0, 1, 1L, task.getVersion(), new Date()));
            ReflectionTestUtils.invokeMethod(w.audit, "applyCommercialReviewLifecycle", task, 1);
            return null;
        });
    }

    private <T> T step(Supplier<T> body) {
        return tx.execute(status -> body.get());
    }

    private static List<Boolean> race(Callable<Boolean> body) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<Boolean>> runs = new ArrayList<>();
            for (int i = 0; i < 2; i++) {
                runs.add(pool.submit(() -> { start.await(); try { return body.call(); } catch (RuntimeException e) { return false; } }));
            }
            start.countDown();
            List<Boolean> out = new ArrayList<>();
            for (Future<Boolean> f : runs) out.add(f.get());
            return out;
        } finally {
            pool.shutdownNow();
        }
    }

    private int lifecycle(long topicId) {
        return db.queryForObject("select cast(lifecycle as signed) from cms_topic where id=?", Integer.class, topicId);
    }

    private int trustedRecords(long topicId, String bizType) {
        return db.queryForObject("select count(*) from audit_record r join audit_task t on t.id=r.task_id"
                + " where t.biz_id=? and t.biz_type=? and r.reason_code='TRUSTED_PUBLISHER'", Integer.class, topicId, bizType);
    }

    private PlatformPassMapper passMapper(DriverManagerDataSource ds) throws Exception {
        Configuration config = new Configuration();
        fragment(config, "CmsTopicMapper", "primaryCirclePublicGate");
        fragment(config, "PublicContentCatalogMapper", "catalogPublicGate");
        String resource = "mapper/business/PlatformPassMapper.xml";
        try (InputStream in = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(in, config, resource, config.getSqlFragments()).parse();
        }
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(ds);
        factory.setConfiguration(config);
        return new SqlSessionTemplate(factory.getObject()).getMapper(PlatformPassMapper.class);
    }

    private static void fragment(Configuration config, String mapper, String id) throws Exception {
        try (InputStream in = Resources.getResourceAsStream("mapper/business/" + mapper + ".xml")) {
            XPathParser parser = new XPathParser(in, true, null, new XMLMapperEntityResolver());
            config.getSqlFragments().put("com.chengyinhub.business.mapper." + mapper + "." + id,
                    parser.evalNode("/mapper/sql[@id='" + id + "']"));
        }
    }

    /** 生产服务按 Spring 的依赖关系手工装配;每个 Wiring 一份名单。 */
    private final class Wiring {
        final CmsTopicMapper topicMapper = sql.getMapper(CmsTopicMapper.class);
        final AuditTaskMapper auditTaskMapper = sql.getMapper(AuditTaskMapper.class);
        final AuditTaskServiceImpl audit = new AuditTaskServiceImpl();
        final TopicCommercialReviewServiceImpl commercial;
        final TopicPublicationService publication = new TopicPublicationService();
        final PricingServiceImpl pricing = new PricingServiceImpl();
        final TrustedPublisherServiceImpl trusted;
        final PlatformPassService pass;

        @SuppressWarnings("unchecked")
        Wiring(String list) {
            OmsTicketMapper tickets = sql.getMapper(OmsTicketMapper.class);
            CmsTopicChapterMapper chapters = sql.getMapper(CmsTopicChapterMapper.class);
            MerchantChapterOfferMapper offers = sql.getMapper(MerchantChapterOfferMapper.class);
            CoopOrderMapper orders = sql.getMapper(CoopOrderMapper.class);
            CommercialTopicPolicy policy = new CommercialTopicPolicy(tickets, chapters, offers, topicMapper);
            CommercialReviewStatusSourceImpl reviewStatus = new CommercialReviewStatusSourceImpl(auditTaskMapper, topicMapper, policy);
            TopicLifecycleServiceImpl lifecycle = new TopicLifecycleServiceImpl(topicMapper, policy, reviewStatus);
            MerchantPublishedTopicTransferGate transferGate = mock(MerchantPublishedTopicTransferGate.class);
            commercial = new TopicCommercialReviewServiceImpl(topicMapper, lifecycle, audit, policy, transferGate,
                    mock(TopicSaleSnapshotMapper.class), mock(TopicSaleCanonicalBuilder.class));

            CoopOrderLineupSource lineup = mock(CoopOrderLineupSource.class);
            when(lineup.readEffectiveLineup(anyLong())).thenReturn(
                    new CoopOrderLineupSource.ReadResult(new ArrayList<>(), new ArrayList<>()));
            ObjectProvider<PendingRecruitWorkflowTerminator> terminator = mock(ObjectProvider.class);
            when(terminator.getIfAvailable()).thenReturn(mock(PendingRecruitWorkflowTerminator.class));
            TopicSaleFinalizationServiceImpl finalization = new TopicSaleFinalizationServiceImpl(topicMapper, tickets,
                    chapters, offers, lineup, terminator, policy, reviewStatus, transferGate);
            ClubMapper clubs = sql.getMapper(ClubMapper.class);
            ClubLeaderMapper leaders = sql.getMapper(ClubLeaderMapper.class);
            ReflectionTestUtils.setField(finalization, "clubMapper", clubs);
            ReflectionTestUtils.setField(finalization, "clubLeaderMapper", leaders);

            ReflectionTestUtils.setField(audit, "auditTaskMapper", auditTaskMapper);
            ReflectionTestUtils.setField(audit, "auditRecordMapper", sql.getMapper(AuditRecordMapper.class));
            ReflectionTestUtils.setField(audit, "cmsTopicMapper", topicMapper);
            ReflectionTestUtils.setField(audit, "topicLifecycleService", lifecycle);
            ReflectionTestUtils.setField(audit, "topicSaleFinalizationService", finalization);
            ObjectProvider<ITopicCommercialReviewService> commercialProvider = mock(ObjectProvider.class);
            when(commercialProvider.getObject()).thenReturn(commercial);
            ReflectionTestUtils.setField(audit, "commercialReviewServiceProvider", commercialProvider);
            ObjectProvider<ICoopInviteService> invites = mock(ObjectProvider.class);
            when(invites.getObject()).thenReturn(mock(ICoopInviteService.class));
            ReflectionTestUtils.setField(audit, "coopInviteServiceProvider", invites);

            ReflectionTestUtils.setField(publication, "commercialTopicPolicy", policy);
            ReflectionTestUtils.setField(publication, "topicCommercialReviewService", commercial);

            ISettlementRuleService rules = mock(ISettlementRuleService.class);
            SettlementRule rule = new SettlementRule();
            rule.setPlatformCommissionRate(new BigDecimal("0.10"));
            rule.setGuaranteeBaseRate(new BigDecimal("0.30"));
            rule.setGuaranteeStepRate(new BigDecimal("0.05"));
            rule.setGuaranteeMaxMerchant(4);
            when(rules.getActiveRule(anyLong(), anyString())).thenReturn(rule);
            ReflectionTestUtils.setField(pricing, "settlementRuleService", rules);
            ReflectionTestUtils.setField(pricing, "coopOrderMapper", orders);
            ReflectionTestUtils.setField(pricing, "cmsTopicMapper", topicMapper);
            ReflectionTestUtils.setField(pricing, "omsTicketMapper", tickets);
            ReflectionTestUtils.setField(pricing, "offerMapper", offers);
            ReflectionTestUtils.setField(pricing, "coopPerkMapper", mock(com.chengyinhub.business.mapper.CoopPerkMapper.class));
            ReflectionTestUtils.setField(pricing, "pricingReferenceMapper",
                    mock(com.chengyinhub.business.mapper.PricingReferenceMapper.class));

            trusted = new TrustedPublisherServiceImpl(new TrustedPublisherList(list), topicMapper, auditTaskMapper,
                    sql.getMapper(CoopInviteMapper.class), sql.getMapper(CoopClubApplyMapper.class), orders, policy, audit, clubs, leaders);

            PlatformPassProperties props = new PlatformPassProperties();
            props.setEnabled(true);
            pass = new PlatformPassService(passMapper, props, (DataSourceTransactionManager) tx.getTransactionManager());
        }
    }
}
