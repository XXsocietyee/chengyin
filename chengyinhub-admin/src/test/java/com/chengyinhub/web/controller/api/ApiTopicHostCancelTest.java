package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.domain.dto.ActivityCancelResult;
import com.chengyinhub.business.service.ITeamGroupService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * [C8-05] 主题主办方取消主题:个人主办按本人、商家主办按店主(员工是操作人)进退款核心。
 * 金额、幂等、已核销口径在 HostWeatherCancelTest 里钉;这里只钉入口把「谁是主办、谁在操作」传对。
 */
class ApiTopicHostCancelTest
{
    private static final Long ME = 19L;
    private ApiTopicController controller;
    private ITeamGroupService refundCore;
    private IMerchantAccessService merchantAccess;

    @BeforeEach
    void setUp()
    {
        controller = spy(new ApiTopicController());
        refundCore = mock(ITeamGroupService.class);
        merchantAccess = mock(IMerchantAccessService.class);
        doReturn(ME).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "teamGroupService", refundCore);
        ReflectionTestUtils.setField(controller, "merchantAccessService", merchantAccess);
        ReflectionTestUtils.setField(controller, "wxContentSecurityService", org.mockito.Mockito.mock(com.chengyinhub.business.service.IWxContentSecurityService.class));
    }

    @Test
    void personalHostCancelsAsSelf()
    {
        when(refundCore.cancelTopicByHost(42L, ME, ME, "台风停运")).thenReturn(new ActivityCancelResult(3, 0, 0));

        AjaxResult result = controller.topicCancel("42", " 台风停运 ", null);

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        verify(refundCore).cancelTopicByHost(42L, ME, ME, "台风停运");
    }

    /** 免费单不进「N 笔订单全额退款」;一笔真付款都没有只说主题已取消;按旧回执重放不报笔数。 */
    @Test
    void cancelTextCountsOnlyOrdersThatReallyGotMoneyOrPointsBack()
    {
        when(refundCore.cancelTopicByHost(42L, ME, ME, "台风停运")).thenReturn(
                new ActivityCancelResult(3, 0, 0, 1), new ActivityCancelResult(3, 0, 0, 0),
                new ActivityCancelResult(2, 1, 0, 0), new ActivityCancelResult(3, 0, 0));

        assertEquals("主题已取消,已为 1 笔订单全额退款(原路退回,预计1-3个工作日)",
                controller.topicCancel("42", "台风停运", null).get(AjaxResult.MSG_TAG));
        AjaxResult free = controller.topicCancel("42", "台风停运", null);
        assertEquals("主题已取消", free.get(AjaxResult.MSG_TAG));
        assertEquals(3, ((Map<?, ?>) free.get(AjaxResult.DATA_TAG)).get("refundedOrders"));
        assertEquals("主题已取消;另有 1 笔订单含已核销的票,无法自动退款,平台将人工跟进处理",
                controller.topicCancel("42", "台风停运", null).get(AjaxResult.MSG_TAG));
        assertEquals("主题已取消，已付款的订单已全额退款(原路退回，预计1-3个工作日)",
                controller.topicCancel("42", "台风停运", null).get(AjaxResult.MSG_TAG));
    }

    @Test
    void merchantStaffCancelsOnBehalfOfOwner()
    {
        when(merchantAccess.require(ME, MerchantPermission.PROJECT_MANAGE))
                .thenReturn(new MerchantAccessContext(ME, 5L, 77L, "MERCHANT_MANAGER"));
        when(refundCore.cancelTopicByHost(42L, 77L, ME, "场地停电")).thenReturn(new ActivityCancelResult(1, 0, 0));

        AjaxResult result = controller.topicCancel("42", "场地停电", "MERCHANT");

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        verify(refundCore).cancelTopicByHost(42L, 77L, ME, "场地停电");
    }

    @Test
    void blankReasonIsRejectedBeforeAnyMoneyMoves()
    {
        AjaxResult result = controller.topicCancel("42", "  ", null);

        assertEquals(500, result.get(AjaxResult.CODE_TAG));
        verifyNoInteractions(refundCore);
    }

    @SuppressWarnings("unchecked")
    @Test
    void previewReportsPaidPlayersForTheConfirmDialog()
    {
        when(refundCore.countPaidPlayersForTopicCancel(42L, ME)).thenReturn(6);
        when(refundCore.topicCancellationEpoch(42L,ME)).thenReturn(3L);

        AjaxResult result = controller.topicCancelPreview("42", null);

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        assertEquals(6, ((Map<String, Object>) result.get(AjaxResult.DATA_TAG)).get("paidPlayers"));
        assertEquals(3L,((Map<String,Object>)result.get(AjaxResult.DATA_TAG)).get("cancellationEpoch"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void explicitOriginalEpochIsPassedUnchangedAndReturnedWithOriginalFullCounts() {
        when(refundCore.cancelTopicByHost(42L,ME,ME,"原取消",2L)).thenReturn(new ActivityCancelResult(4,1,2));
        AjaxResult result=controller.topicCancel("42","原取消",null,2L);
        assertEquals(200,result.get(AjaxResult.CODE_TAG));
        verify(refundCore).cancelTopicByHost(42L,ME,ME,"原取消",2L);
        Map<String,Object> original=(Map<String,Object>)result.get(AjaxResult.DATA_TAG);
        assertEquals("DONE",original.get("cancellationState"));assertEquals(2L,original.get("cancellationEpoch"));
        assertEquals(4,original.get("refundedOrders"));assertEquals(1,original.get("manualOrders"));assertEquals(2,original.get("closedPendingOrders"));
    }

    private void textCheckAnswers(String verdict)
    {
        com.chengyinhub.business.service.IWxContentSecurityService security = mock(com.chengyinhub.business.service.IWxContentSecurityService.class);
        when(security.checkText(org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.any())).thenReturn(verdict);
        ReflectionTestUtils.setField(controller, "wxContentSecurityService", security);
        ReflectionTestUtils.setField(controller, "umsMemberService", mock(com.chengyinhub.business.service.IUmsMemberService.class));
    }

    /** 机审没结论不能挡住取消和退款:照常取消,玩家只看到固定文案。 */
    @Test
    void unfinishedTextCheckStillCancelsWithTheFixedText()
    {
        when(refundCore.cancelTopicByHost(42L, ME, ME, "主办方取消主题")).thenReturn(new ActivityCancelResult(1, 0, 0));
        for (String verdict : new String[]{com.chengyinhub.business.service.IWxContentSecurityService.MSG_BUSY, com.chengyinhub.business.service.IWxContentSecurityService.MSG_UNAVAILABLE, com.chengyinhub.business.service.IWxContentSecurityService.REVIEW_REQUIRED})
        {
            textCheckAnswers(verdict);
            assertEquals(200, controller.topicCancel("42", "台风停运", null).get(AjaxResult.CODE_TAG), verdict);
        }
        verify(refundCore, org.mockito.Mockito.times(3)).cancelTopicByHost(42L, ME, ME, "主办方取消主题");
        verify(refundCore, org.mockito.Mockito.times(3)).unfinishedTopicCancelReason(42L, ME, null);
        org.mockito.Mockito.verifyNoMoreInteractions(refundCore);
    }

    /** 首次退回固定文案后没完成、重试时机审恢复:沿用回执里的原因,重试才接得上原来那次取消。 */
    @Test
    void retryOfAnUnfinishedCancelKeepsTheStoredReason()
    {
        textCheckAnswers(null);
        when(refundCore.unfinishedTopicCancelReason(42L, ME, 2L)).thenReturn("主办方取消主题");
        when(refundCore.cancelTopicByHost(42L, ME, ME, "主办方取消主题", 2L)).thenReturn(new ActivityCancelResult(1, 0, 0));

        assertEquals(200, controller.topicCancel("42", "台风停运", null, 2L).get(AjaxResult.CODE_TAG));

        verify(refundCore).cancelTopicByHost(42L, ME, ME, "主办方取消主题", 2L);
    }

    @Test
    void rejectedReasonIsStillRefusedBeforeAnyMoneyMoves()
    {
        textCheckAnswers("内容包含违规信息");

        AjaxResult result = controller.topicCancel("42", "违规原因", null);

        assertEquals(500, result.get(AjaxResult.CODE_TAG));
        assertEquals("内容包含违规信息", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(refundCore);
    }
}
