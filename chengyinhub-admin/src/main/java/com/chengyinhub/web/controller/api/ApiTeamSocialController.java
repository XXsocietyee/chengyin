package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.ITeamSocialService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * r17 L15 组队社交层:同步会话 / 团队指认 / 内鬼模式 + 导演台接管。
 * 全部只认登录本人;队员写口在服务里校验「本人在这一场这支队、且是领队」,导演台写口校验俱乐部 EVENT_OPERATE。
 * 轮询 4–10 秒一次即可,不上 WebSocket。
 */
@RestController
@Tag(name = "组队社交层")
@RequestMapping("/api/team/social")
public class ApiTeamSocialController extends BaseController {

    @Autowired
    private ITeamSocialService teamSocialService;
    @Autowired(required = false)
    private IWxContentSecurityService wxContentSecurityService;
    @Autowired(required = false)
    private IUmsMemberService umsMemberService;

    @Operation(summary = "本人视角的队伍社交状态(轮询)")
    @GetMapping("/state")
    public AjaxResult state(Long activityId) {
        return run(me -> teamSocialService.state(me, activityId));
    }

    @Operation(summary = "领队:暂停 / 继续 / 上报所在站")
    @PostMapping("/sync")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult sync(@RequestBody Map<String, Object> body) {
        return run(me -> teamSocialService.sync(me, id(body, "activityId"), str(body, "action"), id(body, "nodeId")));
    }

    @Operation(summary = "领队:开 / 关内鬼模式")
    @PostMapping("/imposter")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult imposter(@RequestBody Map<String, Object> body) {
        return run(me -> teamSocialService.imposter(me, id(body, "activityId"), yes(body == null ? null : body.get("on"))));
    }

    @Operation(summary = "领队:发起一轮团队投票")
    @PostMapping("/vote/open")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult openVote(@RequestBody Map<String, Object> body) {
        return run(me -> {
            List<Map<String, Object>> options = options(body);
            if (!options.isEmpty()) {
                StringBuilder text = new StringBuilder();
                for (Map<String, Object> o : options) text.append(o.get("label")).append('\n');
                screen(me, text.toString());
            }
            return teamSocialService.openVote(me, id(body, "activityId"), str(body, "kind"), id(body, "nodeId"), options);
        });
    }

    @Operation(summary = "队员投票(公布前可改)")
    @PostMapping("/vote/cast")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult castVote(@RequestBody Map<String, Object> body) {
        return run(me -> teamSocialService.castVote(me, id(body, "activityId"), str(body, "voteId"), str(body, "choice")));
    }

    @Operation(summary = "领队:收票公布")
    @PostMapping("/vote/close")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult closeVote(@RequestBody Map<String, Object> body) {
        return run(me -> teamSocialService.closeVote(me, id(body, "activityId"), str(body, "voteId")));
    }

    @Operation(summary = "导演台:本场队伍社交状态")
    @GetMapping("/director")
    public AjaxResult director(Long clubId, Long activityId) {
        return run(me -> teamSocialService.directorView(me, clubId, activityId));
    }

    @Operation(summary = "导演台:人工接管内鬼模式 / 投票 / 解除暂停")
    @PostMapping("/director")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult directorAct(@RequestBody Map<String, Object> body) {
        return run(me -> {
            String goal = str(body, "goal");
            if (goal != null && !goal.trim().isEmpty()) screen(me, goal.trim());
            return teamSocialService.directorAct(me, id(body, "clubId"), id(body, "activityId"), id(body, "teamId"),
                    str(body, "action"), id(body, "memberId"), goal);
        });
    }

    private interface Call {
        Object apply(Long me);
    }

    private AjaxResult run(Call call) {
        Long me = memberId();
        if (me == null || me <= 0L) return error("请先登录");
        try {
            return success(call.apply(me));
        } catch (ServiceException | IllegalArgumentException e) {
            return error(e.getMessage());
        }
    }

    /** 给队友看的文字(指认选项 / 导演台改写的目标)送检;没有送检服务时按原样放行,与其他写口同一口径。 */
    private void screen(Long me, String text) {
        if (wxContentSecurityService == null || umsMemberService == null) return;
        String risk = IWxContentSecurityService.checkTextAsMember(wxContentSecurityService, umsMemberService, me, text);
        if (risk != null) throw new ServiceException(risk);
    }

    private Long memberId() {
        try {
            return getAppUserId();
        } catch (Exception e) {
            return 0L;
        }
    }

    private static Long id(Map<String, Object> body, String key) {
        return body == null ? null : Convert.toLong(body.get(key), null);
    }

    private static String str(Map<String, Object> body, String key) {
        Object v = body == null ? null : body.get(key);
        return v == null ? null : String.valueOf(v);
    }

    private static boolean yes(Object v) {
        if (v instanceof Boolean) return (Boolean) v;
        if (v instanceof Number) return ((Number) v).intValue() == 1;
        return "true".equalsIgnoreCase(String.valueOf(v)) || "1".equals(String.valueOf(v));
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> options(Map<String, Object> body) {
        List<Map<String, Object>> out = new ArrayList<>();
        Object raw = body == null ? null : body.get("options");
        if (!(raw instanceof List)) return out;
        for (Object row : (List<Object>) raw) {
            if (row instanceof Map) out.add((Map<String, Object>) row);
            if (out.size() > 8) break;
        }
        return out;
    }
}
