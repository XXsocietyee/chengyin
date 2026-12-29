package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IAdvancedGameRuntimeService;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.GetMapping;
import com.chengyinhub.business.service.support.CheckReceiptProjection;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.function.Supplier;

/**
 * 旅程检定:掷骰 / 花幸运重掷 / 结算 / 力竭休整。
 *
 * <p>activityId 区分活动局与自玩局；省略时仅兼容唯一局。
 * 所有动作都是服务端幂等:同参重放返回同一份回执,不重掷、不二次扣血/扣幸运。
 */
@RestController
@Tag(name = "旅程检定")
@RequestMapping("/api/play/check")
public class ApiPlayCheckController extends BaseController {

    @Autowired(required = false)
    private ITopicRouteRuntimeService topicRouteRuntimeService;

    @Autowired(required = false)
    private IAdvancedGameRuntimeService advancedGameRuntimeService;

    public AjaxResult roll(String topicId, Long activityId, String nodeId, String checkId) {
        return roll(topicId, activityId, nodeId, checkId, null);
    }

    public AjaxResult reroll(String topicId, Long activityId, String nodeId, String checkId) {
        return reroll(topicId, activityId, nodeId, checkId, null);
    }

    public AjaxResult settle(String topicId, Long activityId, String nodeId, String checkId) {
        return settle(topicId, activityId, nodeId, checkId, null);
    }

    @Operation(summary = "掷骰")
    @PostMapping("/roll")
    public AjaxResult roll(String topicId, Long activityId, String nodeId, String checkId, Long sessionId) {
        Long memberId = currentMemberId();
        if (memberId == null) return error("请先登录");
        if (topicRouteRuntimeService == null) return error("参数有误");
        try {
            return success(CheckReceiptProjection.project(sessionId == null
                    ? topicRouteRuntimeService.roll(memberId, Long.valueOf(topicId), activityId, Long.valueOf(nodeId), checkId)
                    : topicRouteRuntimeService.roll(memberId, Long.valueOf(topicId), activityId, Long.valueOf(nodeId), checkId, sessionId)));
        } catch (IllegalArgumentException e) {
            return coded(400, e.getMessage(), "CHECK_BAD_REQUEST");
        } catch (IllegalStateException e) {
            return coded(409, e.getMessage(), "CHECK_REJECTED");
        }
    }

    @Operation(summary = "花幸运重掷")
    @PostMapping("/reroll")
    public AjaxResult reroll(String topicId, Long activityId, String nodeId, String checkId, Long sessionId) {
        Long memberId = currentMemberId();
        if (memberId == null) return error("请先登录");
        if (topicRouteRuntimeService == null) return error("参数有误");
        try {
            return success(CheckReceiptProjection.project(sessionId == null
                    ? topicRouteRuntimeService.reroll(memberId, Long.valueOf(topicId), activityId, Long.valueOf(nodeId), checkId)
                    : topicRouteRuntimeService.reroll(memberId, Long.valueOf(topicId), activityId, Long.valueOf(nodeId), checkId, sessionId)));
        } catch (IllegalArgumentException e) {
            return coded(400, e.getMessage(), "CHECK_BAD_REQUEST");
        } catch (IllegalStateException e) {
            return coded(409, e.getMessage(), "CHECK_REJECTED");
        }
    }

    @Operation(summary = "结算检定")
    @PostMapping("/settle")
    public AjaxResult settle(String topicId, Long activityId, String nodeId, String checkId, Long sessionId) {
        Long memberId = currentMemberId();
        if (memberId == null) return error("请先登录");
        if (topicRouteRuntimeService == null) return error("参数有误");
        try {
            return success(CheckReceiptProjection.project(sessionId == null
                    ? topicRouteRuntimeService.settle(memberId, Long.valueOf(topicId), activityId, Long.valueOf(nodeId), checkId)
                    : topicRouteRuntimeService.settle(memberId, Long.valueOf(topicId), activityId, Long.valueOf(nodeId), checkId, sessionId)));
        } catch (IllegalArgumentException e) {
            return coded(400, e.getMessage(), "CHECK_BAD_REQUEST");
        } catch (IllegalStateException e) {
            return coded(409, e.getMessage(), "CHECK_REJECTED");
        }
    }

    @Operation(summary = "力竭休整")
    @PostMapping("/rest")
    public AjaxResult rest(String topicId, Long activityId, String nodeId) {
        Long memberId = currentMemberId();
        if (memberId == null) return error("请先登录");
        if (topicRouteRuntimeService == null) return error("参数有误");
        try {
            return success(CheckReceiptProjection.project(topicRouteRuntimeService.rest(memberId, Convert.toLong(topicId, 0L), activityId,
                    Convert.toLong(nodeId, 0L))));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return error(e.getMessage());
        }
    }

