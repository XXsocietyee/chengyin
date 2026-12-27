package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.vo.TopicInfoVO;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.service.ICmsTopicChapterService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IOmsTicketService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IViewCollaboratorsService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 主题详情(info-to-user)下发主题外观 lookJson:路线地图据此取底图与配色。
 *
 * <p>look_json 不在通用列清单里,由 selectLookJsonById 单独读、原样字符串下发;
 * 未配置 = null;调用者看不到的主题(详情查询返回 null)不读外观。
 */
class ApiTopicInfoLookJsonDeliveryTest {

    private static final long VIEWER = 901L;
    private static final long TOPIC_ID = 7001L;
    private static final String LOOK = "{\"style\":\"PAPER\",\"transition\":\"fade\"}";

    private CmsTopic topic() {
        CmsTopic topic = new CmsTopic();
        topic.setId(TOPIC_ID);
        topic.setMemberId(VIEWER);
        topic.setDelFlag(0);
        topic.setStatus(0);
        topic.setUserStatus(0);
        topic.setProductType(1);
        topic.setPublishMode("pro");
        topic.setLifecycle(0);
        topic.setName("测试主题");
        return topic;
    }

    /** 存了外观:原样字符串下发,序列化后的响应里带 lookJson 键。 */
    @Test
    void topicInfo_deliversStoredLookJsonUnchanged() throws Exception {
        CmsTopicMapper mapper = mock(CmsTopicMapper.class);
        when(mapper.selectLookJsonById(TOPIC_ID)).thenReturn(LOOK);

        AjaxResult result = topicInfo(topic(), mapper);

        assertEquals(200, result.get(AjaxResult.CODE_TAG), result.toString());
        TopicInfoVO data = (TopicInfoVO) result.get("data");
        assertEquals(LOOK, data.getLookJson());
        assertEquals("测试主题", data.getName(), "已有字段不能被挤掉");
        JsonNode json = new ObjectMapper().valueToTree(data);
        assertTrue(json.has("lookJson"));
        assertEquals(LOOK, json.get("lookJson").asText());
    }

    /** 没存外观 = null,客户端按黑底兜底。 */
    @Test
    void topicInfo_withoutStoredLook_deliversNull() {
        CmsTopicMapper mapper = mock(CmsTopicMapper.class);
        when(mapper.selectLookJsonById(TOPIC_ID)).thenReturn(null);

        AjaxResult result = topicInfo(topic(), mapper);

        assertEquals(200, result.get(AjaxResult.CODE_TAG), result.toString());
        assertNull(((TopicInfoVO) result.get("data")).getLookJson());
    }

    /** 可见性闸没放行(详情查询返回 null):404,且不去读外观。 */
    @Test
    void topicInfo_invisibleTopic_neverReadsLook() {
        CmsTopicMapper mapper = mock(CmsTopicMapper.class);

        AjaxResult result = topicInfo(null, mapper);

        assertEquals(404, result.get(AjaxResult.CODE_TAG), result.toString());
        verify(mapper, never()).selectLookJsonById(anyLong());
    }

    /**
     * 路线时区只取已发布修订冻结的值(草稿合同里另一个时区不算);路线的票带同一时区与 UTC 时刻,
     * 时间文本仍是中国时间。洛杉矶冬令时与夏令时各一张票。
     */
    @Test
    void topicInfo_sendsThePublishedRouteZoneOnThePageAndOnItsTickets() throws Exception {
        CmsTopicMapper mapper = mock(CmsTopicMapper.class);
        com.chengyinhub.business.domain.vo.TopicContentRevisionView published =
                new com.chengyinhub.business.domain.vo.TopicContentRevisionView();
        published.setId(1L);
        published.setPublicManifestJson("{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"US\","
                + "\"cityCode\":null,\"timezone\":\"America/Los_Angeles\"}}");
        when(mapper.selectLatestContentRevisionHeader(TOPIC_ID)).thenReturn(published);
        CmsTopic topic = topic();
        topic.setContentContractJson("{\"placeCountryCode\":\"US\",\"placeTimezone\":\"America/New_York\"}");
        topic.setStartDate(new java.util.Date(1_798_761_600_000L)); // 2027-01-01 08:00 +08:00 = 洛杉矶 12-31 16:00
        com.chengyinhub.business.domain.OmsTicket winter = new com.chengyinhub.business.domain.OmsTicket();
        winter.setId(1L);
        winter.setStartTime(new java.util.Date(1_798_761_600_000L));
        com.chengyinhub.business.domain.OmsTicket summer = new com.chengyinhub.business.domain.OmsTicket();
        summer.setId(2L);
        summer.setSignupDeadline(new java.util.Date(1_814_400_000_000L)); // 2027-07-01 08:00 +08:00

        AjaxResult result = topicInfo(topic, mapper, java.util.Arrays.asList(winter, summer));

        JsonNode json = new ObjectMapper().valueToTree(result.get("data"));
        assertEquals("America/Los_Angeles", json.get("timezone").asText(), "已发布版本的时区,不是草稿里的纽约");
        assertEquals("2027-01-01T00:00:00Z", json.get("startAtUtc").asText());
        assertTrue(json.get("endAtUtc").isNull());
        JsonNode tickets = json.get("omsTicketList");
        assertEquals("America/Los_Angeles", tickets.get(0).get("timezone").asText());
        assertEquals("2027-01-01T00:00:00Z", tickets.get(0).get("startAtUtc").asText());
        assertEquals("2027-07-01T00:00:00Z", tickets.get(1).get("signupDeadlineUtc").asText());
    }

