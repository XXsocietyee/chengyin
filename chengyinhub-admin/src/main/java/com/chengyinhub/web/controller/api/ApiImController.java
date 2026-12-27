package com.chengyinhub.web.controller.api;

import com.chengyinhub.common.annotation.AgeGated;
import com.chengyinhub.common.enums.AgeGatedFeature;
import java.util.HashMap;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.service.IImGroupExtrasService;
import com.chengyinhub.business.service.IImSendPolicyService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.framework.aspectj.AgeGateAspect;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * 站内消息(IM)
 */
@RestController
@Tag(name = "站内消息")
@RequestMapping("/api/im")
public class ApiImController extends BaseController
{
    @Autowired
    private IImService imService;
    @Autowired
    private IImSendPolicyService sendPolicyService;
    @Autowired
    private IImGroupExtrasService groupExtrasService;

    @Autowired
    private AgeGateAspect ageGate;

    @Operation(summary = "我的会话列表")
    @PostMapping("/conversations")
    public AjaxResult conversations()
    {
        try
        {
            return AjaxResult.success(imService.listConversations(getAppUserId()));
        }
        catch (Exception e)
        {
            logger.error("IM 会话列表异常", e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    public AjaxResult messages(String conversation_id, String cursor_id, String size)
    {
        return messages(conversation_id, cursor_id, size, null);
    }

    public AjaxResult messages(String conversation_id, String cursor_id, String size, String after_id)
    {
        return messages(conversation_id, cursor_id, size, after_id, null);
    }

    /**
     * 12-19 #47：after_change_id（可选）另回本会话该位置之后被编辑/撤回的消息（changes + nextChangeId +
     * changesHasMore）；不传时请求与返回和以前完全相同。
     */
    @Operation(summary = "会话消息分页")
    @PostMapping("/messages")
    public AjaxResult messages(String conversation_id, String cursor_id, String size, String after_id,
                               String after_change_id)
    {
        try
        {
            Long cid = Convert.toLong(conversation_id, 0L);
            Long cursor = Convert.toLong(cursor_id, 0L);
            int sz = Convert.toInt(size, 20);
            if (after_change_id != null)
            {
                return AjaxResult.success(imService.listMessages(getAppUserId(), cid, cursor, sz,
                        after_id == null ? null : Convert.toLong(after_id, -1L), Convert.toLong(after_change_id, -1L)));
            }
            return AjaxResult.success(after_id == null ? imService.listMessages(getAppUserId(), cid, cursor, sz)
                    : imService.listMessages(getAppUserId(), cid, cursor, sz, Convert.toLong(after_id, -1L)));
        }
        catch (ServiceException e)
        {
            AjaxResult result = new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
            if ("HANGOUT_CLOSED".equals(e.getDetailMessage())) {
                result.put("errorCode", "HANGOUT_CLOSED");
                result.put("returnPath", "/subpackageB/pages/im/list/index");
            }
            return result;
        }
        catch (Exception e)
        {
            logger.error("IM 会话消息分页异常", e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    public AjaxResult send(String conversation_id, String target_member_id, String msg_type, String content, String extra_json)
    {
        return send(conversation_id, target_member_id, msg_type, content, extra_json, null);
    }

    @Operation(summary = "发送消息")
    @com.chengyinhub.common.annotation.RateLimiter(time = 60, count = 30,
            limitType = com.chengyinhub.common.enums.LimitType.MEMBER)
    @PostMapping("/send")
    public AjaxResult send(@RequestParam(value = "conversation_id", required = false) String conversation_id,
                           @RequestParam(value = "target_member_id", required = false) String target_member_id,
                           @RequestParam(value = "msg_type", required = false) String msg_type,
                           @RequestParam(value = "content", required = false) String content,
                           @RequestParam(value = "extra_json", required = false) String extra_json,
                           @RequestParam(value = "client_message_id", required = false) String client_message_id)
    {
        Long cid = Convert.toLong(conversation_id, 0L);
        Long target = Convert.toLong(target_member_id, 0L);
        if (ageGate != null && cid <= 0 && target > 0)
        {
            // 无会话 + 目标成员 = 由 send 内部 startSingle 开单聊,与 /start 同一门禁、同一异常出口
            ageGate.checkCurrentMember(AgeGatedFeature.DM_NON_CONNECTION);
        }
        try
        {
            Integer mt = Convert.toInt(msg_type, 1);
            ImMessage m = client_message_id == null
                    ? imService.send(getAppUserId(), cid, target > 0 ? target : null, mt, content, extra_json)
                    : imService.send(getAppUserId(), cid, target > 0 ? target : null, mt, content, extra_json, client_message_id);
            return AjaxResult.success(m);
        }
        catch (ServiceException e)
        {
            return bizError(e);
        }
        catch (Exception e)
        {
            logger.error("IM 发送消息异常", e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    @Operation(summary = "回读原消息发送收据")
    @PostMapping("/send-receipt")
    public AjaxResult sendReceipt(String conversation_id, String client_message_id)
    {
        try {
            ImMessage receipt = imService.readSentMessage(getAppUserId(),
                    Convert.toLong(conversation_id, 0L), client_message_id);
            Map<String, Object> result = new HashMap<>();
            result.put("found", receipt != null);
            result.put("message", receipt);
            return AjaxResult.success(result);
        } catch (ServiceException e) { return bizError(e); }
        catch (Exception e) { logger.error("IM 原消息回读异常", e); return AjaxResult.error("原消息结果待确认"); }
    }

    public AjaxResult read(String conversation_id)
    {
        return read(conversation_id, null);
    }

    @Operation(summary = "标记已读")
    @PostMapping("/read")
    public AjaxResult read(String conversation_id, String read_to)
    {
        try
        {
            if (read_to == null) imService.markRead(getAppUserId(), Convert.toLong(conversation_id, 0L));
            else imService.markRead(getAppUserId(), Convert.toLong(conversation_id, 0L), Convert.toLong(read_to, -1L));
            return AjaxResult.success();
        }
        catch (ServiceException e)
        {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
        catch (Exception e)
        {
            logger.error("IM 标记已读异常", e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    @Operation(summary = "删除会话")
    @PostMapping("/delete")
    public AjaxResult delete(String conversation_id)
    {
        try
        {
            imService.deleteConversation(getAppUserId(), Convert.toLong(conversation_id, 0L));
            return AjaxResult.success();
        }
        catch (ServiceException e)
        {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
        catch (Exception e)
        {
            logger.error("IM 删除会话异常", e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    @Operation(summary = "设置会话免打扰")
    @PostMapping("/mute")
    public AjaxResult mute(String conversation_id, String muted)
    {
        try
        {
            Long cid = Convert.toLong(conversation_id, 0L);
            imService.setMuted(getAppUserId(), cid, Convert.toInt(muted, 0) == 1);
            return AjaxResult.success();
        }
        catch (Exception e)
        {
            logger.error("IM 设置免打扰异常", e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    @Operation(summary = "未读总数")
    @PostMapping("/unread-total")
    public AjaxResult unreadTotal()
    {
        try
        {
            return AjaxResult.success(imService.unreadTotal(getAppUserId()));
        }
        catch (Exception e)
        {
            logger.error("IM 未读总数异常", e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    @Operation(summary = "发起/获取单聊会话")
    @com.chengyinhub.common.annotation.RateLimiter(time = 60, count = 10,
            limitType = com.chengyinhub.common.enums.LimitType.MEMBER)
    @AgeGated(AgeGatedFeature.DM_NON_CONNECTION)
    @PostMapping("/start")
    public AjaxResult start(String target_member_id)
    {
        try
        {
            Long cid = imService.startSingle(getAppUserId(), Convert.toLong(target_member_id, 0L));
            Map<String, Object> d = new HashMap<>();
            d.put("conversationId", cid);
            return AjaxResult.success(d);
        }
        catch (ServiceException e)
        {
            return bizError(e);
        }
        catch (Exception e)
        {
            logger.error("IM 发起单聊异常", e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    @Operation(summary = "拉黑")
    @PostMapping("/block")
    public AjaxResult block(String target_member_id)
    {
        try
        {
            imService.block(getAppUserId(), Convert.toLong(target_member_id, 0L));
            return AjaxResult.success("已拉黑");
        }
        catch (ServiceException e)
        {
            return bizError(e);
        }
        catch (Exception e)
        {
            logger.error("IM 拉黑异常", e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    @Operation(summary = "取消拉黑")
    @PostMapping("/unblock")
    public AjaxResult unblock(String target_member_id)
    {
        try
        {
            imService.unblock(getAppUserId(), Convert.toLong(target_member_id, 0L));
            return AjaxResult.success("已取消");
        }
        catch (ServiceException e)
        {
            return bizError(e);
        }
        catch (Exception e)
        {
            logger.error("IM 取消拉黑异常", e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    @Operation(summary = "举报消息")
    @com.chengyinhub.common.annotation.RateLimiter(time = 60, count = 10,
            limitType = com.chengyinhub.common.enums.LimitType.MEMBER)
    @PostMapping("/report")
    public AjaxResult report(String message_id, String reason)
    {
        try
        {
            imService.report(getAppUserId(), Convert.toLong(message_id, 0L), reason);
            return AjaxResult.success("举报已提交");
        }
        catch (ServiceException e)
        {
            return bizError(e);
        }
        catch (Exception e)
        {
            logger.error("IM 举报消息异常", e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    // ===== 12-19 #46 私信权限：预检、消息请求收件箱、接受/拒绝 =====

    @Operation(summary = "私信权限预检")
    @PostMapping("/dm/permission")
    public AjaxResult dmPermission(String target_member_id)
    {
        return invoke("IM 私信权限预检异常",
                () -> sendPolicyService.permission(getAppUserId(), Convert.toLong(target_member_id, 0L)));
    }

    @Operation(summary = "消息请求列表")
    @PostMapping("/dm/requests")
    public AjaxResult dmRequests(String box)
    {
        return invoke("IM 消息请求列表异常", () -> sendPolicyService.listRequests(getAppUserId(), box));
    }

    @Operation(summary = "接受消息请求")
    @PostMapping("/dm/request/accept")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult dmAccept(String conversation_id)
    {
        return invoke("IM 接受消息请求异常", () -> {
            sendPolicyService.accept(getAppUserId(), Convert.toLong(conversation_id, 0L));
            return null;
        });
    }

    @Operation(summary = "拒绝消息请求")
    @PostMapping("/dm/request/decline")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult dmDecline(String conversation_id)
    {
        return invoke("IM 拒绝消息请求异常", () -> {
            sendPolicyService.decline(getAppUserId(), Convert.toLong(conversation_id, 0L));
            return null;
        });
    }

    // ===== 12-19 #47 群聊扩展：编辑、撤回、置顶、搜索、慢速模式 =====

    @Operation(summary = "编辑群消息")
    @PostMapping("/message/edit")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult editMessage(String message_id, String content)
    {
        return invoke("IM 编辑消息异常",
                () -> groupExtrasService.edit(getAppUserId(), Convert.toLong(message_id, 0L), content));
    }

    @Operation(summary = "撤回群消息")
    @PostMapping("/message/recall")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult recallMessage(String message_id)
    {
        return invoke("IM 撤回消息异常",
                () -> groupExtrasService.recall(getAppUserId(), Convert.toLong(message_id, 0L)));
    }

    @Operation(summary = "置顶群消息")
    @PostMapping("/message/pin")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult pinMessage(String message_id)
    {
        return invoke("IM 置顶消息异常",
                () -> groupExtrasService.pin(getAppUserId(), Convert.toLong(message_id, 0L)));
    }

    @Operation(summary = "取消置顶群消息")
    @PostMapping("/message/unpin")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult unpinMessage(String message_id)
    {
        return invoke("IM 取消置顶异常", () -> {
            groupExtrasService.unpin(getAppUserId(), Convert.toLong(message_id, 0L));
            return null;
        });
    }

    @Operation(summary = "群置顶列表")
    @PostMapping("/group/pins")
    public AjaxResult groupPins(String conversation_id)
    {
        return invoke("IM 群置顶列表异常",
                () -> groupExtrasService.listPins(getAppUserId(), Convert.toLong(conversation_id, 0L)));
    }

    @Operation(summary = "群内搜索")
    @PostMapping("/group/search")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult groupSearch(String conversation_id, String keyword, String sender_id,
                                  String from_date, String to_date, String cursor_id, String size)
    {
        return invoke("IM 群内搜索异常", () -> groupExtrasService.search(getAppUserId(),
                Convert.toLong(conversation_id, 0L), keyword, Convert.toLong(sender_id, null),
                from_date, to_date, Convert.toLong(cursor_id, null), Convert.toInt(size, 20)));
    }

    @Operation(summary = "设置群慢速模式")
    @PostMapping("/group/slow-mode")
    @RateLimiter(time = 60, count = 20, limitType = LimitType.MEMBER)
    public AjaxResult groupSlowMode(String conversation_id, String seconds)
    {
        return invoke("IM 设置慢速模式异常", () -> groupExtrasService.setSlowMode(getAppUserId(),
                Convert.toLong(conversation_id, 0L), Convert.toInt(seconds, null)));
    }

    @Operation(summary = "群设置")
    @PostMapping("/group/settings")
    public AjaxResult groupSettings(String conversation_id)
    {
        return invoke("IM 群设置异常",
                () -> groupExtrasService.settings(getAppUserId(), Convert.toLong(conversation_id, 0L)));
    }

    private interface Action { Object run(); }

    private AjaxResult invoke(String logMessage, Action action)
    {
        try
        {
            return AjaxResult.success(action.run());
        }
        catch (ServiceException e)
        {
            return bizError(e);
        }
        catch (Exception e)
        {
            logger.error(logMessage, e);
            return AjaxResult.error("操作失败，请稍后重试");
        }
    }

    /**
     * 业务拒绝(拉黑、违规、参数)把后端原话给用户;其余异常仍走通用文案,不外泄内部信息(3-22)。
     * 12-19:带 IM_* 稳定错误码时一并下发 errorCode(及慢速模式的 retryAfterSeconds 等 data),供 App/小程序分支。
     */
    private static AjaxResult bizError(ServiceException e)
    {
        AjaxResult result = new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        String errorCode = e.getDetailMessage();
        if (errorCode != null && errorCode.matches("IM_[A-Z_]{2,60}"))
        {
            result.put("errorCode", errorCode);
            if (e.getData() != null) result.put(AjaxResult.DATA_TAG, e.getData());
        }
        return result;
    }
}