    @Operation(summary = "接受魔鬼交易(掷骰前,代价换加值)")
    @PostMapping("/bargain")
    public AjaxResult bargain(String topicId, Long activityId, String nodeId, String checkId) {
        Long memberId = currentMemberId();
        if (memberId == null) return coded(HttpStatus.UNAUTHORIZED, "请先登录", "CHECK_LOGIN_REQUIRED");
        if (topicRouteRuntimeService == null) return coded(HttpStatus.ERROR, "参数有误", "CHECK_UNAVAILABLE");
        try {
            return success(CheckReceiptProjection.project(topicRouteRuntimeService.bargain(memberId, Convert.toLong(topicId, 0L), activityId,
                    Convert.toLong(nodeId, 0L), checkId)));
        } catch (ServiceException e) {
            return coded(e.getCode() == null ? HttpStatus.ERROR : e.getCode(), e.getMessage(), e.getDetailMessage());
        } catch (IllegalArgumentException e) {
            return coded(HttpStatus.BAD_REQUEST, e.getMessage(), "CHECK_BAD_REQUEST");
        } catch (IllegalStateException e) {
            return coded(HttpStatus.CONFLICT, e.getMessage(), "CHECK_REJECTED");
        }
    }

    @Operation(summary = "花动量补足失败的检定(掷骰后、结算前)")
    @PostMapping("/momentum")
    public AjaxResult momentum(String topicId, Long activityId, String nodeId, String checkId) {
        Long memberId = currentMemberId();
        if (memberId == null) return coded(HttpStatus.UNAUTHORIZED, "请先登录", "CHECK_LOGIN_REQUIRED");
        if (topicRouteRuntimeService == null) return coded(HttpStatus.ERROR, "参数有误", "CHECK_UNAVAILABLE");
        try {
            return success(CheckReceiptProjection.project(topicRouteRuntimeService.spendMomentum(memberId, Convert.toLong(topicId, 0L), activityId,
                    Convert.toLong(nodeId, 0L), checkId)));
        } catch (ServiceException e) {
            return coded(e.getCode() == null ? HttpStatus.ERROR : e.getCode(), e.getMessage(), e.getDetailMessage());
        } catch (IllegalArgumentException e) {
            return coded(HttpStatus.BAD_REQUEST, e.getMessage(), "CHECK_BAD_REQUEST");
        } catch (IllegalStateException e) {
            return coded(HttpStatus.CONFLICT, e.getMessage(), "CHECK_REJECTED");
        }
    }

    @GetMapping("/receipt")
    public AjaxResult receipt(Long sessionId, Long nodeId, String checkId, String action) {
        Long memberId = currentMemberId();
        if (memberId == null) return coded(401, "请先登录", "CHECK_LOGIN_REQUIRED");
        if (topicRouteRuntimeService == null) return coded(503, "检定服务不可用", "CHECK_UNAVAILABLE");
        try {
            return success(CheckReceiptProjection.project(topicRouteRuntimeService.checkReceipt(memberId,
                    sessionId, nodeId, checkId, action)));
        } catch (ServiceException e) {
            return coded(e.getCode() == null ? 500 : e.getCode(), e.getMessage(), "CHECK_RECEIPT_UNKNOWN");
        } catch (IllegalArgumentException e) {
            return coded(400, e.getMessage(), "CHECK_BAD_REQUEST");
        }
    }

    // ---- 掷骰一局(合同 contract/dice-run 第 1 节)。成功都回整份状态,规则全在服务层 ----

    @Operation(summary = "掷骰一局:现在的状态")
    @GetMapping("/run/state")
    public AjaxResult runState(String topicId, String activityId, String sessionId, String pet, String nodeId) {
        return answered(() -> {
            JsonNode run = topicRouteRuntimeService.diceRunState(currentMemberId(), id(topicId), id(activityId), id(sessionId), pet);
            // 没有掷骰的局带着 nodeId 来:回这一题逐项判到哪了
            return id(nodeId) == null || run.path("enabled").asBoolean() || advancedGameRuntimeService == null ? run
                    : advancedGameRuntimeService.stepChecks(currentMemberId(), id(activityId), id(topicId), id(nodeId));
        });
    }

    @Operation(summary = "掷骰一局:开局那一掷")
    @PostMapping("/run/start")
    public AjaxResult runStart(String topicId, String activityId, String sessionId, String pet) {
        return run(topicId, activityId, sessionId, "start", args().put("pet", pet));
    }

