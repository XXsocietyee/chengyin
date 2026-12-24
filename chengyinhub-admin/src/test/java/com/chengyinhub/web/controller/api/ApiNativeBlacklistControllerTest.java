package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.ImBlock;
import com.chengyinhub.business.mapper.AuthorWriteReceiptMapper;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.service.support.AuthorWriteReceiptService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.impl.ImServiceImpl;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import com.chengyinhub.framework.web.exception.GlobalExceptionHandler;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.AdditionalAnswers.delegatesTo;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ApiNativeBlacklistControllerTest {
    private static final String ROOT = "/api/native/blacklist/";
    private static final String ID = UUID.randomUUID().toString();
    private static final String BODY = "{\"peer_id\":2,\"expected_block_id\":8,\"request_id\":\"" + ID + "\"}";
    private static final String AUDIT = "X-Audit-Log-Reason";
    private JdbcTemplate jdbc;
    private MockMvc mvc;
    private Long viewer = 1L;
    private IImService service;
    private TransactionTemplate transaction;
    private ImBlockMapper blocks;
    private AuthorWriteReceiptService receipts;

    @BeforeEach void setup() throws Exception {
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000");
        jdbc = new JdbcTemplate(source);
        jdbc.execute("CREATE TABLE app_author_write_receipt (actor_member_id BIGINT, operation VARCHAR(32), request_id VARCHAR(64), request_hash VARCHAR(64), result_json LONGTEXT, PRIMARY KEY(actor_member_id,operation,request_id))");
        jdbc.execute("CREATE TABLE im_block (id BIGINT PRIMARY KEY, member_id BIGINT, blocked_member_id BIGINT, create_time DATETIME, UNIQUE(member_id,blocked_member_id))");
        jdbc.execute("CREATE TABLE ums_member (id BIGINT PRIMARY KEY, nickname VARCHAR(80), del_flag INT, status INT)");
        jdbc.execute("INSERT INTO ums_member VALUES (2,'昵称',0,1),(4,'deleted',1,1)");
        jdbc.execute("INSERT INTO im_block VALUES (8,1,2,now()),(7,2,1,now()),(6,0,1,now()),(5,1,4,now()),(4,1,3,now())");
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliases(ImBlock.class);
        factory.setMapperLocations(new ClassPathResource("mapper/business/ImBlockMapper.xml"),
                new ClassPathResource("mapper/business/AuthorWriteReceiptMapper.xml"));
        SqlSessionTemplate sql = new SqlSessionTemplate(factory.getObject());
        DataSourceTransactionManager manager = new DataSourceTransactionManager(source);
        transaction = new TransactionTemplate(manager);
        receipts = new AuthorWriteReceiptService(sql.getMapper(AuthorWriteReceiptMapper.class), manager);
        blocks = sql.getMapper(ImBlockMapper.class);
        install(blocks);
    }

    private void install(ImBlockMapper mapper) {
        ImServiceImpl target = new ImServiceImpl();
        ReflectionTestUtils.setField(target, "blockMapper", mapper);
        TransactionInterceptor advice = new TransactionInterceptor();
        advice.setTransactionManager(transaction.getTransactionManager());
        advice.setTransactionAttributeSource(new AnnotationTransactionAttributeSource());
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.addAdvice(advice);
        service = (IImService) proxy.getProxy();
        ApiImController controller = new ApiImController() {
            @Override public Long getAppUserId() { return viewer; }
        };
        ReflectionTestUtils.setField(controller, "imService", service);
        ApiAuthorWriteReceiptController receiptController = new ApiAuthorWriteReceiptController(receipts, service) {
            @Override public Long getAppUserId() { return viewer; }
        };
        mvc = MockMvcBuilders.standaloneSetup(controller, receiptController)
                .setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @Test void originalImRoutesAndNewBlacklistRoutesRemainDistinct() throws Exception {
        var handlers = mvc.getDispatcherServlet().getWebApplicationContext().getBean(RequestMappingHandlerMapping.class);
        var routes = handlers.getHandlerMethods().keySet().stream().flatMap(mapping ->
                mapping.getPatternValues().stream().map(path -> mapping.getMethodsCondition().getMethods() + " " + path))
                .collect(Collectors.toSet());
        assertEquals(Set.of("[POST] /api/im/conversations", "[POST] /api/im/messages", "[POST] /api/im/send",
                "[POST] /api/im/send-receipt", "[POST] /api/im/read", "[POST] /api/im/delete", "[POST] /api/im/mute",
                "[POST] /api/im/unread-total", "[POST] /api/im/start", "[POST] /api/im/block", "[POST] /api/im/unblock",
                "[POST] /api/im/report",
                // #445 私信规则与群聊扩展(docs/contracts/im-dm-gate-group-extras-20261219.md)
                "[POST] /api/im/dm/permission", "[POST] /api/im/dm/requests", "[POST] /api/im/dm/request/accept",
                "[POST] /api/im/dm/request/decline", "[POST] /api/im/message/edit", "[POST] /api/im/message/recall",
                "[POST] /api/im/message/pin", "[POST] /api/im/message/unpin", "[POST] /api/im/group/pins",
                "[POST] /api/im/group/search", "[POST] /api/im/group/slow-mode", "[POST] /api/im/group/settings",
                "[GET] /api/native/blacklist/list", "[GET] /api/native/blacklist/current",
                "[GET] /api/native/blacklist/receipt", "[POST] /api/native/blacklist/unblock",
                "[POST] /api/native/blacklist/settle", "[GET] /api/author-write/receipt"), routes);
        mvc.perform(post("/api/im/unblock").param("target_member_id", "2")).andExpect(jsonPath("$.code").value(200));
        mvc.perform(get(ROOT + "current").param("peer_id", "2")).andExpect(jsonPath("$.data.blocked").value(false));
        viewer = 2L;
        mvc.perform(get(ROOT + "current").param("peer_id", "1")).andExpect(jsonPath("$.data.block_id").value(7));
    }

    @Test void listShowsOnlyMyOutgoingEdgesAndPublicNames() throws Exception {
        mvc.perform(get(ROOT + "list").param("cursor", "0").param("viewer_id", "2"))
                .andExpect(jsonPath("$.data.viewer_id").value(1))
                .andExpect(jsonPath("$.data.items.length()").value(3))
                .andExpect(jsonPath("$.data.items[0].block_id").value(8))
                .andExpect(jsonPath("$.data.items[0].peer_id").value(2))
                .andExpect(jsonPath("$.data.items[0].nickname").value("昵称"))
                .andExpect(jsonPath("$.data.items[1].nickname").value(""))
                .andExpect(jsonPath("$.data.items[2].nickname").value(""))
                .andExpect(jsonPath("$.data.has_more").value(false))
                .andExpect(jsonPath("$.data.write_enabled").value(true));
        viewer = 3L;
        mvc.perform(get(ROOT + "current").param("peer_id", "1")).andExpect(jsonPath("$.data.blocked").value(false));
        mvc.perform(get(ROOT + "list").param("cursor", "0")).andExpect(jsonPath("$.data.items.length()").value(0));
    }

    @Test void cursorIsExclusiveAndOnlyReturnedWithMoreResults() throws Exception {
        for (int i = 10; i < 60; i++) jdbc.update("INSERT INTO im_block VALUES (?,1,?,now())", i, i);
        mvc.perform(get(ROOT + "list").param("cursor", "0")).andExpect(jsonPath("$.data.items.length()").value(50))
                .andExpect(jsonPath("$.data.next_cursor").value(10)).andExpect(jsonPath("$.data.has_more").value(true));
        mvc.perform(get(ROOT + "list").param("cursor", "10")).andExpect(jsonPath("$.data.items[0].block_id").value(8))
                .andExpect(jsonPath("$.data.next_cursor").doesNotExist());
    }

    private ResultActions postAction(String action, String body) throws Exception {
        String reason = action.equals("settle") ? "SELF_CONFIRMED_SETTLE" : "SELF_CONFIRMED_UNBLOCK";
        return mvc.perform(post(ROOT + action).contentType("application/json").header(AUDIT, reason).content(body));
    }

    private ResultActions receipt(String block) throws Exception {
        return mvc.perform(get(ROOT + "receipt").param("peer_id", "2").param("expected_block_id", block).param("request_id", ID));
    }

    private void current(long id) throws Exception {
        mvc.perform(get(ROOT + "current").param("peer_id", "2"))
                .andExpect(jsonPath("$.data.blocked").value(true)).andExpect(jsonPath("$.data.block_id").value(id));
    }

    @Test void versionedDeleteRequiresATransactionAndRollsBackWithItsReceipt() throws Exception {
        assertThrows(IllegalTransactionStateException.class, () -> service.unblockVersion(1L, 2, 8));
        jdbc.execute("ALTER TABLE app_author_write_receipt ADD CONSTRAINT fail_result CHECK (result_json IS NULL)");
        postAction("unblock", BODY).andExpect(jsonPath("$.code").value(500));
        current(8);
        receipt("8").andExpect(jsonPath("$.data.outcome").value("UNKNOWN"));
    }

    @Test void existingAuthorReceiptPathRemainsScopedToViewer() throws Exception {
        postAction("unblock", BODY).andExpect(jsonPath("$.data.outcome").value("APPLIED"));
        mvc.perform(get("/api/author-write/receipt").param("operation", "IM_BLACKLIST_UNBLOCK").param("requestId", ID))
                .andExpect(jsonPath("$.data.state").value("FOUND"));
        viewer = 3L;
        mvc.perform(get("/api/author-write/receipt").param("operation", "IM_BLACKLIST_UNBLOCK").param("requestId", ID))
                .andExpect(jsonPath("$.data.state").value("UNKNOWN"));
    }

    @Test void replayCannotRemoveNewerBlockAndReceiptIsPrivate() throws Exception {
        current(8);
        receipt("8").andExpect(jsonPath("$.data.outcome").value("UNKNOWN"));
        postAction("unblock", BODY).andExpect(jsonPath("$.data.reason").value("UNBLOCKED"))
                .andExpect(jsonPath("$.data.payload_hash").value("59c9ab0dcdf9d7264dd530fc972fc9cf41b186742378f3575a3b85dd358f32d4"));
        mvc.perform(get(ROOT + "current").param("peer_id", "2")).andExpect(jsonPath("$.data.blocked").value(false));
        jdbc.execute("INSERT INTO im_block VALUES (9,1,2,now())");
        postAction("unblock", BODY).andExpect(jsonPath("$.data.outcome").value("APPLIED"));
        postAction("settle", BODY).andExpect(jsonPath("$.data.outcome").value("APPLIED"));
        receipt("8").andExpect(jsonPath("$.data.request_id").value(ID))
                .andExpect(jsonPath("$.data.viewer_id").value(1)).andExpect(jsonPath("$.data.peer_id").value(2))
                .andExpect(jsonPath("$.data.action").value("UNBLOCK")).andExpect(jsonPath("$.data.expected_block_id").value(8))
                .andExpect(jsonPath("$.data.outcome").value("APPLIED")).andExpect(jsonPath("$.data.reason").value("UNBLOCKED"));
        receipt("9").andExpect(jsonPath("$.code").value(409));
        postAction("unblock", BODY.replace(":8", ":9")).andExpect(jsonPath("$.code").value(409));
        current(9);
        viewer = 3L;
        receipt("8").andExpect(jsonPath("$.data.outcome").value("UNKNOWN"));
        postAction("unblock", BODY.replace(":8", ":9")).andExpect(jsonPath("$.data.reason").value("BLOCK_ABSENT"));
        viewer = 1L;
        current(9);
    }

    @Test void settleFinalizesWithoutDeletingAndStaleBlockCannotBeRemoved() throws Exception {
        postAction("settle", BODY).andExpect(jsonPath("$.data.reason").value("FINALIZED_WITHOUT_CHANGE"));
        postAction("unblock", BODY).andExpect(jsonPath("$.data.outcome").value("REJECTED"));
        jdbc.execute("UPDATE im_block SET id=10 WHERE id=8");
        postAction("unblock", BODY.replace(ID, UUID.randomUUID().toString()))
                .andExpect(jsonPath("$.data.reason").value("BLOCK_CHANGED"));
        current(10);
    }

    @Test void refusesInvalidOwnerAndWriteWithoutExactAuditReason() throws Exception {
        mvc.perform(post(ROOT + "unblock").contentType("application/json").header(AUDIT, "SELF_CONFIRMED_SETTLE")
                .content(BODY)).andExpect(jsonPath("$.code").value(400));
        postAction("unblock", BODY.replace(":8", ":8.5")).andExpect(jsonPath("$.code").value(400));
        postAction("unblock", BODY.replace(":2", ":1")).andExpect(jsonPath("$.code").value(400));
        postAction("unblock", BODY.replace(ID, "invalid")).andExpect(jsonPath("$.code").value(400));
        current(8);
        viewer = 0L;
        mvc.perform(get(ROOT + "list").param("cursor", "0")).andExpect(jsonPath("$.code").value(401));
        postAction("unblock", BODY).andExpect(jsonPath("$.code").value(401));
    }

    @Test void missingSessionCannotReadOrWriteEvenWithSuppliedViewer() throws Exception {
        SecurityContextHolder.clearContext();
        ApiImController controller = new ApiImController();
        ReflectionTestUtils.setField(controller, "imService", service);
        MockMvc anonymous = MockMvcBuilders.standaloneSetup(controller, new ApiAuthorWriteReceiptController(receipts, service))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        anonymous.perform(get(ROOT + "list").param("cursor", "0").param("viewer_id", "1"))
                .andExpect(jsonPath("$.code").value(401));
        anonymous.perform(post(ROOT + "unblock").contentType("application/json").content(BODY)
                .header(AUDIT, "SELF_CONFIRMED_UNBLOCK")).andExpect(jsonPath("$.code").value(401));
        current(8);
    }

    @Test void concurrentReblockPreservesNewVersionAndOppositeDirection() throws Exception {
        // Pause at the exact delete boundary, after the operation has acquired its transaction receipt.
        ImBlockMapper concurrent = mock(ImBlockMapper.class, delegatesTo(blocks));
        try (var pool = Executors.newSingleThreadExecutor()) {
            doAnswer(call -> {
                pool.submit(() -> transaction.executeWithoutResult(status -> {
                    jdbc.update("DELETE FROM im_block WHERE id=8");
                    jdbc.update("INSERT INTO im_block VALUES (10,1,2,now())");
                })).get(10, TimeUnit.SECONDS);
                return blocks.deleteOwnedVersion(1L, 2L, 8L);
            }).when(concurrent).deleteOwnedVersion(1L, 2L, 8L);
            install(concurrent);
            postAction("unblock", BODY).andExpect(jsonPath("$.data.reason").value("BLOCK_CHANGED"));
        }
        current(10);
        viewer = 2L;
        mvc.perform(get(ROOT + "current").param("peer_id", "1")).andExpect(jsonPath("$.data.block_id").value(7));
    }

    @Test void simultaneousSettleAndUnblockHaveOneResult() throws Exception {
        try (var pool = Executors.newFixedThreadPool(2)) {
            var a = pool.submit(() -> postAction("unblock", BODY).andReturn().getResponse().getContentAsString());
            var b = pool.submit(() -> postAction("settle", BODY).andReturn().getResponse().getContentAsString());
            String first = a.get(10, TimeUnit.SECONDS);
            String second = b.get(10, TimeUnit.SECONDS);
            assertEquals(first.contains("UNBLOCKED"), second.contains("UNBLOCKED"));
            assertEquals(first.contains("FINALIZED_WITHOUT_CHANGE"), second.contains("FINALIZED_WITHOUT_CHANGE"));
            assertNotEquals(first.contains("UNBLOCKED"), first.contains("FINALIZED_WITHOUT_CHANGE"));
            assertEquals(first.contains("UNBLOCKED") ? 0 : 1, jdbc.queryForObject("SELECT COUNT(*) FROM im_block WHERE id=8", Integer.class));
        }
    }
}
