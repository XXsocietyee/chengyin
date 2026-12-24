package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.vo.PublicTopicListVO;
import com.chengyinhub.business.domain.vo.TopicBundleSubmitResultVO;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IMapGeocodeService;
import com.chengyinhub.business.service.IOmsTicketService;
import com.chengyinhub.business.service.impl.CmsTopicServiceImpl;
import com.chengyinhub.business.service.impl.MemberIdentityService;
import com.chengyinhub.common.core.domain.AjaxResult;
import java.util.Arrays;
import java.util.Collections;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

/** 发布时城市空着,就按第一站的位置填;填过的不动,地图问不到也不挡发布。 */
class ApiTopicPublishCityTest {

    private ApiTopicController controller;
    private final ICmsTopicService topics = mock(ICmsTopicService.class);
    private final ICmsTopicNodeService nodes = mock(ICmsTopicNodeService.class);
    private final IMapGeocodeService map = mock(IMapGeocodeService.class);
    private final CmsTopic draft = new CmsTopic();

    @BeforeEach
    void setUp() {
        controller = com.chengyinhub.business.service.author.AuthorClearGateFixtures.cleared(spy(new ApiTopicController()));
        doReturn(901L).when(controller).getAppUserId();
        IOmsTicketService tickets = mock(IOmsTicketService.class);
        when(tickets.selectOmsTicketList(any())).thenReturn(Collections.emptyList());
        ReflectionTestUtils.setField(controller, "cmsTopicService", topics);
        ReflectionTestUtils.setField(controller, "cmsTopicNodeService", nodes);
        ReflectionTestUtils.setField(controller, "omsTicketService", tickets);
        ReflectionTestUtils.setField(controller, "memberIdentityService", mock(MemberIdentityService.class));
        ReflectionTestUtils.setField(controller, "mapGeocodeService", map);
        draft.setId(7001L); draft.setMemberId(901L); draft.setPublishMode("pro");
        when(topics.selectCmsTopicById(7001L)).thenReturn(draft);
        when(topics.selectTopicIsDraft(7001L)).thenReturn(1);
        when(topics.publishDraftWithReview(7001L, 901L, null)).thenReturn(
                new TopicBundleSubmitResultVO(7001L, 901L, "PENDING", Collections.singletonList(71L)));
        when(nodes.selectCmsTopicNodeList(any())).thenReturn(Arrays.asList(stop(null, null), stop("121.490", "31.238"), stop("116.391", "39.907")));
    }

    private static CmsTopicNode stop(String longitude, String latitude) {
        CmsTopicNode node = new CmsTopicNode();
        node.setTopicId(7001L); node.setLongitude(longitude); node.setLatitude(latitude);
        return node;
    }

    private void publishes() { assertEquals(200, controller.publishDraft("7001", null).get(AjaxResult.CODE_TAG)); }

    @Test void emptyCityComesFromTheFirstLocatedStopBeforePublishing() {
        when(map.resolveCity(121.490, 31.238)).thenReturn("上海市");
        publishes();
        org.mockito.InOrder order = inOrder(topics);
        order.verify(topics).fillCityCode(7001L, 901L, "310100");
        order.verify(topics).publishDraftWithReview(7001L, 901L, null);
        verify(nodes).selectCmsTopicNodeList(any());   // 站点只查一次:审文字和填城市用同一份
    }

    @Test void theAuthorsCityStays() {
        draft.setCityCode("110100");
        publishes();
        verifyNoInteractions(map);
        verify(topics, never()).fillCityCode(anyLong(), anyLong(), anyString());
    }

    @Test void unknownCityStaysEmptyAndPublishingGoesOn() {
        for (String city : new String[]{null, "某某市"}) {
            when(map.resolveCity(anyDouble(), anyDouble())).thenReturn(city);
            publishes();
        }
        verify(topics, never()).fillCityCode(anyLong(), anyLong(), anyString());
    }

    @Test void onlyTheOwnersEmptyCityIsWritten() {
        CmsTopicMapper mapper = mock(CmsTopicMapper.class);
        CmsTopicServiceImpl service = new CmsTopicServiceImpl();
        ReflectionTestUtils.setField(service, "cmsTopicMapper", mapper);
        when(mapper.selectCmsTopicByIdForUpdate(7001L)).thenReturn(draft);
        service.fillCityCode(7001L, 902L, "310100");
        draft.setCityCode("110100");
        service.fillCityCode(7001L, 901L, "310100");
        verify(mapper, never()).updateCmsTopic(any());
        draft.setCityCode(" ");
        service.fillCityCode(7001L, 901L, "310100");
        ArgumentCaptor<CmsTopic> patch = ArgumentCaptor.forClass(CmsTopic.class);
        verify(mapper).updateCmsTopic(patch.capture());
        assertEquals("310100", patch.getValue().getCityCode());
    }

    @Test void cityNamesAndTheAuthorsChoice() {
        assertEquals("310100", PublicTopicListVO.cityCodeOf("上海市"));
        assertEquals("810000", PublicTopicListVO.cityCodeOf("香港特别行政区"));
        assertNull(PublicTopicListVO.cityCodeOf("某某市"));
        assertEquals("330100", PublicTopicListVO.requireCityCode("330100"));
        assertNull(PublicTopicListVO.requireCityCode(""));
        assertThrows(IllegalArgumentException.class, () -> PublicTopicListVO.requireCityCode("999999"));
    }
}
