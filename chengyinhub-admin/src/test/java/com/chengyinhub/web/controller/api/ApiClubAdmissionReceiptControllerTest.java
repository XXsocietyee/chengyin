package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.mapper.AuthorWriteReceiptMapper;
import com.chengyinhub.business.service.ICapabilityService;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubParticipationGuard;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.support.AuthorWriteReceiptService;
import com.chengyinhub.business.service.support.ClubAdmissionReceiptService;
import com.chengyinhub.common.core.domain.AjaxResult;
import java.util.Map;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.test.util.ReflectionTestUtils;

/** App 原请求头走 /api/club/join 的整条链路:小程序无头不变、有头写一次、回读、入会方式不符整笔拒。 */
class ApiClubAdmissionReceiptControllerTest {
    private static final Long CLUB_ID = 73L, OWNER_ID = 9L, VIEWER_ID = 42L;
    private static final String REQUEST = "0f8fad5b-d9cb-469f-a165-70867728950e";
    private IClubService clubService;
    private IClubMemberService memberService;
    private ApiClubController controller;

    @BeforeEach void setUp() throws Exception {
        clubService = mock(IClubService.class);
        memberService = mock(IClubMemberService.class);
        controller = spy(new ApiClubController());
        doReturn(VIEWER_ID).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "clubService", clubService);
        ReflectionTestUtils.setField(controller, "clubMemberService", memberService);
        ReflectionTestUtils.setField(controller, "clubParticipationGuard", mock(IClubParticipationGuard.class));
        ReflectionTestUtils.setField(controller, "capabilityService", mock(ICapabilityService.class));
        ReflectionTestUtils.setField(controller, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(controller, "wxContentSecurityService", mock(IWxContentSecurityService.class));
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:club_admission_" + java.util.UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        new JdbcTemplate(source).execute("CREATE TABLE app_author_write_receipt (actor_member_id BIGINT, operation VARCHAR(32), request_id VARCHAR(64), request_hash VARCHAR(64), result_json LONGTEXT, PRIMARY KEY(actor_member_id,operation,request_id))");
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/AuthorWriteReceiptMapper.xml"));
        AuthorWriteReceiptMapper mapper = new SqlSessionTemplate(factory.getObject()).getMapper(AuthorWriteReceiptMapper.class);
        ReflectionTestUtils.setField(controller, "clubAdmissionReceiptService", new ClubAdmissionReceiptService(
                new AuthorWriteReceiptService(mapper, new DataSourceTransactionManager(source))));
        Club club = new Club();
        club.setId(CLUB_ID);
        club.setMemberId(OWNER_ID);
        club.setStatus(1L);
        when(clubService.selectClubById(CLUB_ID)).thenReturn(club);
        when(clubService.isJoinPolicySupported()).thenReturn(true);
        when(clubService.selectJoinPolicy(CLUB_ID)).thenReturn(0);
    }

    private static Club body() { Club body = new Club(); body.setId(CLUB_ID); return body; }

    @Test void legacyJoinWithoutHeadersIsUnchanged() {
        when(memberService.requestJoin(eq(CLUB_ID), eq(VIEWER_ID), isNull())).thenReturn(IClubMemberService.JOIN_STATE_JOINED);
        AjaxResult result = controller.join(body(), null, null, null);
        assertEquals(200, result.get("code"));
        assertEquals("joined", ((Map<?, ?>) result.get("data")).get("state"));
        assertNull(result.get("writeReceipt"));
    }

    @Test void originalJoinWritesOnceAndReceiptReadsApplied() {
        when(memberService.requestJoin(eq(CLUB_ID), eq(VIEWER_ID), isNull())).thenReturn(IClubMemberService.JOIN_STATE_JOINED);
        String hash = ClubAdmissionReceiptService.payloadSha256("join", "");
        AjaxResult first = controller.join(body(), REQUEST, "join", hash);
        assertEquals(200, first.get("code"));
        Map<?, ?> fact = (Map<?, ?>) first.get("data");
        assertEquals("APPLIED", fact.get("state"));
        assertEquals("joined", fact.get("membershipState"));
        assertEquals(REQUEST, fact.get("requestId"));
        assertEquals(200, controller.join(body(), REQUEST, "join", hash).get("code"));
        verify(memberService, times(1)).requestJoin(anyLong(), anyLong(), any());

        AjaxResult receipt = controller.admissionReceipt(new ApiClubController.AdmissionReceiptRequest(CLUB_ID, REQUEST, "join", hash));
        assertEquals("APPLIED", ((Map<?, ?>) receipt.get("data")).get("state"));
    }

    @Test void originalApplyOnPublicClubIsRefusedAndNotRecorded() {
        String hash = ClubAdmissionReceiptService.payloadSha256("apply", "你好");
        Club body = body();
        body.setJoinMessage("你好");
        AjaxResult refused = controller.join(body, REQUEST, "apply", hash);
        assertEquals(409, refused.get("code"));
        verify(memberService, never()).requestJoin(anyLong(), anyLong(), any());
        AjaxResult receipt = controller.admissionReceipt(new ApiClubController.AdmissionReceiptRequest(CLUB_ID, REQUEST, "apply", hash));
        assertEquals("UNKNOWN", ((Map<?, ?>) receipt.get("data")).get("state"));
    }

    @Test void partialHeadersAreRejected() {
        assertEquals(400, controller.join(body(), REQUEST, null, null).get("code"));
        assertEquals(400, controller.quit(body(), REQUEST, "join", ClubAdmissionReceiptService.payloadSha256("join", "")).get("code"));
    }

    /** refusal-codes 1226 6.1:App 带原请求头的入会被参与限制拒绝时，403 与原句不变，补 errorCode。 */
    @Test void originalJoinBlockedByParticipationGuardCarriesItsCode() {
        when(memberService.requestJoin(eq(CLUB_ID), eq(VIEWER_ID), isNull())).thenThrow(
                new com.chengyinhub.common.exception.ServiceException("你当前无法参与该俱乐部", 403)
                        .setDetailMessage(com.chengyinhub.business.service.impl.ClubParticipationGuardImpl.CLUB_PARTICIPATION_RESTRICTED));
        String hash = ClubAdmissionReceiptService.payloadSha256("join", "");
        AjaxResult refused = controller.join(body(), REQUEST, "join", hash);
        assertEquals(403, refused.get("code"));
        assertEquals("你当前无法参与该俱乐部", refused.get("msg"));
        assertEquals("CLUB_PARTICIPATION_RESTRICTED", refused.get("errorCode"));
        AjaxResult receipt = controller.admissionReceipt(new ApiClubController.AdmissionReceiptRequest(CLUB_ID, REQUEST, "join", hash));
        assertEquals("UNKNOWN", ((Map<?, ?>) receipt.get("data")).get("state"));
    }
}
