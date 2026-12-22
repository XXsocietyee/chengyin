package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.dto.TopicCreateDTO;
import com.chengyinhub.business.domain.dto.TopicUpdateDTO;
import com.chengyinhub.business.service.ICapabilityGuard;
import com.chengyinhub.business.service.ICmsTopicChapterService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IQuotaService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.IWxContentSecurityService.PictureCheck;
import com.chengyinhub.business.service.support.TopicTextSafety;
import com.chengyinhub.common.constant.ProductType;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 主题建/改带图、作者没有小程序 openid:图片在建题/改题(事务)之前审。全过 = 照常发布;违规 = 不保存、按违规拒绝;
 * 没结论 = 与改动前一样保存后留置(MEDIA_UNCHECKED)。微信能审的人不经过这里。
 */
class ApiTopicPostPhotoTest {

    private static final long MEMBER = 902L;
    private static final long TOPIC = 7002L;
    private static final String COVER = "media-asset:1";
    private static final String GALLERY = "media-asset:2,media-asset:3";

    private ApiTopicController controller;
    private ICmsTopicService topicService;
    private IWxContentSecurityService security;
    private UmsMember actor;

    @BeforeEach
    void setUp() {
        controller = spy(new ApiTopicController());
        topicService = mock(ICmsTopicService.class);
        security = mock(IWxContentSecurityService.class);
        doReturn(MEMBER).when(controller).getAppUserId();
        doReturn("publisher902").when(controller).getAppUserName();
        IQuotaService quotaService = mock(IQuotaService.class);
        when(quotaService.checkCreate(anyLong(), anyString())).thenReturn(null);
        when(quotaService.checkNodesPerTheme(anyLong(), anyInt())).thenReturn(null);
        when(quotaService.runWithThemeOnlineGuard(anyLong(), any(), any())).thenAnswer(
                call -> ((java.util.function.Supplier<?>) call.getArgument(2)).get());
        // iPhone-only 作者:没有小程序 openid,文本由第二通道审(这里直接回通过)。
        actor = new UmsMember();
        actor.setWxOpenId("");
        IUmsMemberService members = mock(IUmsMemberService.class);
        when(members.selectUmsMemberById(any())).thenReturn(actor);
        when(security.canCheckTextWithoutOpenid()).thenReturn(true);
        when(security.checkText(anyString(), any())).thenReturn(null);
        when(security.canSubmitMedia("")).thenReturn(false);
        ReflectionTestUtils.setField(controller, "cmsTopicService", topicService);
        ReflectionTestUtils.setField(controller, "quotaService", quotaService);
        ReflectionTestUtils.setField(controller, "wxContentSecurityService", security);
        ReflectionTestUtils.setField(controller, "memberIdentityService",
                mock(com.chengyinhub.business.service.impl.MemberIdentityService.class));
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        ReflectionTestUtils.setField(controller, "capabilityGuard", mock(ICapabilityGuard.class));
        ReflectionTestUtils.setField(controller, "merchantAccessService", mock(IMerchantAccessService.class));
        ReflectionTestUtils.setField(controller, "cmsTopicChapterService", mock(ICmsTopicChapterService.class));
        ReflectionTestUtils.setField(controller, "cmsTopicNodeService", mock(ICmsTopicNodeService.class));
        TopicContentSafetyTestFixtures.wire(controller, security);
        when(topicService.createTopic(any(), anyLong(), anyString())).thenReturn(TOPIC);
        when(topicService.updateTopicByOwner(any(), anyLong(), anyString())).thenReturn(TOPIC);
        CmsTopic saved = new CmsTopic();
        saved.setId(TOPIC);
        saved.setMemberId(MEMBER);
        saved.setName("城市漫步");
        saved.setImgUrl(COVER);
        when(topicService.selectCmsTopicById(TOPIC)).thenReturn(saved);
    }

    private TopicCreateDTO createDto() {
        TopicCreateDTO dto = new TopicCreateDTO();
        dto.setImgUrl(COVER);
        dto.setImgArr(GALLERY);
        dto.setProductType(ProductType.FREE_EXPLORE);
        dto.setPublishMode("simple");
        dto.setName("城市漫步");
        return dto;
    }

    private TopicUpdateDTO updateDto() {
        TopicUpdateDTO dto = new TopicUpdateDTO();
        dto.setId(TOPIC);
        dto.setName("城市漫步");
        dto.setImgUrl(COVER);
        dto.setImgArr(GALLERY);
        return dto;
    }

