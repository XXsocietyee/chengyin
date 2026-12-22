package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.AccountDeregistration;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.MmsMerchant;
import com.chengyinhub.business.domain.OmsOrder;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.vo.DeregistrationStatusVO;
import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CommunityPostMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.MmsMerchantMapper;
import com.chengyinhub.business.mapper.OmsOrderMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.ICashWithdrawService;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.business.service.IMmsMerchantService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;

import java.math.BigDecimal;
import java.util.Date;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.doThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class AccountDeregistrationServiceImplTest {

    @Test
    void memberExposesDeregistrationStatusForAuthenticationChecks() {
        UmsMember member = new UmsMember();

        member.setDeregisterStatus("PENDING");

        assertEquals("PENDING", member.getDeregisterStatus());
    }

    @Test
    void applyStartsSevenDayCoolingOffForEligibleAccount() {
        AccountDeregistrationMapper deregistrationMapper = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper memberMapper = mock(UmsMemberMapper.class);
        OmsOrderMapper orderMapper = mock(OmsOrderMapper.class);
        CmsRegistrationMapper registrationMapper = mock(CmsRegistrationMapper.class);
        UmsMember member = new UmsMember();
        member.setId(1001L);
        member.setBalance(BigDecimal.ZERO);
        when(memberMapper.selectUmsMemberById(1001L)).thenReturn(member);
        when(orderMapper.selectOmsOrderList(any(OmsOrder.class))).thenReturn(Collections.emptyList());
        when(registrationMapper.selectCmsRegistrationList(any(CmsRegistration.class))).thenReturn(Collections.emptyList());
        when(deregistrationMapper.selectLatestByMemberId(1001L)).thenReturn(null);
        when(deregistrationMapper.insert(any(AccountDeregistration.class))).thenReturn(1);
        ICashWithdrawService cashWithdrawService = mock(ICashWithdrawService.class);
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        when(registry.beginMemberMutation(1001L)).thenReturn("mutation-1001");

        AccountDeregistrationServiceImpl service = newService();
        ReflectionTestUtils.setField(service, "deregistrationMapper", deregistrationMapper);
        ReflectionTestUtils.setField(service, "memberMapper", memberMapper);
        ReflectionTestUtils.setField(service, "orderMapper", orderMapper);
        ReflectionTestUtils.setField(service, "registrationMapper", registrationMapper);
        ReflectionTestUtils.setField(service, "cashWithdrawService", cashWithdrawService);
        ReflectionTestUtils.setField(service, "memberWithdrawalService", mock(com.chengyinhub.business.service.IUmsMemberWithdrawalService.class));
        ReflectionTestUtils.setField(service, "appSessionRegistryService", registry);
        ReflectionTestUtils.setField(service, "roamHangoutService", mock(com.chengyinhub.business.service.IRoamHangoutService.class));
        ReflectionTestUtils.setField(service, "footprintEraser", mock(com.chengyinhub.business.service.impl.AccountFootprintEraser.class));

        DeregistrationStatusVO status = service.apply(1001L);

        assertEquals("PENDING", status.getStatus());
        assertNotNull(status.getExecuteAfter());
        ArgumentCaptor<AccountDeregistration> captor = ArgumentCaptor.forClass(AccountDeregistration.class);
        verify(deregistrationMapper).insert(captor.capture());
        assertEquals("PENDING", captor.getValue().getStatus());
        assertEquals(1001L, captor.getValue().getMemberId());
        verify(deregistrationMapper).markMemberPending(eq(1001L), any(java.util.Date.class), any(java.util.Date.class));
        InOrder order = inOrder(registry, deregistrationMapper);
        order.verify(registry).beginMemberMutation(1001L);
        order.verify(deregistrationMapper).markMemberPending(eq(1001L), any(Date.class), any(Date.class));
        order.verify(registry).revokeAll(1001L);
        order.verify(registry).finishMemberMutationAfterTransaction(1001L, "mutation-1001");
    }

    @Test
    void applyStopsBeforeDatabaseWritesWhenSessionRevocationFails() {
        AccountDeregistrationMapper deregistrationMapper = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper memberMapper = mock(UmsMemberMapper.class);
        OmsOrderMapper orderMapper = mock(OmsOrderMapper.class);
        CmsRegistrationMapper registrationMapper = mock(CmsRegistrationMapper.class);
        UmsMember member = new UmsMember();
        member.setId(1001L);
        member.setBalance(BigDecimal.ZERO);
        when(memberMapper.selectUmsMemberById(1001L)).thenReturn(member);
        when(orderMapper.selectOmsOrderList(any(OmsOrder.class))).thenReturn(Collections.emptyList());
        when(registrationMapper.selectCmsRegistrationList(any(CmsRegistration.class))).thenReturn(Collections.emptyList());
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        doThrow(new IllegalStateException("redis unavailable")).when(registry).beginMemberMutation(1001L);
        AccountDeregistrationServiceImpl service = newService();
        ReflectionTestUtils.setField(service, "deregistrationMapper", deregistrationMapper);
        ReflectionTestUtils.setField(service, "memberMapper", memberMapper);
        ReflectionTestUtils.setField(service, "orderMapper", orderMapper);
        ReflectionTestUtils.setField(service, "registrationMapper", registrationMapper);
        ReflectionTestUtils.setField(service, "cashWithdrawService", mock(ICashWithdrawService.class));
        ReflectionTestUtils.setField(service, "memberWithdrawalService", mock(com.chengyinhub.business.service.IUmsMemberWithdrawalService.class));
        ReflectionTestUtils.setField(service, "appSessionRegistryService", registry);
        ReflectionTestUtils.setField(service, "roamHangoutService", mock(com.chengyinhub.business.service.IRoamHangoutService.class));
        ReflectionTestUtils.setField(service, "footprintEraser", mock(com.chengyinhub.business.service.impl.AccountFootprintEraser.class));

        assertThrows(IllegalStateException.class, () -> service.apply(1001L));

        verify(deregistrationMapper, never()).insert(any(AccountDeregistration.class));
        verify(deregistrationMapper, never()).markMemberPending(eq(1001L), any(Date.class), any(Date.class));
    }

    @Test
    void precheckBlocksClubRoleButNotMerchantRoleWithoutShop() {
        AccountDeregistrationMapper deregistrationMapper = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper memberMapper = mock(UmsMemberMapper.class);
        OmsOrderMapper orderMapper = mock(OmsOrderMapper.class);
        CmsRegistrationMapper registrationMapper = mock(CmsRegistrationMapper.class);
        UmsMember merchant = new UmsMember();
        merchant.setId(1001L);
        merchant.setBalance(BigDecimal.ZERO);
        merchant.setRole("merchant");
        when(memberMapper.selectUmsMemberById(1001L)).thenReturn(merchant);
        when(orderMapper.selectOmsOrderList(any(OmsOrder.class))).thenReturn(Collections.emptyList());
        when(registrationMapper.selectCmsRegistrationList(any(CmsRegistration.class))).thenReturn(Collections.emptyList());
        ICashWithdrawService cashWithdrawService = mock(ICashWithdrawService.class);

        AccountDeregistrationServiceImpl service = newService();
        ReflectionTestUtils.setField(service, "deregistrationMapper", deregistrationMapper);
        ReflectionTestUtils.setField(service, "memberMapper", memberMapper);
        ReflectionTestUtils.setField(service, "orderMapper", orderMapper);
        ReflectionTestUtils.setField(service, "registrationMapper", registrationMapper);
        ReflectionTestUtils.setField(service, "cashWithdrawService", cashWithdrawService);
        ReflectionTestUtils.setField(service, "memberWithdrawalService", mock(com.chengyinhub.business.service.IUmsMemberWithdrawalService.class));

        DeregistrationStatusVO status = service.precheck(1001L);

        assertEquals("ELIGIBLE", status.getStatus(), "角色是商家但名下没有店铺,不能拦");

        merchant.setRole("club");
        assertEquals(java.util.List.of("持有俱乐部身份，请先处理俱乐部业务"), service.precheck(1001L).getBlockers());
    }

    /**
     * P0-2 复现:用户走通道B(银行提现 /api/withdrawal)已把余额扣光(balance=0)并留下 status=0 待审核单,
     * 该单钱已扣未打款、姓名/银行卡是打款依据。此时申请注销——余额=0、通道A无在途——若不查通道B 会误判 ELIGIBLE,
     * 冷静期后匿名化会抹掉收款人 PII → 款项卡死无法打款 + 账号无法申诉 = 资损。
     * 期望:precheck 因通道B在途而 BLOCKED。
     */
    @Test
    void precheckBlocksWhenChannelBBankWithdrawalPending() {
        AccountDeregistrationMapper deregistrationMapper = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper memberMapper = mock(UmsMemberMapper.class);
        OmsOrderMapper orderMapper = mock(OmsOrderMapper.class);
        CmsRegistrationMapper registrationMapper = mock(CmsRegistrationMapper.class);
        UmsMember member = new UmsMember();
        member.setId(1001L);
        member.setBalance(BigDecimal.ZERO); // 余额已被通道B提现扣光
        when(memberMapper.selectUmsMemberById(1001L)).thenReturn(member);
        when(orderMapper.selectOmsOrderList(any(OmsOrder.class))).thenReturn(Collections.emptyList());
        when(registrationMapper.selectCmsRegistrationList(any(CmsRegistration.class))).thenReturn(Collections.emptyList());
        ICashWithdrawService cashWithdrawService = mock(ICashWithdrawService.class);
        when(cashWithdrawService.hasPendingWithdraw(1001L)).thenReturn(false); // 通道A 无在途
        com.chengyinhub.business.service.IUmsMemberWithdrawalService memberWithdrawalService =
                mock(com.chengyinhub.business.service.IUmsMemberWithdrawalService.class);
        when(memberWithdrawalService.hasPendingWithdrawal(1001L)).thenReturn(true); // 通道B 待审核在途

        AccountDeregistrationServiceImpl service = newService();
        ReflectionTestUtils.setField(service, "deregistrationMapper", deregistrationMapper);
        ReflectionTestUtils.setField(service, "memberMapper", memberMapper);
        ReflectionTestUtils.setField(service, "orderMapper", orderMapper);
        ReflectionTestUtils.setField(service, "registrationMapper", registrationMapper);
        ReflectionTestUtils.setField(service, "cashWithdrawService", cashWithdrawService);
        ReflectionTestUtils.setField(service, "memberWithdrawalService", memberWithdrawalService);

        DeregistrationStatusVO status = service.precheck(1001L);

        assertEquals("BLOCKED", status.getStatus());
        assertTrue(status.getBlockers().stream().anyMatch(b -> b.contains("银行提现")),
                "通道B在途银行提现必须拦截注销,避免款项卡死+PII被抹");
    }

    @Test
    void executeDueAnonymizesAllPii_whenNoBlockers() {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper m = mock(UmsMemberMapper.class);
        OmsOrderMapper o = mock(OmsOrderMapper.class);
        CmsRegistrationMapper r = mock(CmsRegistrationMapper.class);
        ICashWithdrawService c = mock(ICashWithdrawService.class);
        PlatformTransactionManager t = mock(PlatformTransactionManager.class);
        AlarmService a = mock(AlarmService.class);
        AccountDeregistration due = new AccountDeregistration();
        due.setId(9L); due.setMemberId(1001L);
        due.setStatus("PENDING"); due.setExecuteAfter(new Date(0));
        when(d.selectByIdForUpdate(9L)).thenReturn(due);
        when(d.selectDue(any(Date.class))).thenReturn(Collections.singletonList(due));
        when(d.complete(eq(9L), any(Date.class))).thenReturn(1);
        UmsMember member = new UmsMember();
        member.setId(1001L); member.setBalance(BigDecimal.ZERO); member.setDelFlag(0);
        when(m.selectUmsMemberById(1001L)).thenReturn(member);
        when(o.selectOmsOrderList(any(OmsOrder.class))).thenReturn(Collections.emptyList());
        when(r.selectCmsRegistrationList(any(CmsRegistration.class))).thenReturn(Collections.emptyList());
        when(c.hasPendingWithdraw(1001L)).thenReturn(false);
        when(t.getTransaction(any())).thenReturn(mock(TransactionStatus.class));

        AccountDeregistrationServiceImpl service = wired(d, m, o, r, c, t, a);
        assertEquals(1, service.executeDue(new Date()));

        verify(d).anonymizeMember(1001L);
        verify(d).anonymizeRegistrations(1001L);
        verify(d).anonymizeOrders(1001L);
        verify(d).anonymizeMemberWithdrawal(1001L); // ★提现姓名/银行卡/手机号 PII
        verify(d).anonymizeCashWithdraw(1001L);     // ★openid
        verify(d).anonymizeMerchantLead(1001L);     // ★商家lead玩家PII
        CommunityPostMapper communityPosts = (CommunityPostMapper)
                ReflectionTestUtils.getField(service, "communityPostMapper");
        verify(communityPosts).prepareAccountPostsForErasure(eq(1001L), any(Date.class));
        verify(communityPosts).scrubAccountPostRevisions(1001L);
        verify(communityPosts).scrubAccountAppeals(1001L);
        verify(communityPosts).scrubAccountGovernanceContent(1001L);
        verify(communityPosts).anonymizeAccountAppeals(1001L);
        verify(communityPosts).scrubAccountOutbox(1001L);
        verify(communityPosts).orphanAccountMedia(eq(1001L), any(Date.class), any(Date.class));
        verify(communityPosts).enqueueAccountErasureJobs(eq(1001L), eq("account-deregister-9"), any(Date.class));
        verify(communityPosts).anonymizeAccountPostAuthors(eq(1001L), any(Date.class));
        verify(communityPosts).anonymizeAccountComments(eq(1001L), any(Date.class));
        verify(communityPosts).clearAccountReplyTargets(eq(1001L), any(Date.class));
        verify(communityPosts).deleteAccountPostActions(1001L);
        verify(communityPosts).deleteAccountCommentActions(1001L);
        verify(communityPosts).deleteAccountMutes(1001L);
        verify(communityPosts).deleteAccountNotificationActors(1001L);
        verify(communityPosts).reconcileNotificationsAfterActorErasure(eq(1001L), any());
        verify(communityPosts).deleteAccountNotifications(1001L);
        verify(communityPosts).deleteAccountGovernanceState(1001L);
        verify(communityPosts).deleteAccountNotificationPreferences(1001L);
        verify(communityPosts).deleteAccountCommandReceipts(1001L);
        verify(communityPosts).deleteAccountGuidelineAcks(1001L);
        verify(communityPosts).deleteAccountMentions(1001L);
        verify(d).deleteMemberAddresses(1001L);
        verify(d).deleteMemberIdentity(1001L);      // ★发布者实名(姓名+身份证号密文)整行删掉
        verify(d).complete(eq(9L), any(Date.class));
        IAppSessionRegistryService registry = (IAppSessionRegistryService)
                ReflectionTestUtils.getField(service, "appSessionRegistryService");
        InOrder order = inOrder(registry, d);
        order.verify(registry).beginMemberMutation(1001L);
        order.verify(d).anonymizeMember(1001L);
        order.verify(registry).revokeAll(1001L);
        order.verify(registry).finishMemberMutationAfterTransaction(1001L, "mutation-1001");
    }

    @Test
    void executeDueBlockedByLateFunds_unfreezesNotAnonymize() {
        // 冷静期内有余额入账 → 执行期阻断:解冻+失败+告警,绝不匿名化(防余额冻死)
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper m = mock(UmsMemberMapper.class);
        OmsOrderMapper o = mock(OmsOrderMapper.class);
        CmsRegistrationMapper r = mock(CmsRegistrationMapper.class);
        ICashWithdrawService c = mock(ICashWithdrawService.class);
        PlatformTransactionManager t = mock(PlatformTransactionManager.class);
        AlarmService a = mock(AlarmService.class);
        AccountDeregistration due = new AccountDeregistration();
        due.setId(9L); due.setMemberId(1001L);
        due.setStatus("PENDING"); due.setExecuteAfter(new Date(0));
        when(d.selectByIdForUpdate(9L)).thenReturn(due);
        when(d.selectDue(any(Date.class))).thenReturn(Collections.singletonList(due));
        UmsMember member = new UmsMember();
        member.setId(1001L); member.setBalance(new BigDecimal("50")); member.setDelFlag(0);
        when(m.selectUmsMemberById(1001L)).thenReturn(member);
        when(o.selectOmsOrderList(any(OmsOrder.class))).thenReturn(Collections.emptyList());
        when(r.selectCmsRegistrationList(any(CmsRegistration.class))).thenReturn(Collections.emptyList());
        when(c.hasPendingWithdraw(1001L)).thenReturn(false);
        when(t.getTransaction(any())).thenReturn(mock(TransactionStatus.class));

        AccountDeregistrationServiceImpl service = wired(d, m, o, r, c, t, a);
        assertEquals(0, service.executeDue(new Date()));

        verify(d, never()).anonymizeMember(anyLong());
        verify(d).markMemberNormal(1001L);
        verify(d).markFailed(eq(9L), anyString(), any(Date.class));
        verify(a).alarm(anyString(), anyString());
    }

    @Test
    void unsettledRefundBlocksBothApplicationAndExecution() {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper m = mock(UmsMemberMapper.class);
        PlatformTransactionManager t = mock(PlatformTransactionManager.class);
        AccountDeregistrationServiceImpl service = wired(d, m, mock(OmsOrderMapper.class),
                mock(CmsRegistrationMapper.class), mock(ICashWithdrawService.class), t, mock(AlarmService.class));
        UmsMember member = new UmsMember();
        member.setId(1001L); member.setBalance(BigDecimal.ZERO); member.setDelFlag(0);
        when(m.selectUmsMemberById(1001L)).thenReturn(member);
        when(d.countUnsettledRefunds(1001L)).thenReturn(1);
        assertTrue(service.precheck(1001L).getBlockers().stream().anyMatch(b -> b.contains("退款")));
        assertEquals("BLOCKED", service.apply(1001L).getStatus());
        AccountDeregistration due = new AccountDeregistration();
        due.setId(9L); due.setMemberId(1001L); due.setStatus("PENDING"); due.setExecuteAfter(new Date(0));
        when(d.selectDue(any(Date.class))).thenReturn(Collections.singletonList(due));
        when(d.selectByIdForUpdate(9L)).thenReturn(due);
        when(t.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        assertEquals(0, service.executeDue(new Date()));
        verify(d).markMemberNormal(1001L);
        verify(d, never()).anonymizeMember(anyLong());
        verify(d, never()).deleteMemberAddresses(anyLong());
    }

    @Test
    void failedDueExecutionRecoversAccountAndDoesNotClaimCompletion() {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper m = mock(UmsMemberMapper.class);
        PlatformTransactionManager t = mock(PlatformTransactionManager.class);
        AccountDeregistration due = new AccountDeregistration();
        due.setId(9L); due.setMemberId(1001L); due.setStatus("PENDING"); due.setExecuteAfter(new Date(0));
        when(d.selectDue(any(Date.class))).thenReturn(Collections.singletonList(due));
        when(d.selectByIdForUpdate(9L)).thenReturn(due);
        when(m.selectUmsMemberById(1001L)).thenThrow(new IllegalStateException("synthetic-failure"));
        when(d.markFailed(eq(9L), anyString(), any(Date.class))).thenReturn(1);
        when(t.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        AccountDeregistrationServiceImpl service = wired(d, m, mock(OmsOrderMapper.class),
                mock(CmsRegistrationMapper.class), mock(ICashWithdrawService.class), t, mock(AlarmService.class));
        assertEquals(0, service.executeDue(new Date()));
        verify(d).markFailed(eq(9L), eq("执行异常:IllegalStateException"), any(Date.class));
        verify(d).markMemberNormal(1001L);
        verify(d, never()).complete(anyLong(), any(Date.class));
        verify(t).rollback(any(TransactionStatus.class));
        verify(t).commit(any(TransactionStatus.class));
    }

    @Test
    void staleDueBatchDoesNotAnonymizeCancelledApplication() {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper m = mock(UmsMemberMapper.class);
        PlatformTransactionManager t = mock(PlatformTransactionManager.class);
        AccountDeregistration stale = new AccountDeregistration();
        stale.setId(9L); stale.setMemberId(1001L); stale.setStatus("PENDING");
        stale.setExecuteAfter(new Date(0));
        AccountDeregistration current = new AccountDeregistration();
        current.setId(9L); current.setMemberId(1001L); current.setStatus("CANCELLED");
        when(d.selectDue(any(Date.class))).thenReturn(Collections.singletonList(stale));
        when(d.selectByIdForUpdate(9L)).thenReturn(current);
        when(t.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        UmsMember member = new UmsMember();
        member.setId(1001L); member.setBalance(BigDecimal.ZERO); member.setDelFlag(0);
        when(m.selectUmsMemberById(1001L)).thenReturn(member);
        AccountDeregistrationServiceImpl service = wired(d, m, mock(OmsOrderMapper.class),
                mock(CmsRegistrationMapper.class), mock(ICashWithdrawService.class), t, mock(AlarmService.class));

        assertEquals(0, service.executeDue(new Date()));
        verify(d, never()).anonymizeMember(anyLong());
        verify(d, never()).complete(anyLong(), any(Date.class));
    }

    @Test
    void cancelDoesNotRestoreMemberWhenPendingUpdateLostRace() {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        AccountDeregistration pending = new AccountDeregistration();
        pending.setStatus("PENDING");
        pending.setExecuteAfter(new Date(System.currentTimeMillis() + 60000));
        when(d.selectLatestByMemberId(1001L)).thenReturn(pending);
        when(d.cancelPending(eq(1001L), any(Date.class))).thenReturn(0);
        AccountDeregistrationServiceImpl service = wired(d, mock(UmsMemberMapper.class),
                mock(OmsOrderMapper.class), mock(CmsRegistrationMapper.class), mock(ICashWithdrawService.class),
                mock(PlatformTransactionManager.class), mock(AlarmService.class));

        assertThrows(IllegalStateException.class, () -> service.cancel(1001L));
        verify(d, never()).markMemberNormal(anyLong());

        when(d.cancelPending(eq(1001L), any(Date.class))).thenReturn(1);
        assertEquals("CANCELLED", service.cancel(1001L).getStatus());
        verify(d).markMemberNormal(1001L);
    }

    @Test
    void cancelStillAllowedAfterCoolingOffUntilBatchExecutes() {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        AccountDeregistration pending = new AccountDeregistration();
        pending.setStatus("PENDING");
        pending.setExecuteAfter(new Date(System.currentTimeMillis() - 60000));
        when(d.selectLatestByMemberId(1001L)).thenReturn(pending);
        when(d.cancelPending(eq(1001L), any(Date.class))).thenReturn(1);
        AccountDeregistrationServiceImpl service = wired(d, mock(UmsMemberMapper.class),
                mock(OmsOrderMapper.class), mock(CmsRegistrationMapper.class), mock(ICashWithdrawService.class),
                mock(PlatformTransactionManager.class), mock(AlarmService.class));

        assertEquals("CANCELLED", service.cancel(1001L).getStatus());
        verify(d).markMemberNormal(1001L);

        AccountDeregistration completed = new AccountDeregistration();
        completed.setStatus("COMPLETED");
        completed.setExecuteAfter(new Date(System.currentTimeMillis() - 60000));
        when(d.selectLatestByMemberId(1002L)).thenReturn(completed);
        assertThrows(IllegalStateException.class, () -> service.cancel(1002L));
        verify(d, never()).markMemberNormal(1002L);
    }

    private AccountDeregistrationServiceImpl wired(AccountDeregistrationMapper d, UmsMemberMapper m,
            OmsOrderMapper o, CmsRegistrationMapper r, ICashWithdrawService c,
            PlatformTransactionManager t, AlarmService a) {
        AccountDeregistrationServiceImpl s = newService();
        ReflectionTestUtils.setField(s, "deregistrationMapper", d);
        ReflectionTestUtils.setField(s, "memberMapper", m);
        ReflectionTestUtils.setField(s, "orderMapper", o);
        ReflectionTestUtils.setField(s, "registrationMapper", r);
        ReflectionTestUtils.setField(s, "cashWithdrawService", c);
        ReflectionTestUtils.setField(s, "memberWithdrawalService", mock(com.chengyinhub.business.service.IUmsMemberWithdrawalService.class));
        ReflectionTestUtils.setField(s, "transactionManager", t);
        ReflectionTestUtils.setField(s, "alarmService", a);
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        when(registry.beginMemberMutation(anyLong())).thenAnswer(invocation ->
                "mutation-" + invocation.getArgument(0));
        ReflectionTestUtils.setField(s, "appSessionRegistryService", registry);
        ReflectionTestUtils.setField(s, "communityPostMapper", mock(CommunityPostMapper.class));
        ReflectionTestUtils.setField(s, "roamHangoutService", mock(com.chengyinhub.business.service.IRoamHangoutService.class));
        ReflectionTestUtils.setField(s, "footprintEraser", mock(com.chengyinhub.business.service.impl.AccountFootprintEraser.class));
        return s;
    }

    private AccountDeregistrationServiceImpl newService() {
        AccountDeregistrationServiceImpl service = new AccountDeregistrationServiceImpl();
        ReflectionTestUtils.setField(service, "clubMapper", mock(ClubMapper.class));
        ReflectionTestUtils.setField(service, "merchantMapper", mock(MmsMerchantMapper.class));
        ReflectionTestUtils.setField(service, "merchantService", mock(IMmsMerchantService.class));
        return service;
    }

    private static MmsMerchant shop(long id) {
        MmsMerchant shop = new MmsMerchant();
        shop.setId(id);
        shop.setMemberId(1001L);
        return shop;
    }

    /** 名下有店的店主:其余阻断项全空。 */
    private AccountDeregistrationServiceImpl shopOwner(AccountDeregistrationMapper d, PlatformTransactionManager t,
            MmsMerchant... shops) {
        UmsMemberMapper m = mock(UmsMemberMapper.class);
        UmsMember owner = new UmsMember();
        owner.setId(1001L); owner.setRole("merchant"); owner.setBalance(BigDecimal.ZERO); owner.setDelFlag(0);
        when(m.selectUmsMemberById(1001L)).thenReturn(owner);
        when(t.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        AccountDeregistration due = new AccountDeregistration();
        due.setId(9L); due.setMemberId(1001L); due.setStatus("PENDING"); due.setExecuteAfter(new Date(0));
        when(d.selectDue(any(Date.class))).thenReturn(Collections.singletonList(due));
        when(d.selectByIdForUpdate(9L)).thenReturn(due);
        when(d.complete(eq(9L), any(Date.class))).thenReturn(1);
        when(d.markFailed(eq(9L), anyString(), any(Date.class))).thenReturn(1);
        AccountDeregistrationServiceImpl service = wired(d, m, mock(OmsOrderMapper.class),
                mock(CmsRegistrationMapper.class), mock(ICashWithdrawService.class), t, mock(AlarmService.class));
        ReflectionTestUtils.setField(service, "imService", mock(com.chengyinhub.business.service.IImService.class));
        MmsMerchantMapper merchants = (MmsMerchantMapper) ReflectionTestUtils.getField(service, "merchantMapper");
        when(merchants.selectMmsMerchantList(any(MmsMerchant.class))).thenReturn(java.util.List.of(shops));
        return service;
    }

    static java.util.stream.Stream<org.junit.jupiter.params.provider.Arguments> shopBlockers() {
        return java.util.stream.Stream.of(
                shopBlocker("店铺还有 3 个路线承接没退出", d -> d.countActiveShopOffers(1001L)),
                shopBlocker("店铺还有 3 个合作没结束", d -> d.countActiveShopCooperations(1001L)),
                shopBlocker("店铺还有 3 笔合作结算没到账", d -> d.countUnpaidShopCoopSettlements(1001L)),
                shopBlocker("店铺还有 3 笔合作保证金没处理完", d -> d.countPendingShopDeposits(1001L)),
                shopBlocker("店铺还有 3 笔收入没结算到账", d -> d.countUnpaidShopShares(1001L)),
                shopBlocker("店铺还有 3 个月的核销款没打款", d -> d.countUnpaidShopPayableMonths(1001L)),
                shopBlocker("店铺还有 3 张顾客已领取的优惠券没到期", d -> d.countUsableShopCoupons(1001L)),
                shopBlocker("店铺还有 3 笔订单或退款没完成", d -> d.countUnfinishedShopOrders(1001L)),
                shopBlocker("店铺还有 3 个顾客预约没完成", d -> d.countBookedShopReservations(1001L)));
    }

    private static org.junit.jupiter.params.provider.Arguments shopBlocker(String text,
            java.util.function.ToIntFunction<AccountDeregistrationMapper> count) {
        return org.junit.jupiter.params.provider.Arguments.of(text, count);
    }

    @org.junit.jupiter.params.ParameterizedTest(name = "{0}")
    @org.junit.jupiter.params.provider.MethodSource("shopBlockers")
    void eachOutstandingShopItemBlocksApplyAndExecution(String text,
            java.util.function.ToIntFunction<AccountDeregistrationMapper> count) {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        AccountDeregistrationServiceImpl service = shopOwner(d, mock(PlatformTransactionManager.class), shop(77L));
        when(count.applyAsInt(d)).thenReturn(3);

        assertEquals(java.util.List.of(text), service.precheck(1001L).getBlockers());
        assertEquals("BLOCKED", service.apply(1001L).getStatus());
        assertEquals(0, service.executeDue(new Date()));

        verify(d).markFailed(eq(9L), eq("执行期阻断:" + text), any(Date.class));
        verify(d, never()).anonymizeMember(anyLong());
        IMmsMerchantService shops = (IMmsMerchantService) ReflectionTestUtils.getField(service, "merchantService");
        verify(shops, never()).deleteMmsMerchantById(anyLong());
    }

    @Test
    void paidShopPurchaseDoesNotBlockButUnpaidOrRefundingOneDoes() {
        AccountDeregistrationServiceImpl service = shopOwner(mock(AccountDeregistrationMapper.class),
                mock(PlatformTransactionManager.class), shop(77L));
        OmsOrderMapper orders = (OmsOrderMapper) ReflectionTestUtils.getField(service, "orderMapper");
        OmsOrder purchase = new OmsOrder();
        purchase.setBizType("premium_template");
        purchase.setStatus(1L);
        when(orders.selectOmsOrderList(any(OmsOrder.class))).thenReturn(Collections.singletonList(purchase));
        assertEquals("ELIGIBLE", service.precheck(1001L).getStatus());

        purchase.setAftersaleStatus(2L);
        assertEquals("BLOCKED", service.precheck(1001L).getStatus());
        purchase.setAftersaleStatus(null);
        purchase.setStatus(0L);
        assertEquals("BLOCKED", service.precheck(1001L).getStatus());
        purchase.setStatus(1L);
        purchase.setBizType(null);
        assertEquals("BLOCKED", service.precheck(1001L).getStatus());
    }

    @Test
    void executeDueDeletesEveryOwnedShopThenAnonymizesMember() {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        AccountDeregistrationServiceImpl service = shopOwner(d, mock(PlatformTransactionManager.class), shop(77L), shop(78L));
        IMmsMerchantService shops = (IMmsMerchantService) ReflectionTestUtils.getField(service, "merchantService");
        when(shops.deleteMmsMerchantById(anyLong())).thenReturn(1);

        assertEquals("ELIGIBLE", service.precheck(1001L).getStatus());
        assertEquals(1, service.executeDue(new Date()));

        IAppSessionRegistryService registry = (IAppSessionRegistryService)
                ReflectionTestUtils.getField(service, "appSessionRegistryService");
        InOrder order = inOrder(registry, shops, d);
        order.verify(registry).beginMemberMutation(1001L);
        order.verify(shops).deleteMmsMerchantById(77L);
        order.verify(shops).deleteMmsMerchantById(78L);
        order.verify(d).anonymizeMember(1001L);
        order.verify(registry).finishMemberMutationAfterTransaction(1001L, "mutation-1001");
        order.verify(d).complete(eq(9L), any(Date.class));
    }

    @Test
    void shopDeletionFailureRollsBackAndNeverAnonymizes() {
        for (boolean throwing : new boolean[] {true, false}) {
            AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
            PlatformTransactionManager t = mock(PlatformTransactionManager.class);
            AccountDeregistrationServiceImpl service = shopOwner(d, t, shop(77L));
            IMmsMerchantService shops = (IMmsMerchantService) ReflectionTestUtils.getField(service, "merchantService");
            if (throwing) {
                when(shops.deleteMmsMerchantById(77L)).thenThrow(new IllegalStateException("synthetic-failure"));
            }

            assertEquals(0, service.executeDue(new Date()));

            verify(t).rollback(any(TransactionStatus.class));
            verify(d, never()).anonymizeMember(anyLong());
            verify(d, never()).complete(anyLong(), any(Date.class));
            verify(d).markMemberNormal(1001L);
            IAppSessionRegistryService registry = (IAppSessionRegistryService)
                    ReflectionTestUtils.getField(service, "appSessionRegistryService");
            verify(registry).finishMemberMutation(1001L, "mutation-1001");
        }
    }

    @Test
    void precheckSelectsServerOwnedVerificationMethodAndOtherStatesNeverAuthorize() {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper m = mock(UmsMemberMapper.class);
        UmsMember member = new UmsMember(); member.setId(1001L); member.setRole("player");
        when(m.selectUmsMemberById(1001L)).thenReturn(member);
        AccountDeregistrationServiceImpl service = wired(d, m, mock(OmsOrderMapper.class),
                mock(CmsRegistrationMapper.class), mock(ICashWithdrawService.class),
                mock(PlatformTransactionManager.class), mock(AlarmService.class));
        member.setPhone("13800138000"); member.setWxOpenId("owner");
        assertEquals("SMS", service.precheck(1001L).getVerificationMethod());
        member.setPhone(" "); assertEquals("WECHAT", service.precheck(1001L).getVerificationMethod());
        member.setWxOpenId(null); assertEquals("UNAVAILABLE", service.precheck(1001L).getVerificationMethod());
        member.setBalance(BigDecimal.ONE); member.setWxOpenId("owner");
        assertEquals("UNAVAILABLE", service.precheck(1001L).getVerificationMethod());
        when(m.selectUmsMemberById(1001L)).thenReturn(null);
        assertEquals("UNAVAILABLE", service.precheck(1001L).getVerificationMethod());
        assertEquals("UNAVAILABLE", new DeregistrationStatusVO().getVerificationMethod());
    }

    @Test
    void playerViewWithOwnedBusinessesBlocksPrecheckAndApply() {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper m = mock(UmsMemberMapper.class);
        UmsMember player = new UmsMember();
        player.setId(1001L); player.setRole("player"); player.setBalance(BigDecimal.ZERO);
        when(m.selectUmsMemberById(1001L)).thenReturn(player);
        AccountDeregistrationServiceImpl service = wired(d, m, mock(OmsOrderMapper.class),
                mock(CmsRegistrationMapper.class), mock(ICashWithdrawService.class),
                mock(PlatformTransactionManager.class), mock(AlarmService.class));
        ClubMapper clubs = (ClubMapper) ReflectionTestUtils.getField(service, "clubMapper");
        MmsMerchantMapper merchants = (MmsMerchantMapper) ReflectionTestUtils.getField(service, "merchantMapper");
        when(clubs.selectClubsByMemberId(1001L)).thenReturn(Collections.singletonList(new Club()));
        when(merchants.selectMmsMerchantList(any(MmsMerchant.class)))
                .thenReturn(Collections.singletonList(new MmsMerchant()));
        when(d.countUsableShopCoupons(1001L)).thenReturn(2);

        DeregistrationStatusVO precheck = service.precheck(1001L);
        assertEquals("BLOCKED", precheck.getStatus());
        assertEquals(java.util.List.of("店铺还有 2 张顾客已领取的优惠券没到期", "持有俱乐部身份，请先处理俱乐部业务"),
                precheck.getBlockers());
        assertEquals("BLOCKED", service.apply(1001L).getStatus());
        verify(d, never()).insert(any(AccountDeregistration.class));
        verify(d, never()).markMemberPending(anyLong(), any(Date.class), any(Date.class));
        IAppSessionRegistryService registry = (IAppSessionRegistryService)
                ReflectionTestUtils.getField(service, "appSessionRegistryService");
        verify(registry, never()).revokeAll(anyLong());
        ArgumentCaptor<MmsMerchant> scope = ArgumentCaptor.forClass(MmsMerchant.class);
        verify(merchants, org.mockito.Mockito.times(2)).selectMmsMerchantList(scope.capture());
        assertEquals(1001L, scope.getValue().getMemberId());
        assertEquals(0, scope.getValue().getDelFlag());
    }

    @Test
    void executeDueRechecksOwnedBusinessEvenInPlayerView() {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper m = mock(UmsMemberMapper.class);
        PlatformTransactionManager t = mock(PlatformTransactionManager.class);
        AlarmService alarm = mock(AlarmService.class);
        AccountDeregistration due = new AccountDeregistration();
        due.setId(9L); due.setMemberId(1001L); due.setStatus("PENDING");
        due.setExecuteAfter(new Date(0));
        when(d.selectDue(any(Date.class))).thenReturn(Collections.singletonList(due));
        when(d.selectByIdForUpdate(9L)).thenReturn(due);
        when(t.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        UmsMember player = new UmsMember();
        player.setId(1001L); player.setRole("player"); player.setBalance(BigDecimal.ZERO);
        player.setDelFlag(0);
        when(m.selectUmsMemberById(1001L)).thenReturn(player);
        AccountDeregistrationServiceImpl service = wired(d, m, mock(OmsOrderMapper.class),
                mock(CmsRegistrationMapper.class), mock(ICashWithdrawService.class), t, alarm);
        ClubMapper clubs = (ClubMapper) ReflectionTestUtils.getField(service, "clubMapper");
        when(clubs.selectClubsByMemberId(1001L)).thenReturn(Collections.singletonList(new Club()));

        assertEquals(0, service.executeDue(new Date()));
        verify(d, never()).anonymizeMember(anyLong());
        verify(d, never()).complete(anyLong(), any(Date.class));
        verify(d).markMemberNormal(1001L);
        verify(d).markFailed(eq(9L), anyString(), any(Date.class));
        verify(alarm).alarm(anyString(), anyString());
    }

    @Test
    void precheckBlocksPendingWithdraw() {
        AccountDeregistrationMapper deregistrationMapper = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper memberMapper = mock(UmsMemberMapper.class);
        OmsOrderMapper orderMapper = mock(OmsOrderMapper.class);
        CmsRegistrationMapper registrationMapper = mock(CmsRegistrationMapper.class);
        ICashWithdrawService cashWithdrawService = mock(ICashWithdrawService.class);
        UmsMember member = new UmsMember();
        member.setId(1001L);
        member.setBalance(BigDecimal.ZERO);
        when(memberMapper.selectUmsMemberById(1001L)).thenReturn(member);
        when(orderMapper.selectOmsOrderList(any(OmsOrder.class))).thenReturn(Collections.emptyList());
        when(registrationMapper.selectCmsRegistrationList(any(CmsRegistration.class))).thenReturn(Collections.emptyList());
        when(cashWithdrawService.hasPendingWithdraw(1001L)).thenReturn(true);

        AccountDeregistrationServiceImpl service = newService();
        ReflectionTestUtils.setField(service, "deregistrationMapper", deregistrationMapper);
        ReflectionTestUtils.setField(service, "memberMapper", memberMapper);
        ReflectionTestUtils.setField(service, "orderMapper", orderMapper);
        ReflectionTestUtils.setField(service, "registrationMapper", registrationMapper);
        ReflectionTestUtils.setField(service, "cashWithdrawService", cashWithdrawService);
        ReflectionTestUtils.setField(service, "memberWithdrawalService", mock(com.chengyinhub.business.service.IUmsMemberWithdrawalService.class));

        DeregistrationStatusVO status = service.precheck(1001L);

        assertEquals("BLOCKED", status.getStatus());
        assertEquals("存在处理中的提现，请等到账后再申请注销", status.getBlockers().get(0));
    }

    @Test
    void platformPassInFlightOrderBlocksDeregistrationAndFinishedHistoryDoesNot() throws Exception {
        AccountDeregistrationMapper d = mock(AccountDeregistrationMapper.class);
        UmsMemberMapper m = mock(UmsMemberMapper.class);
        PlatformTransactionManager t = mock(PlatformTransactionManager.class);
        AccountDeregistrationServiceImpl service = wired(d, m, mock(OmsOrderMapper.class),
                mock(CmsRegistrationMapper.class), mock(ICashWithdrawService.class), t, mock(AlarmService.class));
        UmsMember member = new UmsMember();
        member.setId(1001L);
        member.setBalance(BigDecimal.ZERO);
        member.setDelFlag(0);
        when(m.selectUmsMemberById(1001L)).thenReturn(member);
        when(d.countBlockingPlatformPassOrders(1001L)).thenReturn(0);

        DeregistrationStatusVO finished = service.precheck(1001L);
        assertEquals("ELIGIBLE", finished.getStatus());
        assertTrue(finished.getBlockers().isEmpty());

        when(d.countBlockingPlatformPassOrders(1001L)).thenReturn(1);
        DeregistrationStatusVO blocked = service.precheck(1001L);
        assertEquals("BLOCKED", blocked.getStatus());
        assertTrue(blocked.getBlockers().contains("存在待支付或退款处理中的通行证订单，请完成后再申请注销"));
        assertEquals("BLOCKED", service.apply(1001L).getStatus());
        verify(d, never()).insert(any(AccountDeregistration.class));

        AccountDeregistration due = new AccountDeregistration();
        due.setId(9L);
        due.setMemberId(1001L);
        due.setStatus("PENDING");
        due.setExecuteAfter(new Date(0));
        when(d.selectDue(any(Date.class))).thenReturn(Collections.singletonList(due));
        when(d.selectByIdForUpdate(9L)).thenReturn(due);
        when(t.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        assertEquals(0, service.executeDue(new Date()));
        verify(d).markMemberNormal(1001L);
        verify(d, never()).anonymizeMember(anyLong());

        String xml = sourceFile("chengyinhub-system/src/main/resources/mapper/business/AccountDeregistrationMapper.xml");
        int at = xml.indexOf("<select id=\"countBlockingPlatformPassOrders\"");
        assertTrue(at >= 0);
        String statement = xml.substring(at, xml.indexOf("</select>", at));
        assertTrue(statement.contains("status = 4 or review_status = 1 or status = 0"), statement);
    }

    private static String sourceFile(String relative) throws Exception {
        java.nio.file.Path cursor = java.nio.file.Paths.get(System.getProperty("user.dir")).toAbsolutePath();
        while (cursor != null) {
            java.nio.file.Path candidate = cursor.resolve(relative);
            if (java.nio.file.Files.isRegularFile(candidate)) {
                return new String(java.nio.file.Files.readAllBytes(candidate), java.nio.charset.StandardCharsets.UTF_8);
            }
            cursor = cursor.getParent();
        }
        throw new IllegalStateException("找不到 " + relative);
    }
}
