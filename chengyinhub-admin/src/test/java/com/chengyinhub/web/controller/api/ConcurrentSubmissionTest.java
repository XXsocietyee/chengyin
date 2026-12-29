package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.*;
import com.chengyinhub.business.mapper.CoopComplaintMapper;
import com.chengyinhub.business.service.*;
import com.chengyinhub.business.service.impl.CoopComplaintServiceImpl;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.framework.web.idempotency.IdempotencyStore;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ConcurrentSubmissionTest {
    private final DriverManagerDataSource source = new DriverManagerDataSource(
            "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
    private final JdbcTemplate db = new JdbcTemplate(source);
    private final DataSourceTransactionManager transactions = new DataSourceTransactionManager(source);
    private final IUmsMemberService members = mock(IUmsMemberService.class);
    private final CountDownLatch writing = new CountDownLatch(1);
    private final CountDownLatch competing = new CountDownLatch(1);

    // 两个事务各用一个连接。第一笔写入前等第二笔来抢锁，第二笔拿到锁后必须能读到第一笔。
    private void race(Callable<Boolean> submit) throws Exception {
        db.execute("create table member_row(id bigint primary key)");
        db.update("insert into member_row values(7)");
        db.execute("create table submission(id bigint)");
        AtomicInteger calls = new AtomicInteger();
        when(members.lockMemberById(7L)).thenAnswer(i -> {
            if (calls.incrementAndGet() == 2) competing.countDown();
            return db.queryForObject("select id from member_row where id=7 for update", Long.class);
        });
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Future<Boolean> first = pool.submit(submit);
            assertTrue(writing.await(5, TimeUnit.SECONDS));
            Future<Boolean> second = pool.submit(submit);
            assertTrue(first.get(5, TimeUnit.SECONDS));
            assertFalse(second.get(5, TimeUnit.SECONDS));
        }
        assertEquals(1, db.queryForObject("select count(*) from submission", Integer.class));
    }

    private int insert() throws InterruptedException {
        writing.countDown();
        assertTrue(competing.await(5, TimeUnit.SECONDS));
        return db.update("insert into submission values(1)");
    }

    @Test void complaintUsesCommittedOpenCase() throws Exception {
        CoopComplaintServiceImpl target = new CoopComplaintServiceImpl();
        CoopComplaintMapper mapper = mock(CoopComplaintMapper.class);
        ReflectionTestUtils.setField(target, "coopComplaintMapper", mapper);
        ReflectionTestUtils.setField(target, "umsMemberService", members);
        when(mapper.selectCoopComplaintList(any())).thenAnswer(i ->
            db.query("select id from submission", (rs, n) -> {
                CoopComplaint row = new CoopComplaint();
                row.setReporterMemberId(7L);
                row.setStatus(CoopComplaint.STATUS_ACCEPTED);
                return row;
            }));
        when(mapper.insertCoopComplaint(any())).thenAnswer(i -> {
            i.<CoopComplaint>getArgument(0).setId(1L);
            return insert();
        });
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.addAdvice(new TransactionInterceptor(transactions, new AnnotationTransactionAttributeSource()));
        ICoopComplaintService service = (ICoopComplaintService) proxy.getProxy();
        race(() -> {
            CoopComplaint row = new CoopComplaint();
            row.setTopicId(2L);
            row.setReporterMemberId(7L);
            try {
                return service.create(row) != null;
            } catch (ServiceException e) {
                assertEquals("你对该主题已有处理中的投诉", e.getMessage());
                return false;
            }
        });
    }

    @Test void oneVoteAndOnePointsEntry() throws Exception {
        ApiBetaGameController api = new ApiBetaGameController() {
            @Override public Long getAppUserId() { return 7L; }
        };
        ICmsBetaGameVoteService votes = mock(ICmsBetaGameVoteService.class);
        ICmsBetaGameService games = mock(ICmsBetaGameService.class);
        ICmsPointsSettingService settings = mock(ICmsPointsSettingService.class);
        IUmsMemberPointsDetailService ledger = mock(IUmsMemberPointsDetailService.class);
        ReflectionTestUtils.setField(api, "transactions", transactions);
        ReflectionTestUtils.setField(api, "umsMemberService", members);
        ReflectionTestUtils.setField(api, "wxContentSecurityService", mock(IWxContentSecurityService.class));
        ReflectionTestUtils.setField(api, "cmsBetaGameVoteService", votes);
        ReflectionTestUtils.setField(api, "cmsBetaGameService", games);
        ReflectionTestUtils.setField(api, "cmsPointsSettingService", settings);
        ReflectionTestUtils.setField(api, "umsMemberPointsDetailService", ledger);
        CmsBetaGame game = new CmsBetaGame();
        game.setId(2L);
        game.setStatus(1L);
        game.setDelFlag(0L);
        game.setStartDate(new Date(0));
        game.setEndDate(new Date(Long.MAX_VALUE));
        when(games.selectCmsBetaGameById(2L)).thenReturn(game);
        UmsMember member = new UmsMember();
        member.setId(7L);
        member.setPoint(0L);
        when(members.selectUmsMemberById(7L)).thenReturn(member);
        CmsPointsSetting rule = new CmsPointsSetting();
        rule.setStatus(1L);
        rule.setValue(BigDecimal.ONE);
        when(settings.selectCmsPointsSettingById(4L)).thenReturn(rule);
        when(members.addPoints(7L, 1)).thenReturn(true);
        when(ledger.insertUmsMemberPointsDetail(any())).thenReturn(1);
        when(votes.selectCmsBetaGameVoteList(any())).thenAnswer(i ->
            db.query("select id from submission", (rs, n) -> new CmsBetaGameVote()));
        when(votes.insertCmsBetaGameVote(any())).thenAnswer(i -> insert());
        race(() -> Integer.valueOf(200).equals(api.addVote("2", "4", "测试").get("code")));
        verify(members).addPoints(7L, 1);
        verify(ledger).insertUmsMemberPointsDetail(any());
    }

    @Test void supportSerializesIdenticalRequestsOnlyAndReleasesOnFailure() throws Exception {
        for (long id : new long[]{7L, 0L}) {
            ApiSupportController api = new ApiSupportController() {
                @Override public Long getAppUserId() { return id; }
            };
            ICmsSupportTicketService tickets = mock(ICmsSupportTicketService.class);
            IdempotencyStore store = mock(IdempotencyStore.class);
            Map<String, String> locks = new ConcurrentHashMap<>();
            when(store.putIfAbsent(anyString(), anyString(), any())).thenAnswer(i ->
                    locks.putIfAbsent(i.getArgument(0), i.getArgument(1)));
            doAnswer(i -> locks.remove(i.getArgument(0), i.getArgument(1)))
                    .when(store).removeIfEquals(anyString(), anyString());
            ReflectionTestUtils.setField(api, "ticketClaims", store);
            ReflectionTestUtils.setField(api, "supportTicketService", tickets);
            CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
            CmsSupportTicket saved = new CmsSupportTicket();
            saved.setTicketNo("CK1");
            when(tickets.createTicket(eq(id), eq("consult"), eq("mail"), isNull(), eq("问题"), anyString()))
                    .thenAnswer(i -> {
                        entered.countDown();
                        assertTrue(release.await(5, TimeUnit.SECONDS));
                        throw new IllegalArgumentException("未写入");
                    }).thenReturn(saved);
            when(tickets.createTicket(eq(id), eq("consult"), eq("mail"), isNull(), eq("另一条"), anyString()))
                    .thenReturn(saved);
            Callable<Object> submit = () -> api.submitTicket("consult", "mail", null, "问题", null).get("code");
            try (ExecutorService pool = Executors.newSingleThreadExecutor()) {
                Future<Object> first = pool.submit(submit);
                try {
                    assertTrue(entered.await(5, TimeUnit.SECONDS));
                    assertEquals(409, submit.call());
                    assertEquals(200, api.submitTicket("consult", "mail", null, "另一条", null).get("code"));
                    assertTrue(locks.keySet().stream().noneMatch(k -> k.contains("mail") || k.contains("问题")));
                } finally {
                    release.countDown();
                }
                assertNotEquals(200, first.get(5, TimeUnit.SECONDS));
                assertEquals(200, submit.call());
            }
            verify(tickets, times(2)).createTicket(eq(id), eq("consult"), eq("mail"), isNull(), eq("问题"), anyString());
        }
    }
}