    @Test
    void allPhotosPass_topicIsPublishedDirectly_andCheckedBeforeItIsCreated() {
        when(security.checkPicturesWithoutWechat(eq(MEMBER), anyList(), eq(""))).thenReturn(PictureCheck.PASS);

        AjaxResult result = controller.createTopic(createDto());

        assertEquals("主题发布成功", result.get(AjaxResult.MSG_TAG));
        verify(topicService, never()).holdUncheckedTopicForReview(anyLong(), any());
        InOrder order = inOrder(security, topicService);
        order.verify(security).checkPicturesWithoutWechat(MEMBER, List.of("media-asset:2", "media-asset:3", COVER), "");
        order.verify(topicService).createTopic(any(), eq(MEMBER), anyString());
        order.verify(security).submitMediaCheck(IWxContentSecurityService.BIZ_TYPE_TOPIC, TOPIC, GALLERY, "");
    }

    @Test
    void oneRiskyPhoto_topicIsNotSaved_andTheAuthorGetsTheExistingViolationMessage() {
        when(security.checkPicturesWithoutWechat(eq(MEMBER), anyList(), eq(""))).thenReturn(PictureCheck.RISKY);

        AjaxResult result = controller.createTopic(createDto());

        assertEquals(400, result.get(AjaxResult.CODE_TAG));
        assertEquals(TopicTextSafety.BLOCK_MESSAGE, result.get(AjaxResult.MSG_TAG));
        verify(topicService, never()).createTopic(any(), anyLong(), anyString());
        verify(security, never()).submitMediaCheck(anyInt(), any(), any(), any());
    }

    @Test
    void noAnswer_topicIsSavedButHeldAsToday() {
        when(security.checkPicturesWithoutWechat(eq(MEMBER), anyList(), eq(""))).thenReturn(PictureCheck.UNAVAILABLE);

        AjaxResult result = controller.createTopic(createDto());

        assertEquals("已提交审核", result.get(AjaxResult.MSG_TAG));
        verify(topicService).holdUncheckedTopicForReview(TOPIC, MEMBER);
    }

    @Test
    void secondCheckerSwitchedOff_mockDefault_behavesExactlyAsToday() {
        // 未打桩 = 接口默认/关着:与改动前一样留置。
        AjaxResult result = controller.createTopic(createDto());

        assertEquals("已提交审核", result.get(AjaxResult.MSG_TAG));
        verify(topicService).holdUncheckedTopicForReview(TOPIC, MEMBER);
    }

    @Test
    void memberWechatCanCheck_neverUsesTheSecondChecker() {
        actor.setWxOpenId("openid-mini");
        when(security.canSubmitMedia("openid-mini")).thenReturn(true);

        AjaxResult result = controller.createTopic(createDto());

        assertEquals("主题发布成功", result.get(AjaxResult.MSG_TAG));
        verify(security, never()).checkPicturesWithoutWechat(any(), any(), any());
        verify(security).submitMediaCheck(IWxContentSecurityService.BIZ_TYPE_TOPIC, TOPIC, GALLERY, "openid-mini");
    }

    @Test
    void edit_riskyPhotoIsRefusedBeforeSaving_passIsNotHeld_noAnswerIsHeld() {
        when(security.checkPicturesWithoutWechat(eq(MEMBER), anyList(), eq(""))).thenReturn(PictureCheck.RISKY);
        AjaxResult refused = controller.updateTopic(updateDto());
        assertEquals(400, refused.get(AjaxResult.CODE_TAG));
        assertEquals(TopicTextSafety.BLOCK_MESSAGE, refused.get(AjaxResult.MSG_TAG));
        verify(topicService, never()).updateTopicByOwner(any(), anyLong(), anyString());

        when(security.checkPicturesWithoutWechat(eq(MEMBER), anyList(), eq(""))).thenReturn(PictureCheck.PASS);
        assertEquals("保存成功", controller.updateTopic(updateDto()).get(AjaxResult.MSG_TAG));
        verify(topicService, never()).holdUncheckedTopicForReview(anyLong(), any());

        when(security.checkPicturesWithoutWechat(eq(MEMBER), anyList(), eq(""))).thenReturn(PictureCheck.UNAVAILABLE);
        assertEquals("已提交审核", controller.updateTopic(updateDto()).get(AjaxResult.MSG_TAG));
        verify(topicService).holdUncheckedTopicForReview(TOPIC, MEMBER);
    }
}