    /** 没有发布修订(或修订没冻结时区):timezone = null,不猜,不回读草稿。 */
    @Test
    void topicInfo_withoutAPublishedZone_sendsNull() throws Exception {
        CmsTopicMapper mapper = mock(CmsTopicMapper.class);
        CmsTopic topic = topic();
        topic.setContentContractJson("{\"placeCountryCode\":\"US\",\"placeTimezone\":\"America/New_York\"}");

        AjaxResult result = topicInfo(topic, mapper);

        JsonNode json = new ObjectMapper().valueToTree(result.get("data"));
        assertTrue(json.has("timezone") && json.get("timezone").isNull());
        assertTrue(json.get("startAtUtc").isNull());
    }

    /** topicInfo 的最小依赖集:空章节/无票/无报名,足够走到组装 TopicInfoVO 并返回。 */
    private AjaxResult topicInfo(CmsTopic topic, CmsTopicMapper mapper) {
        return topicInfo(topic, mapper, Collections.emptyList());
    }

    private AjaxResult topicInfo(CmsTopic topic, CmsTopicMapper mapper,
                                 java.util.List<com.chengyinhub.business.domain.OmsTicket> tickets) {
        ICmsTopicService topicService = mock(ICmsTopicService.class);
        when(topicService.selectCmsTopicDetailById(TOPIC_ID, VIEWER)).thenReturn(topic);
        ApiTopicController controller = spy(new ApiTopicController());
        ReflectionTestUtils.setField(controller, "merchantBusinessStatusService",
                mock(com.chengyinhub.business.service.IMerchantBusinessStatusService.class));
        doReturn(VIEWER).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "cmsTopicService", topicService);
        ReflectionTestUtils.setField(controller, "cmsTopicMapper", mapper);
        ICmsTopicChapterService chapterService = mock(ICmsTopicChapterService.class);
        when(chapterService.selectCmsTopicChapterList(any())).thenReturn(Collections.emptyList());
        ReflectionTestUtils.setField(controller, "cmsTopicChapterService", chapterService);
        ReflectionTestUtils.setField(controller, "cmsTopicNodeService", mock(ICmsTopicNodeService.class));
        IOmsTicketService ticketService = mock(IOmsTicketService.class);
        when(ticketService.selectOmsTicketList(any())).thenReturn(tickets);
        ReflectionTestUtils.setField(controller, "omsTicketService", ticketService);
        ReflectionTestUtils.setField(controller, "viewCollaboratorsService", mock(IViewCollaboratorsService.class));
        ReflectionTestUtils.setField(controller, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(controller, "cmsRegistrationMerchantService",
                mock(com.chengyinhub.business.service.ICmsRegistrationMerchantService.class));
        ReflectionTestUtils.setField(controller, "umsCommentService",
                mock(com.chengyinhub.business.service.IUmsCommentService.class));
        ReflectionTestUtils.setField(controller, "commentService",
                mock(com.chengyinhub.business.service.IViewCommentService.class));
        ReflectionTestUtils.setField(controller, "viewRegistrationService",
                mock(com.chengyinhub.business.service.IViewRegistrationService.class));
        ReflectionTestUtils.setField(controller, "cmsActivityService",
                mock(com.chengyinhub.business.service.ICmsActivityService.class));
        ReflectionTestUtils.setField(controller, "cmsRegistrationMapper",
                mock(com.chengyinhub.business.mapper.CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(controller, "playerNodeProgressService",
                mock(com.chengyinhub.business.service.IPlayerNodeProgressService.class));

        ReflectionTestUtils.setField(controller, "productRoleService", productRoles);
        ReflectionTestUtils.setField(controller, "cmsRegistrationService", registrations);
        return controller.topicInfo(String.valueOf(TOPIC_ID));
    }

    private final com.chengyinhub.business.service.IProductRoleService productRoles =
            mock(com.chengyinhub.business.service.IProductRoleService.class);
    private final com.chengyinhub.business.service.ICmsRegistrationService registrations =
            mock(com.chengyinhub.business.service.ICmsRegistrationService.class);

    /** 平台路线才下发 PLATFORM;有别人多人票席位的人按已购买看,不再向他卖同一条。 */
    @Test
    void topicInfo_marksPlatformRouteAndSharedSeatHolder() {
        TopicInfoVO plain = (TopicInfoVO) topicInfo(topic(), mock(CmsTopicMapper.class)).get("data");
        assertNull(plain.getContentPublisherType());
        assertEquals(0, plain.getIsSignUp().intValue());

        when(productRoles.isPlatformOwned(TOPIC_ID)).thenReturn(true);
        when(registrations.holdsSharedPlayRight(VIEWER, TOPIC_ID)).thenReturn(true);
        TopicInfoVO held = (TopicInfoVO) topicInfo(topic(), mock(CmsTopicMapper.class)).get("data");
        assertEquals("PLATFORM", held.getContentPublisherType());
        assertEquals(1, held.getIsSignUp().intValue());
    }
}
