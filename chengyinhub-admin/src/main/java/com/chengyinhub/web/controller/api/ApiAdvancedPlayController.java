package com.chengyinhub.web.controller.api;

import com.chengyinhub.common.utils.UserSafeMessage;

import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.enums.LimitType;

import com.chengyinhub.business.service.IAdvancedGameRuntimeService;
import com.chengyinhub.business.service.support.CheckReceiptProjection;
import com.chengyinhub.business.service.ai.AiProviderOutcomeUnknownException;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.metrics.GameSloMetrics;
import com.chengyinhub.web.metrics.GameSloResult;
import com.chengyinhub.web.metrics.GameSloRoute;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Collections;
import java.util.Map;

/** 小程序高级玩法 transport adapter；规则与状态机均在运行模块内。 */
@RestController
@Tag(name = "高级玩法")
@RequestMapping("/api/play/advanced")
public class ApiAdvancedPlayController extends BaseController {

    @Autowired
    private IAdvancedGameRuntimeService runtimeService;

    /** OPS-01：不进业务事务，观测失败不影响原返回；测试直接 new 控制器时为 null。 */
    @Autowired(required = false)
    private GameSloMetrics gameSlo;

    @Operation(summary = "启动或恢复高级玩法")
    @RateLimiter(time = 10, count = 120, limitType = LimitType.MEMBER)
    @PostMapping("/start")
    public AjaxResult start(@RequestBody Map<String, Object> body) {
        long startedAt = System.nanoTime();
        AjaxResult response;
        GameSloResult sloResult;
        try {
            com.chengyinhub.business.service.support.ContentCapabilityRequirements.Declaration declaration =
                    com.chengyinhub.business.service.support.ContentCapabilityRequirements.Declaration.parseValue(
                            body.get("clientPlatform") instanceof String platform ? platform : null,
                            body.get("clientVersion") instanceof String version ? version : null,
                            body.get("supportedCapabilities"));
            Long memberId = getAppUserId();
            Map<String, Object> result = declaration.supplied()
                    ? runtimeService.start(memberId, longOrZero(body.get("activityId")), longOrZero(body.get("topicId")),
                            longOrZero(body.get("nodeId")), nullableLong(body.get("teamId")), declaration)
                    : runtimeService.start(memberId, longOrZero(body.get("activityId")), longOrZero(body.get("topicId")),
                            longOrZero(body.get("nodeId")), nullableLong(body.get("teamId")));
            response = success(CheckReceiptProjection.response(result));
            sloResult = GameSloResult.SUCCESS;
        } catch (RuntimeException e) {
            // 原行为不变：异常仍收敛成同一条 error(msg)，只是分类后记一次指标。
            if (!UserSafeMessage.forPlayer(e.getMessage()).equals(e.getMessage())) logger.warn("内部错误已对用户隐藏", e);
            response = error(UserSafeMessage.forPlayer(e.getMessage()));
            sloResult = GameSloMetrics.classify(e);
        }
        // 每条请求只记一次：成功/异常互斥，不存在重复计数。
        recordStart(sloResult, startedAt);
        return response;
    }

    private void recordStart(GameSloResult result, long startedAt) {
        if (gameSlo != null) {
            gameSlo.recordStart(GameSloRoute.ADVANCED_START, result, System.nanoTime() - startedAt);
        }
    }

    @Operation(summary = "提交高级玩法动作")
    @RateLimiter(time = 10, count = 120, limitType = LimitType.MEMBER)
    @PostMapping("/action")
    @SuppressWarnings("unchecked")
    public AjaxResult action(@RequestBody Map<String, Object> body) {
        String action = Convert.toStr(body.get("action"), "");
        Map<String, Object> judged;
        try {
            Map<String, Object> payload = body.get("payload") instanceof Map
                    ? (Map<String, Object>) body.get("payload") : Collections.emptyMap();
            judged = runtimeService.act(getAppUserId(), longOrZero(body.get("sessionId")),
                    body.get("version") == null ? null : Convert.toInt(body.get("version"), -1),
                    Convert.toStr(body.get("idempotencyKey"), ""), action, payload);
        } catch (AiProviderOutcomeUnknownException e) {
            return AjaxResult.error(520, "照片结果还在确认中，请稍后核对").put("intentUnknown", true);
        } catch (ServiceException e) {
            // 冲突回执(fresh view + encounter)在 ServiceException.data 里,交给全局处理器按 code 下发。
            throw e.setData(CheckReceiptProjection.response(e.getData()));
        } catch (IllegalArgumentException | IllegalStateException e) {
            /* 非拍照动作整段在 act 的一个事务里判定,这里抛出的校验拒绝已整体回滚、什么都没写 ——
               是明确的「未执行」,按 4xx 下发;原来走通用 500,客户端只能当「结果待确认」并锁住这一屏,
               玩家改了输入也交不了(实走复核:作品命名被拒后整屏卡在「原请求仍待确认」)。
               拍照动作先调外部模型再落库,仍走原来的未知态处理。
               运行时 500 仍不能当成没写入。只有回执 404 且 intentNotExecuted 表示账本没有这一键,
               客户端才可按同一幂等键与原期望版本重放;本接口不放宽 selectByIdempotencyKey。 */
            // 业主 1221(review backend #15):拍照拒绝原因直接给玩家看,英文内部句 / 技术句换成可读的一句
            if ("SUBMIT_PHOTO_CHECK".equalsIgnoreCase(action.trim())) return error(com.chengyinhub.business.service.impl.AdvancedGameRuntimeServiceImpl.photoPlayerText(e.getMessage()));
            return rejected(e);
        } catch (RuntimeException e) {
            if (!UserSafeMessage.forPlayer(e.getMessage()).equals(e.getMessage())) logger.warn("内部错误已对用户隐藏", e);
            return error(UserSafeMessage.forPlayer(e.getMessage()));
        }
        try {
            // act 返回前已提交玩法事务；铸卡放在提交之后。
            return success(CheckReceiptProjection.response(runtimeService.finishPendingCardMint(judged)));
        } catch (RuntimeException e) {
            if (!UserSafeMessage.forPlayer(e.getMessage()).equals(e.getMessage())) logger.warn("内部错误已对用户隐藏", e);
            return error(UserSafeMessage.forPlayer(e.getMessage()));
        }
    }

