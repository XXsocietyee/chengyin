package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsPromoCode;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.dto.RegistrationRequest;
import com.chengyinhub.business.mapper.CmsPromoCodeMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.OmsTicketMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.platformpass.PlatformPassService;
import com.chengyinhub.business.service.ICmsPromoCodeService;
import com.chengyinhub.business.service.IPerkLedgerService;
import com.chengyinhub.business.service.IProductRoleService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collections;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 1.05 审查 A#3 / A#4:新人券只在真正压低价格时套用;未支付关单 / 取消把券退回未使用。
 */
class NewcomerPromoRestoreTest {

    private static final Long MEMBER_ID = 88L;
    private static final Long TOPIC_ID = 500L;
    private static final Long REG = 9007L;
    private static final String CODE = "CYNEW001";

    // ------------------------------------------------------------ A#3 下单 / 报价不该套用

    @Test
    void passCoveredZeroOrderKeepsNewcomerCodeUnused() {
        Fixture f = fixture(new BigDecimal("9.90"));
        PlatformPassService pass = mock(PlatformPassService.class);
        when(pass.coverage(eq(MEMBER_ID), eq(TOPIC_ID), any(Date.class)))
                .thenReturn(new PlatformPassService.Coverage(77L, new Date(System.currentTimeMillis() + 86_400_000L)));
        ReflectionTestUtils.setField(f.service, "platformPassService", pass);

        List<CmsRegistration> created = f.service.create(MEMBER_ID, request(), null, null);

        assertEquals(0, BigDecimal.ZERO.compareTo(created.get(0).getPayableAmount()));
        verify(f.promo, never()).consumeOrThrow(anyString(), anyLong(), anyLong(), anyString());
    }

    @Test
    void priceNotAboveFixedPriceKeepsCodeUnused() {
        Fixture f = fixture(new BigDecimal("1.00"));

        List<CmsRegistration> created = f.service.create(MEMBER_ID, request(), null, null);

        assertEquals(0, new BigDecimal("1.00").compareTo(created.get(0).getPayableAmount()));
        verify(f.promo, never()).consumeOrThrow(anyString(), anyLong(), anyLong(), anyString());
    }

    @Test
    void paidTopicAboveFixedPriceStillAppliesAndConsumes() {
        Fixture f = fixture(new BigDecimal("9.90"));

        List<CmsRegistration> created = f.service.create(MEMBER_ID, request(), null, null);

        assertEquals(0, new BigDecimal("1.00").compareTo(created.get(0).getPayableAmount()));
        verify(f.promo).consumeOrThrow(CODE, MEMBER_ID, REG, created.get(0).getRegistrationNo());
    }

    @Test
    void quoteDoesNotMarkPromoAppliedWhenPriceIsNotAboveFixedPrice() {
        Fixture covered = fixture(new BigDecimal("9.90"));
        PlatformPassService pass = mock(PlatformPassService.class);
        when(pass.coverage(eq(MEMBER_ID), eq(TOPIC_ID), any(Date.class)))
                .thenReturn(new PlatformPassService.Coverage(77L, new Date(System.currentTimeMillis() + 86_400_000L)));
        ReflectionTestUtils.setField(covered.service, "platformPassService", pass);
        when(covered.topics.selectCmsTopicById(TOPIC_ID)).thenReturn(covered.topic);
        var zero = covered.service.quoteRegistration(MEMBER_ID, request());
        assertEquals(0, BigDecimal.ZERO.compareTo(zero.getPayAmount()));
        assertTrue(zero.getPromoCodeApplied() == null || !zero.getPromoCodeApplied());

        Fixture paid = fixture(new BigDecimal("9.90"));
        when(paid.topics.selectCmsTopicById(TOPIC_ID)).thenReturn(paid.topic);
        var one = paid.service.quoteRegistration(MEMBER_ID, request());
        assertEquals(0, new BigDecimal("1.00").compareTo(one.getPayAmount()));
        assertEquals(Boolean.TRUE, one.getPromoCodeApplied());
    }

    // ------------------------------------------------------------ A#4 未支付关单退回

    @Test
    void expiredUnpaidCloseRestoresCode() {
        Close c = close();
        when(c.registrations.closeExpired(eq(REG), anyString(), eq(4))).thenReturn(1);
        when(c.registrations.selectCmsRegistrationById(REG)).thenReturn(unpaid());

        assertTrue(c.service.closeExpiredOne(REG));

        verify(c.promo).restoreForUnpaidClose(REG, MEMBER_ID);
    }

