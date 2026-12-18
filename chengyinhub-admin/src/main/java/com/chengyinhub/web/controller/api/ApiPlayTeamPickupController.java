package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.service.IPlayTeamService;
import com.chengyinhub.business.service.impl.PlayTeamPickupFeatureGate;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.enums.LimitType;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 找队友(pick-up teams):同一场的持票玩家组 2–4 人公开队伍,开场前即时加入,场次结束自动解散。
 * 复用 play_team(join_mode=3)与 PlayTeamServiceImpl;退队 / 解散沿用 /api/team/quit、/api/team/disband。
 * 全部端点受 feature.flag.pickupTeams 控制(关闭即 404),且要求登录。
 */
@RestController
@Tag(name = "找队友")
@RequestMapping("/api/team/pickup")
public class ApiPlayTeamPickupController extends BaseController {

    @Autowired
    private IPlayTeamService playTeamService;
    @Autowired
    private PlayTeamPickupFeatureGate featureGate;

    @Operation(summary = "本场找队友队伍与本人状态")
    @PostMapping("/list")
    public AjaxResult list(@RequestBody(required = false) Map<String, Object> body) {
        featureGate.requireEnabled();
        Long memberId = getAppUserId();
        Map<String, Object> input = body == null ? Collections.emptyMap() : body;
        try {
            return AjaxResult.success(playTeamService.pickupList(Convert.toLong(input.get("activityId"), 0L), memberId));
        } catch (RuntimeException e) {
            return fail(e);
        }
    }

    @Operation(summary = "发起找队友队伍(2–4 人)")
    @PostMapping("/create")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult create(@RequestBody(required = false) Map<String, Object> body) {
        featureGate.requireEnabled();
        Long memberId = getAppUserId();
        Map<String, Object> input = body == null ? Collections.emptyMap() : body;
        try {
            PlayTeam team = playTeamService.createPickup(memberId,
                    Convert.toLong(input.get("activityId"), 0L),
                    Convert.toStr(input.get("title"), null),
                    input.get("maxMembers") == null ? null : Convert.toInt(input.get("maxMembers"), 0));
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("teamId", team.getId());
            result.put("maxMembers", team.getMaxMembers());
            result.put("joinedCount", team.getJoinedCount());
            result.put("inviteCode", team.getInviteCode());
            return AjaxResult.success("队伍已发起", result);
        } catch (RuntimeException e) {
            return fail(e);
        }
    }

    @Operation(summary = "即时加入找队友队伍(需持票且已完成身份验证)")
    @PostMapping("/join")
    @RateLimiter(time = 60, count = 20, limitType = LimitType.MEMBER)
    public AjaxResult join(@RequestBody(required = false) Map<String, Object> body) {
        featureGate.requireEnabled();
        Long memberId = getAppUserId();
        Map<String, Object> input = body == null ? Collections.emptyMap() : body;
        String requestId = Convert.toStr(input.get("requestId"), null);
        if (requestId != null && (requestId.length() > 64 || !requestId.matches("[A-Za-z0-9_-]+"))) {
            return error("请求号无效");
        }
        try {
            Map<String, Object> result = new LinkedHashMap<>(playTeamService.joinPickup(
                    Convert.toLong(input.get("teamId"), 0L), memberId));
            result.put("requestId", requestId);
            return AjaxResult.success(Boolean.TRUE.equals(result.get("alreadyJoined")) ? "你已在这支队伍里" : "已加入队伍", result);
        } catch (RuntimeException e) {
            return fail(e);
        }
    }

    private AjaxResult fail(RuntimeException e) {
        AjaxResult result = error(e.getMessage());
        if (e instanceof IPlayTeamService.TeamRejection) {
            result.put("errorCode", ((IPlayTeamService.TeamRejection) e).getErrorCode());
        }
        return result;
    }
}