    /**
     * 非拍照动作的校验拒绝(已整体回滚,明确未执行)→ 400。r17 #8 round-2:原文走 UserSafeMessage,
     * 内部句 / 技术句(类名、SQL、超长堆栈)换成通用句并记日志,不直出给玩家;
     * 资格失效 / 本场结束带上机器码 errorCode,客户端与基础站同口径切整屏空态。
     */
    AjaxResult rejected(RuntimeException e) {
        String safe = UserSafeMessage.of(e.getMessage());
        if (!safe.equals(e.getMessage())) logger.warn("内部错误已对用户隐藏", e);
        AjaxResult rejected = AjaxResult.error(400, safe);
        String refusal = refusalCode(e);
        return refusal == null ? rejected : rejected.put("errorCode", refusal);
    }

    /** 与 PlayNodeAccessService 同口径:Denied 的 reasonCode;「活动已结束」= SESSION_ENDED;其余不是业务拒绝。 */
    static String refusalCode(RuntimeException e) {
        if (e instanceof com.chengyinhub.business.service.support.CurrentPlayRegistration.Denied denied
                && com.chengyinhub.common.utils.StringUtils.isNotBlank(denied.getReasonCode())) return denied.getReasonCode();
        if ("活动已结束".equals(e.getMessage())) return "SESSION_ENDED";
        return null;
    }

    @Autowired
    private com.chengyinhub.business.service.support.AdvancedActionReceiptReader receipts;

    @GetMapping("/receipt")
    public AjaxResult receipt(Long sessionId, String idempotencyKey) {
        try {
            return success(receipts.read(getAppUserId(), sessionId, idempotencyKey));
        } catch (ServiceException e) {
            if (Integer.valueOf(404).equals(e.getCode())) return new AjaxResult(404, e.getMessage(), e.getData());
            throw e;
        }
    }

    @Operation(summary = "读取高级玩法权威状态")
    @GetMapping("/state")
    public AjaxResult state(String sessionId) {
        try {
            Long memberId = getAppUserId();
            Long id = Convert.toLong(sessionId, 0L);
            Map<String, Object> view = runtimeService.state(memberId, id);
            long wait = deadlineGraceWaitMs(view);
            if (wait > 0) {
                // r17 L23 自检 P1:倒计时到 0 时客户端来读状态,服务端还在 5 秒收件宽限内,会话仍是 RUNNING。
                // 只回 RUNNING 的话,线上旧客户端只查这一次,会永远停在「剩余 0 秒」。这里在事务外等完剩余宽限再读一次,
                // 让这一读就拿到超时结果;最多等 DEADLINE_GRACE_MS + 余量,不占库连接。
                try {
                    graceSleeper.sleep(wait);
                    view = runtimeService.state(memberId, id);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                }
            }
            return success(CheckReceiptProjection.response(view));
        } catch (RuntimeException e) {
            if (!UserSafeMessage.forPlayer(e.getMessage()).equals(e.getMessage())) logger.warn("内部错误已对用户隐藏", e);
            return error(UserSafeMessage.forPlayer(e.getMessage()));
        }
    }

    /** 等完宽限后多留的余量,避开服务端判定的边界毫秒。 */
    static final long GRACE_WAIT_SLACK_MS = 300L;

    interface GraceSleeper { void sleep(long millis) throws InterruptedException; }

    /** 测试可替换,不真睡。 */
    GraceSleeper graceSleeper = Thread::sleep;

    /**
     * 读到的视图处在「已过截止、仍在收件宽限内」时,返回还要等多少毫秒才能判出超时;其余情况返回 0。
     * 只看视图里的 status / deadlineAt / serverNow(都是服务端时钟),不信任手机钟。
     */
    static long deadlineGraceWaitMs(Map<String, Object> view) {
        if (view == null || !"RUNNING".equals(String.valueOf(view.get("status")))) return 0L;
        if (!(view.get("deadlineAt") instanceof Number deadline) || !(view.get("serverNow") instanceof Number now)) return 0L;
        long graceEnd = deadline.longValue()
                + com.chengyinhub.business.service.impl.AdvancedGameRuntimeServiceImpl.DEADLINE_GRACE_MS;
        if (now.longValue() < deadline.longValue() || now.longValue() > graceEnd) return 0L;
        return graceEnd - now.longValue() + GRACE_WAIT_SLACK_MS;
    }

    @Operation(summary = "高级玩法排行榜")
    @GetMapping("/leaderboard")
    public AjaxResult leaderboard(String activityId, String topicId, String nodeId) {
        try {
            return success(runtimeService.leaderboard(getAppUserId(), Convert.toLong(activityId, 0L),
                    Convert.toLong(topicId, 0L), Convert.toLong(nodeId, 0L)));
        } catch (RuntimeException e) {
            if (!UserSafeMessage.forPlayer(e.getMessage()).equals(e.getMessage())) logger.warn("内部错误已对用户隐藏", e);
            return error(UserSafeMessage.forPlayer(e.getMessage()));
        }
    }

    private Long longOrZero(Object value) { return Convert.toLong(value, 0L); }

    private Long nullableLong(Object value) {
        Long converted = Convert.toLong(value, 0L);
        return converted > 0 ? converted : null;
    }
}
