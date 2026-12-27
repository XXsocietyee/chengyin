package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.ContentDraft;
import com.chengyinhub.business.domain.dto.ContentDraftCommand;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.ContentDraftMapper;
import com.chengyinhub.business.mapper.RedemptionMapper;
import com.chengyinhub.business.service.IContentDraftService;
import com.chengyinhub.business.service.impl.ContentDraftServiceImpl;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * AC1 · P0 越权(跨账号)故障卡的后端半边:用户 B 拿着用户 A 的订单/票/草稿 id,
 * 在真 MySQL 上走生产 mapper XML 与 {@link ContentDraftServiceImpl} 真事务代理,读不到也写不动,
 * 且 A 的行逐列不变。
 *
 * <p>订单详情 / 活动删改 / 俱乐部写接口的归属校验在 Controller 层({@code OwnershipUtils.notOwner}),
 * 由既有 Mockito 与 {@code ClubRoleHttpMySqlIT} 覆盖;这里只证明"SQL 自身按 owner 收口"的那部分。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class P0CrossAccountMySqlIT {
    private static final String SUITE = "p0_cross_account";
    private static final long A = 4101L;
    private static final long B = 4102L;

    private JdbcTemplate db;
    private IContentDraftService drafts;
    private CmsRegistrationMapper registrations;
    private RedemptionMapper redemptions;

    @BeforeAll
    void setUp() throws Exception {
        DriverManagerDataSource dataSource = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(dataSource);
        P0AcceptanceSchema.baseTables(db, "cms_registration", "redemption", "cms_activity", "cms_topic",
                "player_node_progress");
        P0AcceptanceSchema.createTableFromMigration(db, "migration_20260823_topic_route_graph.sql");
        P0AcceptanceSchema.migrations(dataSource, "migration_20260930_registration_first_successful_scan.sql");
        P0AcceptanceSchema.createTableFromMigration(db, "migration_content_draft_im_poll_20260828.sql");
        SqlSessionTemplate sql = P0AcceptanceSchema.sql(dataSource,
                "ContentDraftMapper", "CmsRegistrationMapper", "RedemptionMapper");
        registrations = sql.getMapper(CmsRegistrationMapper.class);
        redemptions = sql.getMapper(RedemptionMapper.class);
        ContentDraftServiceImpl target = new ContentDraftServiceImpl();
        ReflectionTestUtils.setField(target, "draftMapper", sql.getMapper(ContentDraftMapper.class));
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.setInterfaces(IContentDraftService.class);
        proxy.addAdvice(new TransactionInterceptor(new DataSourceTransactionManager(dataSource),
                new AnnotationTransactionAttributeSource()));
        drafts = (IContentDraftService) proxy.getProxy();
    }

    @BeforeEach
    void clear() {
        for (String table : new String[] {"content_draft", "cms_registration", "redemption", "cms_activity", "cms_topic",
                "player_node_progress", "topic_route_session"}) {
            db.update("delete from " + table);
        }
    }

    @AfterAll
    void dropSchema() {
        if (db != null) {
            P0AcceptanceSchema.drop(db, SUITE);
        }
    }

    @Test
    void userBCannotRestoreListEditDeleteOrPublishUserADraft() {
        ContentDraft draft = drafts.save(A, command(null, 0L, "{\"title\":\"A 的草稿\"}"));
        String before = row("content_draft", draft.getId());

        assertStatus(404, () -> drafts.restore(B, draft.getId()));
        assertTrue(drafts.list(B, null).isEmpty(), "B 的草稿列表不得出现 A 的草稿");
        assertStatus(409, () -> drafts.save(B, command(draft.getId(), 1L, "{\"title\":\"B 篡改\"}")));
        assertStatus(409, () -> drafts.delete(B, command(draft.getId(), 1L, null)));
        ContentDraftCommand publish = command(draft.getId(), 1L, null);
        publish.setPublishedResourceId(1L);
        assertStatus(404, () -> drafts.publish(B, publish));
        assertEquals(before, row("content_draft", draft.getId()), "A 的草稿一列都不能被 B 改动");

        // A 也不能把草稿发布成 B 名下的活动(资源归属同样在 SQL 内收口)。
        db.update("insert into cms_activity(id,member_id,del_flag) values (9201,?,0)", B);
        ContentDraftCommand foreign = command(draft.getId(), 1L, null);
        foreign.setPublishedResourceId(9201L);
        assertStatus(403, () -> drafts.publish(A, foreign));
        assertEquals(before, row("content_draft", draft.getId()));

        // 正控:A 本人仍可恢复、编辑。
        assertEquals(draft.getId(), drafts.restore(A, draft.getId()).getId());
        assertEquals(2L, drafts.save(A, command(draft.getId(), 1L, "{\"title\":\"A 改\"}")).getVersion());
    }

    @Test
    void userBCannotListPayCancelOrScanUserAOrderAndTicket() {
        order(5001L, A, 0, 1);   // A 的待支付单
        order(5002L, A, 2, 2);   // A 的已付票
        order(5003L, B, 2, 2);   // B 自己的票
        String before = row("cms_registration", 5001L) + row("cms_registration", 5002L);

        CmsRegistration filter = new CmsRegistration();
        filter.setMemberId(B);
        List<CmsRegistration> mine = registrations.selectCmsRegistrationList(filter);
        assertEquals(List.of(5003L), mine.stream().map(CmsRegistration::getId).toList(), "B 的订单列表只含 B 的单");

        assertEquals(0, registrations.claimPaymentProcessing(5001L, B, new Date()), "B 不能替 A 的单发起支付");
        assertEquals(0, registrations.cancelUnpaidIfActive(5001L, B, "member:" + B), "B 不能取消 A 的单");
        assertEquals(0, registrations.markFirstSuccessfulScan(5002L, B, 1L, 501L, new Date()),
                "B 不能以 A 的票记首次扫码");
        assertEquals(before, row("cms_registration", 5001L) + row("cms_registration", 5002L),
                "A 的订单与票逐列不变");

        // 正控:同样的 SQL 由本人执行才生效。
        assertEquals(1, registrations.claimPaymentProcessing(5001L, A, new Date()));
        assertEquals(1, registrations.markFirstSuccessfulScan(5002L, A, 1L, 501L, new Date()));
    }

    @Test
    void merchantBCannotReadMerchantARedemptionRecord() {
        order(5101L, A, 2, 2);
        db.update("insert into redemption(id,registration_id,chapter_id,topic_id,merchant_id,operator_id,status,"
                + "idempotency_key,create_time) values (6101,5101,null,501,8001,8001,'ACTIVE','redeem:5101:ORDER:8001',now())");
        assertNull(redemptions.selectByMerchantAndId(8002L, 6101L), "商家 B 不能按 id 读商家 A 的核销流水");
        assertTrue(redemptions.selectByMerchant(8002L).isEmpty(), "商家 B 的核销列表不得出现 A 的流水");
        assertEquals(6101L, redemptions.selectByMerchantAndId(8001L, 6101L).getId(), "正控:本商家可读");
    }

    /** 自玩通行证一键开局:只认本人、本单付款后的自玩局 / 节点进度;B 的局、付款前的旧局、活动票都不算。 */
    @Test
    void selfPlayPassStartedAtOnlyCountsTheMembersRunsAfterThisPassWasPaid() {
        pass(5201L, A, 701L, "2026-12-01 10:00:00");   // 一键开局:有局,无扫码
        session(1, A, 701L, "2026-12-01 10:05:00");
        pass(5202L, A, 702L, "2026-12-01 10:00:00");   // 无局,有节点进度
        progress(1, A, 702L, 11L, "2026-12-01 11:00:00");
        progress(2, A, 702L, 12L, "2026-12-01 11:30:00");
        pass(5203L, A, 703L, "2026-12-01 10:00:00");   // 什么都没有;B 在同主题的局不算
        session(2, B, 703L, "2026-12-01 10:30:00");
        pass(5204L, A, 704L, "2026-12-20 09:00:00");   // 新单;同主题只有上一张通行证时开的旧局与旧进度
        session(3, A, 704L, "2026-11-01 08:00:00");
        progress(3, A, 704L, 13L, "2026-11-01 08:10:00");
        order(5205L, A, 2, 2);                          // 带票单(purchase_kind 空)不回填
        db.update("insert into cms_registration(id,registration_no,owner_type,owner_id,ticket_id,ticket_price,member_id,"
                + "original_amount,total_amount,payable_amount,payment_status,registration_status,pay_expire_time,"
                + "purchase_kind,payment_time,create_time) values (5206,'AC1X-5206',2,701,1,'68.00',?,'68.00','68.00',"
                + "'68.00',2,2,'2026-12-02 09:00:00',1,'2026-12-01 09:00:00','2026-12-01 09:00:00')", A);  // 活动票

        Map<Long, Date> started = new HashMap<>();
        for (CmsRegistration fact : registrations.selectPlayStartedAt(A,
                List.of(5201L, 5202L, 5203L, 5204L, 5205L, 5206L))) {
            started.put(fact.getId(), fact.getPlayStartedAt());
        }
        assertEquals(Set.of(5201L, 5202L, 5203L, 5204L), started.keySet(), "只返回本人自玩通行证");
        assertEquals("2026-12-01 10:05:00", wall(started.get(5201L)), "取局的开局时刻");
        assertEquals("2026-12-01 11:00:00", wall(started.get(5202L)), "无局时取第一条节点进度");
        assertNull(started.get(5203L));
        assertNull(started.get(5204L), "本单付款前的旧局不让新单显示已开始");
        assertTrue(registrations.selectPlayStartedAt(B, List.of(5201L)).isEmpty(), "B 读不到 A 的单");
    }

    private void pass(long id, long member, long topic, String paidAt) {
        db.update("insert into cms_registration(id,registration_no,owner_type,owner_id,topic_id,ticket_id,ticket_price,"
                + "member_id,original_amount,total_amount,payable_amount,payment_status,registration_status,pay_expire_time,"
                + "purchase_kind,payment_time,create_time) values (?,?,1,?,?,0,'29.00',?,'29.00','29.00','29.00',2,2,?,2,?,?)",
                id, "AC1P-" + id, topic, topic, member, paidAt, paidAt, paidAt);
    }

    private void session(long id, long member, long topic, String createdAt) {
        db.update("insert into topic_route_session(id,activity_id,topic_id,member_id,play_instance_id,config_version,"
                + "config_snapshot_json,state_json,status,seed,version,create_time,update_time)"
                + " values (?,0,?,?,'default',1,'{}','{}',0,1,0,?,?)", id, topic, member, createdAt, createdAt);
    }

    private void progress(long id, long member, long topic, long node, String createdAt) {
        db.update("insert into player_node_progress(id,member_id,activity_id,topic_id,node_id,status,checkin_time,del_flag,"
                + "create_time) values (?,?,0,?,?,1,?,0,?)", id, member, topic, node, createdAt, createdAt);
    }

    /** 连接串 serverTimezone=GMT+8:按同一时区读回墙上时刻,不依赖 JVM 默认时区。 */
    private static String wall(Date at) {
        if (at == null) return null;
        java.text.SimpleDateFormat format = new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss");
        format.setTimeZone(java.util.TimeZone.getTimeZone("GMT+8"));
        return format.format(at);
    }

    private void order(long id, long member, int paymentStatus, int registrationStatus) {
        db.update("insert into cms_registration(id,registration_no,owner_type,owner_id,ticket_id,ticket_price,member_id,"
                        + "original_amount,total_amount,payable_amount,payment_status,registration_status,pay_expire_time,"
                        + "verification_status,create_time) values (?,?,1,501,1,'68.00',?,'68.00','68.00','68.00',?,?,"
                        + "now()+interval 1 day,0,now())",
                id, "AC1X-" + id, member, paymentStatus, registrationStatus);
    }

    private String row(String table, long id) {
        return db.queryForList("select * from " + table + " where id=?", id).toString();
    }

    private static ContentDraftCommand command(Long id, Long expectedVersion, String payload) {
        ContentDraftCommand command = new ContentDraftCommand();
        command.setId(id);
        command.setBusinessType("ACTIVITY");
        command.setClientDraftKey("ac1-draft-key");
        command.setPayloadJson(payload);
        command.setExpectedVersion(expectedVersion);
        command.setDeviceId("ac1-device");
        return command;
    }

    private static void assertStatus(int code, org.junit.jupiter.api.function.Executable call) {
        ServiceException denied = assertThrows(ServiceException.class, call);
        assertEquals(Integer.valueOf(code), denied.getCode(), denied.getMessage());
    }
}