    @Operation(summary = "掷骰一局:分点")
    @PostMapping("/run/points")
    public AjaxResult runPoints(String topicId, String activityId, String sessionId, String hp, String sta, String luck) {
        return run(topicId, activityId, sessionId, "points", args().put("hp", number(hp)).put("sta", number(sta)).put("luck", number(luck)));
    }

    @Operation(summary = "掷骰一局:路上、结尾掷一次")
    @PostMapping("/run/roll")
    public AjaxResult runRoll(String topicId, String activityId, String sessionId, String at) {
        return run(topicId, activityId, sessionId, "roll", args().put("at", at));
    }

    @Operation(summary = "掷骰一局:幸运烧光再掷一次")
    @PostMapping("/run/reroll")
    public AjaxResult runReroll(String topicId, String activityId, String sessionId, String at, String seq) {
        ObjectNode args = args().put("at", at);
        if (seq != null) args.put("seq", number(seq));
        return run(topicId, activityId, sessionId, "reroll", args);
    }

    @Operation(summary = "掷骰一局:差一点,花 1 点幸运总点数加一")
    @PostMapping("/run/nudge")
    public AjaxResult runNudge(String topicId, String activityId, String sessionId, String at, String seq, String rerolls) {
        ObjectNode args = args().put("at", at).put("seq", number(seq));
        if (rerolls != null) args.put("rerolls", number(rerolls));
        return run(topicId, activityId, sessionId, "nudge", args);
    }

    @Operation(summary = "掷骰一局:每站摸一件")
    @PostMapping("/run/touch")
    public AjaxResult runTouch(String topicId, String activityId, String sessionId, String stop) {
        return run(topicId, activityId, sessionId, "touch", args().put("stop", number(stop)));
    }

    @Operation(summary = "掷骰一局:宠物挖到的零件进背包")
    @PostMapping("/run/take")
    public AjaxResult runTake(String topicId, String activityId, String sessionId, String stop) {
        return run(topicId, activityId, sessionId, "take", args().put("stop", number(stop)));
    }

    @Operation(summary = "掷骰一局:不重掷")
    @PostMapping("/run/accept")
    public AjaxResult runAccept(String topicId, String activityId, String sessionId, String at, String rerolls) {
        ObjectNode args = args().put("at", at);
        if (rerolls != null) args.put("rerolls", number(rerolls));
        return run(topicId, activityId, sessionId, "accept", args);
    }

    @Operation(summary = "掷骰一局:归零以后恢复")
    @PostMapping("/run/heal")
    public AjaxResult runHeal(String topicId, String activityId, String sessionId, String what, String seq, String ball) {
        ObjectNode args = args().put("what", what).put("seq", number(seq));
        if (ball != null) {
            Integer mode = number(ball);
            if (mode == null || (mode != 1 && mode != 2)) return answered(() -> { throw badRequest(); });
            args.put("ball", mode);
        }
        return run(topicId, activityId, sessionId, "heal", args);
    }

    @Operation(summary = "掷骰一局:跟宠物做成一件事")
    @PostMapping("/run/deed")
    public AjaxResult runDeed(String topicId, String activityId, String sessionId, String stop) {
        return run(topicId, activityId, sessionId, "deed", args().put("stop", number(stop)));
    }

    @Operation(summary = "掷骰一局:交支线那道题")
    @PostMapping("/run/side")
    public AjaxResult runSide(String topicId, String activityId, String sessionId, String seq, String payload) {
        return run(topicId, activityId, sessionId, "side", args().put("seq", number(seq)).put("payload", payload));
    }

    @Operation(summary = "个人掷骰题面已打开，按本次进入的编号去重")
    @RateLimiter(time = 10, count = 60, limitType = LimitType.MEMBER)
    @PostMapping("/run/enter")
    public AjaxResult runEnter(String topicId, String activityId, String sessionId, String nodeId,
                               String gameId, String gameVersion, String kit, String entryId, String entrySeq, String openId) {
        return answered(() -> topicRouteRuntimeService.diceRunAct(currentMemberId(), id(topicId), id(activityId),
                id(sessionId), "enter", args().put("nodeId", id(nodeId)).put("gameId", id(gameId)).put("gameVersion", id(gameVersion))
                        .put("kit", kit).put("entryId", entryId).put("entrySeq", id(entrySeq)).put("openId", openId)));
    }

    public AjaxResult runCheck(String topicId, String activityId, String sessionId, String stop, String nodeId, String seq, String payload) {
        return runCheck(topicId, activityId, sessionId, stop, nodeId, seq, payload, null);
    }