    @Test
    void expiredPayingCloseRestoresCode() {
        Close c = close();
        when(c.registrations.closeExpiredPaying(eq(REG), anyString(), eq(4))).thenReturn(1);
        when(c.registrations.selectCmsRegistrationById(REG)).thenReturn(unpaid());

        assertTrue(c.service.settlePayingOne(REG, "ORGANIZER_CANCEL", "payment-reconcile-task", 4));

        verify(c.promo).restoreForUnpaidClose(REG, MEMBER_ID);
    }

    @Test
    void userCancelUnpaidRestoresCode() {
        Close c = close();
        when(c.registrations.selectCmsRegistrationById(REG)).thenReturn(unpaid());
        when(c.registrations.cancelUnpaidIfActive(REG, MEMBER_ID, "张三")).thenReturn(1);

        assertTrue(c.service.cancelRegistration(REG, MEMBER_ID, "张三"));

        verify(c.promo).restoreForUnpaidClose(REG, MEMBER_ID);
    }

    @Test
    void paidOrderNeverRestores() {
        Close c = close();
        // 关单任务:条件更新只认未支付,已支付单 0 行
        when(c.registrations.closeExpired(eq(REG), anyString(), eq(4))).thenReturn(0);
        when(c.registrations.closeExpiredPaying(eq(REG), anyString(), eq(4))).thenReturn(0);
        CmsRegistration paid = unpaid();
        paid.setPaymentStatus(2);
        when(c.registrations.selectCmsRegistrationById(REG)).thenReturn(paid);

        assertFalse(c.service.closeExpiredOne(REG));
        assertFalse(c.service.settlePayingOne(REG, "ORGANIZER_CANCEL", "payment-reconcile-task", 4));
        assertThrows(RuntimeException.class, () -> c.service.cancelRegistration(REG, MEMBER_ID, "张三"));

        verify(c.promo, never()).restoreForUnpaidClose(anyLong(), anyLong());
    }

    @Test
    void doubleCloseRestoresOnce() {
        Close c = close();
        when(c.registrations.closeExpired(eq(REG), anyString(), eq(4))).thenReturn(1, 0);
        when(c.registrations.selectCmsRegistrationById(REG)).thenReturn(unpaid());

        assertTrue(c.service.closeExpiredOne(REG));
        assertFalse(c.service.closeExpiredOne(REG));

        verify(c.promo, times(1)).restoreForUnpaidClose(REG, MEMBER_ID);
    }

    @Test
    void promoServiceRestoreIsConditionalAndIdempotent() throws Exception {
        CmsPromoCodeMapper mapper = mock(CmsPromoCodeMapper.class);
        CmsPromoCodeServiceImpl service = new CmsPromoCodeServiceImpl();
        ReflectionTestUtils.setField(service, "promoCodeMapper", mapper);
        when(mapper.restoreUsedByRegistration(REG, MEMBER_ID)).thenReturn(1, 0);

        assertTrue(service.restoreForUnpaidClose(REG, MEMBER_ID));
        assertFalse(service.restoreForUnpaidClose(REG, MEMBER_ID));
        assertFalse(service.restoreForUnpaidClose(null, MEMBER_ID));
        assertFalse(service.restoreForUnpaidClose(REG, null));
        verify(mapper, times(2)).restoreUsedByRegistration(REG, MEMBER_ID);

        // SQL 必须是条件更新:只退本单、本人的已用绑定码
        String xml = Files.readString(Path.of("..", "chengyinhub-system", "src", "main", "resources",
                "mapper", "business", "CmsPromoCodeMapper.xml"), StandardCharsets.UTF_8);
        int at = xml.indexOf("id=\"restoreUsedByRegistration\"");
        assertTrue(at > 0);
        String sql = xml.substring(at, xml.indexOf("</update>", at));
        assertTrue(sql.contains("where used_registration_id = #{registrationId}"));
        assertTrue(sql.contains("and status = 1"));
        assertTrue(sql.contains("and used_member_id = #{memberId}"));
        assertTrue(sql.contains("and assigned_member_id = #{memberId}"));
    }

    // ------------------------------------------------------------ fixtures

    private static RegistrationRequest request() {
        RegistrationRequest r = new RegistrationRequest();
        r.setOwnerType(1);
        r.setOwnerId(TOPIC_ID);
        r.setRealName("张三");
        r.setPhone("18800000000");
        r.setPromoCode(CODE);
        return r;
    }

