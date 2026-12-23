package com.chengyinhub.web.controller.business;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.impl.ChatRevisionRetentionService;
import com.chengyinhub.common.annotation.Log;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.enums.BusinessType;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.framework.aspectj.LogAspect;

/**
 * 后台站内消息·客服台（与商家/用户沟通 + 拉黑用户）
 */
@RestController
@RequestMapping("/business/im")
public class BusinessImController extends BaseController
{
    @Autowired
    private IImService imService;
    @Autowired
    private ChatRevisionRetentionService revisionService;

    /**
     * 客服查看一条群消息的全部修改记录(原文、新文、动作、谁、何时、到期日)。权限单列,迁移不授给任何角色,
     * 归处理举报的角色。操作日志只记消息 id,请求与响应正文都不记。
     */
    @PreAuthorize("@ss.hasPermi('business:im:revision')")
    @Log(title = "查看消息修改记录", businessType = BusinessType.OTHER, isSaveRequestData = false, isSaveResponseData = false)
    @GetMapping("/messages/{messageId}/revisions")
    public AjaxResult revisions(@PathVariable("messageId") Long messageId)
    {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        if (attributes != null && messageId != null && messageId > 0)
        {
            attributes.setAttribute(LogAspect.OPER_LOG_REFERENCE_ATTRIBUTE, "messageId=" + messageId,
                    RequestAttributes.SCOPE_REQUEST);
        }
        return success(revisionService.listForSupport(messageId, new java.util.Date()));
    }

    @PreAuthorize("@ss.hasPermi('business:im:list')")
    @GetMapping("/conversations")
    public AjaxResult conversations()
    {
        return success(imService.adminListConversations());
    }

    @PreAuthorize("@ss.hasPermi('business:im:list')")
    @GetMapping("/messages")
    public AjaxResult messages(String conversationId, String cursorId, String size)
    {
        Long cid = Convert.toLong(conversationId, 0L);
        Long cursor = Convert.toLong(cursorId, 0L);
        int sz = Convert.toInt(size, 30);
        return success(imService.adminListMessages(cid, cursor, sz));
    }

    @PreAuthorize("@ss.hasPermi('business:im:send')")
    @Log(title = "客服发送消息", businessType = BusinessType.INSERT)
    @PostMapping("/send")
    public AjaxResult send(String memberId, String msgType, String content, String extraJson, String requestId)
    {
        try
        {
            Long mid = Convert.toLong(memberId, 0L);
            Integer mt = Convert.toInt(msgType, 1);
            Long id = imService.sendFromAdmin(getUserId(), mid, mt, content, extraJson, requestId);
            return success((Object) String.valueOf(id));
        }
        catch (ServiceException e)
        {
            return AjaxResult.error(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
        catch (Exception e)
        {
            return error(e.getMessage());
        }
    }

    @PreAuthorize("@ss.hasPermi('business:im:send')")
    @GetMapping("/send/receipt")
    public AjaxResult sendReceipt(String memberId, String requestId)
    {
        try
        {
            return success(imService.adminSendReceipt(getUserId(), Convert.toLong(memberId, 0L), requestId));
        }
        catch (ServiceException e)
        {
            return AjaxResult.error(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }

    @PreAuthorize("@ss.hasPermi('business:im:block')")
    @Log(title = "拉黑用户", businessType = BusinessType.UPDATE)
    @PostMapping("/block")
    public AjaxResult block(String memberId)
    {
        try
        {
            imService.adminBlock(Convert.toLong(memberId, 0L));
            return success("已拉黑");
        }
        catch (Exception e)
        {
            return error(e.getMessage());
        }
    }

    @PreAuthorize("@ss.hasPermi('business:im:block')")
    @Log(title = "解除拉黑", businessType = BusinessType.UPDATE)
    @PostMapping("/unblock")
    public AjaxResult unblock(String memberId)
    {
        try
        {
            imService.adminUnblock(Convert.toLong(memberId, 0L));
            return success("已解除");
        }
        catch (Exception e)
        {
            return error(e.getMessage());
        }
    }
}