    @Operation(summary = "逐项判题:掷骰的局传 stop,没有掷骰的局传 nodeId")
    @RateLimiter(time = 10, count = 60, limitType = LimitType.MEMBER)
    @PostMapping("/run/check")
    public AjaxResult runCheck(String topicId, String activityId, String sessionId, String stop, String nodeId, String seq, String payload, String openId) {
        if (stop == null && nodeId != null) return answered(() -> {
            if (advancedGameRuntimeService == null || id(nodeId) == null
                    || topicRouteRuntimeService.diceRunState(currentMemberId(), id(topicId), id(activityId), id(sessionId), null)
                            .path("enabled").asBoolean()) throw badRequest();
            if (openId != null) return advancedGameRuntimeService.checkStep(currentMemberId(), id(activityId),
                    id(topicId), id(nodeId), number(seq), payload, openId);
            return advancedGameRuntimeService.checkStep(currentMemberId(), id(activityId), id(topicId), id(nodeId), number(seq), payload);
        });
        ObjectNode checkArgs = args().put("stop", number(stop)).put("seq", number(seq)).put("payload", payload);
        if (openId != null) checkArgs.put("openId", openId);
        return run(topicId, activityId, sessionId, "check", checkArgs);
    }

    @Operation(summary = "掷骰一局:幸运换一条提示")
    @PostMapping("/run/hint")
    public AjaxResult runHint(String topicId, String activityId, String sessionId, String stop, String seq) {
        return run(topicId, activityId, sessionId, "hint", args().put("stop", number(stop)).put("seq", number(seq)));
    }

    @Operation(summary = "掷骰一局:用掉、丢掉、装进背包")
    @PostMapping("/run/item")
    public AjaxResult runItem(String topicId, String activityId, String sessionId, @RequestParam(value = "do", required = false) String action, String stop, String from) {
        ObjectNode args = args().put("do", action).put("stop", number(stop));
        return run(topicId, activityId, sessionId, "item", from == null ? args : args.put("from", from));
    }

    @Operation(summary = "掷骰一局:宠物模式里问了一句")
    @PostMapping("/run/ask")
    public AjaxResult runAsk(String topicId, String activityId, String sessionId, String stop, String i) {
        return run(topicId, activityId, sessionId, "ask", args().put("stop", number(stop)).put("i", number(i)));
    }

    private AjaxResult run(String topicId, String activityId, String sessionId, String op, ObjectNode args) {
        return answered(() -> topicRouteRuntimeService.diceRunAct(currentMemberId(), id(topicId), id(activityId), id(sessionId), op, args));
    }

    private AjaxResult answered(Supplier<JsonNode> step) {
        if (currentMemberId() == null) return coded(HttpStatus.UNAUTHORIZED, "请先登录", "DR_LOGIN");
        if (topicRouteRuntimeService == null) return coded(HttpStatus.ERROR, "服务暂时不可用，请稍后再试", "DR_UNAVAILABLE");
        try {
            return success(step.get());
        } catch (ServiceException e) {
            AjaxResult refused = coded(e.getCode() == null ? HttpStatus.ERROR : e.getCode(), e.getMessage(),
                    e.getDetailMessage() == null ? "DR_UNAVAILABLE" : e.getDetailMessage());
            if (e.getData() != null) refused.put(AjaxResult.DATA_TAG, e.getData());
            return refused;
        }
    }

    private static ObjectNode args() { return JsonNodeFactory.instance.objectNode(); }

    /** 没传是 null;传了却不是编号,整个请求不认。 */
    private static Long id(String raw) {
        if (raw == null || raw.trim().isEmpty()) return null;
        if (raw.trim().matches("[0-9]{1,18}")) return Long.valueOf(raw.trim());
        throw badRequest();
    }

    private static ServiceException badRequest() {
        return new ServiceException("这一步没认出来，再试一次", HttpStatus.BAD_REQUEST).setDetailMessage("DR_BAD_REQUEST");
    }

    /** 不是整数就不填,由服务层回「没认出来」。 */
    private static Integer number(String raw) { return raw == null ? null : Convert.toInt(raw.trim(), null); }

    /** F6 新接口统一带 errorCode;老四个接口的返回形状不动。 */
    private static AjaxResult coded(int code, String message, String errorCode) {
        AjaxResult result = new AjaxResult(code, message);
        result.put("errorCode", errorCode == null ? "CHECK_REJECTED" : errorCode);
        return result;
    }

    private Long currentMemberId() {
        try {
            Long id = getAppUserId();
            return id == null || id <= 0L ? null : id;
        } catch (Exception e) {
            return null;
        }
    }
}