    private Fixture fixture(BigDecimal selfPlayPrice) {
        Fixture f = new Fixture();
        CmsTopic topic = new CmsTopic();
        topic.setId(TOPIC_ID);
        topic.setStatus(1);
        topic.setUserStatus(1);
        topic.setDelFlag(0);
        topic.setLifecycle(3);
        topic.setSellingStartedAt(new Date(System.currentTimeMillis() - 60_000L));
        topic.setSaleEndAt(new Date(System.currentTimeMillis() + 86_400_000L));
        topic.setSelfPlay(1);
        topic.setSelfPlayPrice(selfPlayPrice);
        topic.setFeePlatformRate(new BigDecimal("0.1000"));
        when(f.topics.selectCmsTopicByIdForUpdate(TOPIC_ID)).thenReturn(topic);
        f.topic = topic;
        when(f.roles.isPlatformOwned(TOPIC_ID)).thenReturn(true);
        UmsMember member = new UmsMember();
        member.setId(MEMBER_ID);
        member.setStatus(1L);
        member.setDelFlag(0);
        member.setPoint(0L);
        when(f.members.selectUmsMemberById(MEMBER_ID)).thenReturn(member);
        when(f.registrations.selectLiveSelfPlayPasses(TOPIC_ID, MEMBER_ID)).thenReturn(Collections.emptyList());
        when(f.registrations.insertCmsRegistration(any(CmsRegistration.class)))
                .thenAnswer(i -> { ((CmsRegistration) i.getArgument(0)).setId(REG); return 1; });
        CmsPromoCode code = new CmsPromoCode();
        code.setCode(CODE);
        code.setFixedPrice(new BigDecimal("1.00"));
        code.setStatus(CmsPromoCode.STATUS_UNUSED);
        code.setAssignedMemberId(MEMBER_ID);
        when(f.promo.validateAvailable(CODE, MEMBER_ID)).thenReturn(code);

        f.service = new CmsRegistrationServiceImpl();
        ReflectionTestUtils.setField(f.service, "cmsRegistrationMapper", f.registrations);
        ReflectionTestUtils.setField(f.service, "cmsTopicMapper", f.topics);
        ReflectionTestUtils.setField(f.service, "umsMemberMapper", f.members);
        ReflectionTestUtils.setField(f.service, "productRoleService", f.roles);
        ReflectionTestUtils.setField(f.service, "promoCodeService", f.promo);
        return f;
    }

    private static class Fixture {
        final CmsRegistrationMapper registrations = mock(CmsRegistrationMapper.class);
        final CmsTopicMapper topics = mock(CmsTopicMapper.class);
        final UmsMemberMapper members = mock(UmsMemberMapper.class);
        final IProductRoleService roles = mock(IProductRoleService.class);
        final ICmsPromoCodeService promo = mock(ICmsPromoCodeService.class);
        CmsTopic topic;
        CmsRegistrationServiceImpl service;
    }

    private static CmsRegistration unpaid() {
        CmsRegistration r = new CmsRegistration();
        r.setId(REG);
        r.setOwnerType(1L);
        r.setOwnerId(TOPIC_ID);
        r.setRegistrationNo("T9007");
        r.setMemberId(MEMBER_ID);
        r.setOrderNum(1L);
        r.setPaymentStatus(0);
        r.setVerificationStatus(0);
        r.setRegistrationStatus(1);
        r.setPointUsed(0L);
        r.setPointsReturned(0);
        return r;
    }

    private Close close() {
        Close c = new Close();
        c.service = new CmsRegistrationServiceImpl();
        ReflectionTestUtils.setField(c.service, "cmsRegistrationMapper", c.registrations);
        ReflectionTestUtils.setField(c.service, "omsTicketMapper", mock(OmsTicketMapper.class));
        ReflectionTestUtils.setField(c.service, "umsMemberMapper", mock(UmsMemberMapper.class));
        ReflectionTestUtils.setField(c.service, "perkLedgerService", mock(IPerkLedgerService.class));
        ReflectionTestUtils.setField(c.service, "promoCodeService", c.promo);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        CmsTopic topic = new CmsTopic();
        topic.setId(TOPIC_ID);
        when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(topic);
        RegistrationScopeFixture.currentReads(c.registrations, null, topics);
        ReflectionTestUtils.setField(c.service, "cmsTopicMapper", topics);
        ReflectionTestUtils.setField(c.service, "verifiedPaymentFacts", mock(WechatVerifiedPaymentFactService.class));
        return c;
    }

    private static class Close {
        final CmsRegistrationMapper registrations = mock(CmsRegistrationMapper.class);
        final ICmsPromoCodeService promo = mock(ICmsPromoCodeService.class);
        CmsRegistrationServiceImpl service;
    }
}
