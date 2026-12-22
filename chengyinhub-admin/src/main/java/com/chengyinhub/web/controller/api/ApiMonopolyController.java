package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.monopoly.IMonopolyBattleService;
import com.chengyinhub.business.service.monopoly.IMonopolyGameService;
import com.chengyinhub.business.service.monopoly.IMonopolySeasonService;
import com.chengyinhub.business.service.monopoly.MonopolyCommand;
import com.chengyinhub.business.service.monopoly.MonopolyGuardService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.function.Supplier;

/**
 * 城市大富翁(City Monopoly)玩家接口。App 与小程序共用同一组路径与同一套登录(JWT)。
 * 业主 2026-12-19 批准(决策 #60);规则见 chein-app handoff/CITY-MONOPOLY-PLAN-1204.md §2。
 *
 * <p>全部接口要求登录(SecurityConfig 默认鉴权,未加任何匿名放行)。写接口必带
 * {@code Idempotency-Key}(或 body.requestId)与 {@code X-Device-Id};所有判定在服务层,
 * 这里只做登录与参数形状。完整说明:docs/city-monopoly/API.md。
 */
@RestController
@Tag(name = "城市大富翁")
@RequestMapping("/api/monopoly")
public class ApiMonopolyController extends BaseController
{
    @Autowired
    private IMonopolyGameService game;

    @Autowired
    private IMonopolyBattleService battles;

    @Autowired
    private IMonopolySeasonService seasons;

    /** 写接口请求体。位置相关的操作要带此刻定位。 */
    public static class ActionBody
    {
        private String requestId;
        private Double lat;
        private Double lng;
        private Double accuracy;
        private Boolean simulated;
        private String photoUrl;
        private Boolean raise;

        public String getRequestId() { return requestId; }
        public void setRequestId(String requestId) { this.requestId = requestId; }
        public Double getLat() { return lat; }
        public void setLat(Double lat) { this.lat = lat; }
        public Double getLng() { return lng; }
        public void setLng(Double lng) { this.lng = lng; }
        public Double getAccuracy() { return accuracy; }
        public void setAccuracy(Double accuracy) { this.accuracy = accuracy; }
        public Boolean getSimulated() { return simulated; }
        public void setSimulated(Boolean simulated) { this.simulated = simulated; }
        public String getPhotoUrl() { return photoUrl; }
        public void setPhotoUrl(String photoUrl) { this.photoUrl = photoUrl; }
        public Boolean getRaise() { return raise; }
        public void setRaise(Boolean raise) { this.raise = raise; }
    }

    public static class SettingsBody
    {
        private Boolean showStatus;

        public Boolean getShowStatus() { return showStatus; }
        public void setShowStatus(Boolean showStatus) { this.showStatus = showStatus; }
    }

    private Long uid()
    {
        try {
            Long id = getAppUserId();
            return id == null ? 0L : id;
        } catch (Exception e) {
            return 0L;
        }
    }

    private AjaxResult run(Supplier<Object> work)
    {
        if (uid() <= 0) return new AjaxResult(401, "请先登录");
        try {
            return success(work.get());
        } catch (ServiceException e) {
            return codedServiceException(e);
        }
    }

    private static MonopolyCommand cmd(ActionBody body, String idempotencyKey, String deviceId)
    {
        ActionBody b = body == null ? new ActionBody() : body;
        String requestId = idempotencyKey != null && !idempotencyKey.isBlank() ? idempotencyKey : b.getRequestId();
        MonopolyGuardService.Location loc = new MonopolyGuardService.Location(b.getLat(), b.getLng(), b.getAccuracy(),
                b.getSimulated());
        return new MonopolyCommand(requestId, deviceId, loc, b.getPhotoUrl(), Boolean.TRUE.equals(b.getRaise()));
    }

    private static boolean badId(Long id)
    {
        return id == null || id <= 0;
    }

    // ── 读 ──

    @Operation(summary = "我的城币、声望、解锁、赛季进度")
    @GetMapping("/me")
    public AjaxResult me()
    {
        return run(() -> game.me(uid()));
    }

    @Operation(summary = "附近的店(真实地图)")
    @GetMapping("/shops/nearby")
    public AjaxResult nearby(@RequestParam(required = false) Double lat, @RequestParam(required = false) Double lng,
                             @RequestParam(required = false) Double radius)
    {
        if (lat == null || lng == null || !Double.isFinite(lat) || !Double.isFinite(lng)
                || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            return error("经纬度格式不正确");
        }
        return run(() -> game.nearby(uid(), lat, lng, radius));
    }

    @Operation(summary = "店铺卡")
    @GetMapping("/shops/{shopId}")
    public AjaxResult shop(@PathVariable Long shopId)
    {
        if (badId(shopId)) return error("参数有误");
        return run(() -> game.shop(uid(), shopId));
    }

    @Operation(summary = "我的地盘:我的店 + 在我店留下痕迹的人")
    @GetMapping("/my/shops")
    public AjaxResult myShops()
    {
        return run(() -> game.myShops(uid()));
    }

    @Operation(summary = "地契收藏(按街区)")
    @GetMapping("/deeds")
    public AjaxResult deeds()
    {
        return run(() -> game.deeds(uid()));
    }

    @Operation(summary = "今日路线(首次调用按定位生成)")
    @GetMapping("/route/today")
    public AjaxResult route(@RequestParam(required = false) Double lat, @RequestParam(required = false) Double lng)
    {
        return run(() -> game.routeToday(uid(), lat, lng));
    }

    @Operation(summary = "当前赛季与目标进度")
    @GetMapping("/season")
    public AjaxResult season()
    {
        return run(() -> seasons.current(uid()));
    }

    @Operation(summary = "城市局每周过路费记录")
    @GetMapping("/tolls")
    public AjaxResult tolls()
    {
        return run(() -> seasons.tolls(uid()));
    }

    @Operation(summary = "城币流水(审计)")
    @GetMapping("/ledger")
    public AjaxResult ledger(@RequestParam(required = false) Long beforeId, @RequestParam(required = false) Integer limit)
    {
        return run(() -> game.ledger(uid(), beforeId, limit));
    }

    @Operation(summary = "抢夺详情(仅攻守双方)")
    @GetMapping("/battles/{battleId}")
    public AjaxResult battle(@PathVariable Long battleId)
    {
        if (badId(battleId)) return error("参数有误");
        return run(() -> battles.battle(uid(), battleId));
    }

    @Operation(summary = "正在抢我店的抢夺")
    @GetMapping("/battles/incoming")
    public AjaxResult incoming()
    {
        return run(() -> battles.incomingBattles(uid()));
    }

    @Operation(summary = "收购报价:box=in 收到的 / out 发出的")
    @GetMapping("/offers")
    public AjaxResult offers(@RequestParam(defaultValue = "in") String box)
    {
        if (!"in".equals(box) && !"out".equals(box)) return error("box 只能是 in 或 out");
        return run(() -> battles.offers(uid(), "in".equals(box)));
    }

    // ── 写 ──

    @Operation(summary = "拍照打卡(别人的店付租、空店免费)")
    @PostMapping("/shops/{shopId}/checkin")
    public AjaxResult checkin(@PathVariable Long shopId, @RequestBody(required = false) ActionBody body,
                              @RequestHeader(value = "Idempotency-Key", required = false) String key,
                              @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(shopId)) return error("参数有误");
        return run(() -> game.checkin(uid(), shopId, cmd(body, key, device)));
    }

    @Operation(summary = "圈店:开始在门口停留(需当天已打卡)")
    @PostMapping("/shops/{shopId}/claim/start")
    public AjaxResult claimStart(@PathVariable Long shopId, @RequestBody(required = false) ActionBody body,
                                 @RequestHeader(value = "Idempotency-Key", required = false) String key,
                                 @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(shopId)) return error("参数有误");
        return run(() -> game.claimStart(uid(), shopId, cmd(body, key, device)));
    }

    @Operation(summary = "圈店:停留满 60 秒后确认付款(褪色店原主半价收回)")
    @PostMapping("/shops/{shopId}/claim/confirm")
    public AjaxResult claimConfirm(@PathVariable Long shopId, @RequestBody(required = false) ActionBody body,
                                   @RequestHeader(value = "Idempotency-Key", required = false) String key,
                                   @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(shopId)) return error("参数有误");
        return run(() -> game.claimConfirm(uid(), shopId, cmd(body, key, device)));
    }

    @Operation(summary = "自己的店:开始到店停留")
    @PostMapping("/shops/{shopId}/arrival/start")
    public AjaxResult arrivalStart(@PathVariable Long shopId, @RequestBody(required = false) ActionBody body,
                                   @RequestHeader(value = "Idempotency-Key", required = false) String key,
                                   @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(shopId)) return error("参数有误");
        return run(() -> game.arrivalStart(uid(), shopId, cmd(body, key, device)));
    }

    @Operation(summary = "自己的店:停留满 30 秒,刷新风化时钟")
    @PostMapping("/shops/{shopId}/arrival/confirm")
    public AjaxResult arrivalConfirm(@PathVariable Long shopId, @RequestBody(required = false) ActionBody body,
                                     @RequestHeader(value = "Idempotency-Key", required = false) String key,
                                     @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(shopId)) return error("参数有误");
        return run(() -> game.arrivalConfirm(uid(), shopId, cmd(body, key, device)));
    }

    @Operation(summary = "护盾 ✦60 / 12 小时")
    @PostMapping("/shops/{shopId}/shield")
    public AjaxResult shield(@PathVariable Long shopId, @RequestBody(required = false) ActionBody body,
                             @RequestHeader(value = "Idempotency-Key", required = false) String key,
                             @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(shopId)) return error("参数有误");
        return run(() -> game.shield(uid(), shopId, cmd(body, key, device)));
    }

    @Operation(summary = "抢夺:到店掷 d20(raise=true 加注 ×2)")
    @PostMapping("/shops/{shopId}/attack")
    public AjaxResult attack(@PathVariable Long shopId, @RequestBody(required = false) ActionBody body,
                             @RequestHeader(value = "Idempotency-Key", required = false) String key,
                             @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(shopId)) return error("参数有误");
        return run(() -> battles.attack(uid(), shopId, cmd(body, key, device)));
    }

    @Operation(summary = "守店:10 分钟内到店掷 d20")
    @PostMapping("/battles/{battleId}/defend")
    public AjaxResult defend(@PathVariable Long battleId, @RequestBody(required = false) ActionBody body,
                             @RequestHeader(value = "Idempotency-Key", required = false) String key,
                             @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(battleId)) return error("参数有误");
        return run(() -> battles.defend(uid(), battleId, cmd(body, key, device)));
    }

    @Operation(summary = "发出收购报价(声望 Lv5,价值 ×1.6,托管)")
    @PostMapping("/shops/{shopId}/offers")
    public AjaxResult makeOffer(@PathVariable Long shopId, @RequestBody(required = false) ActionBody body,
                                @RequestHeader(value = "Idempotency-Key", required = false) String key,
                                @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(shopId)) return error("参数有误");
        return run(() -> battles.makeOffer(uid(), shopId, cmd(body, key, device)));
    }

    @Operation(summary = "店主接受报价(24 小时内)")
    @PostMapping("/offers/{offerId}/accept")
    public AjaxResult accept(@PathVariable Long offerId, @RequestBody(required = false) ActionBody body,
                             @RequestHeader(value = "Idempotency-Key", required = false) String key,
                             @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(offerId)) return error("参数有误");
        return run(() -> battles.acceptOffer(uid(), offerId, cmd(body, key, device)));
    }

    @Operation(summary = "店主拒绝报价(退还托管)")
    @PostMapping("/offers/{offerId}/decline")
    public AjaxResult decline(@PathVariable Long offerId, @RequestBody(required = false) ActionBody body,
                              @RequestHeader(value = "Idempotency-Key", required = false) String key,
                              @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(offerId)) return error("参数有误");
        return run(() -> battles.declineOffer(uid(), offerId, cmd(body, key, device)));
    }

    @Operation(summary = "出价人撤回报价(退还托管)")
    @PostMapping("/offers/{offerId}/cancel")
    public AjaxResult cancel(@PathVariable Long offerId, @RequestBody(required = false) ActionBody body,
                             @RequestHeader(value = "Idempotency-Key", required = false) String key,
                             @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        if (badId(offerId)) return error("参数有误");
        return run(() -> battles.cancelOffer(uid(), offerId, cmd(body, key, device)));
    }

    @Operation(summary = "抽机会卡(每天 2 次,今日路线走完 +1)")
    @PostMapping("/chance/draw")
    public AjaxResult draw(@RequestBody(required = false) ActionBody body,
                           @RequestHeader(value = "Idempotency-Key", required = false) String key,
                           @RequestHeader(value = "X-Device-Id", required = false) String device)
    {
        return run(() -> game.drawChance(uid(), cmd(body, key, device)));
    }

    @Operation(summary = "设置:在地图上显示我的状态")
    @PostMapping("/settings")
    public AjaxResult settings(@RequestBody(required = false) SettingsBody body)
    {
        if (body == null || body.getShowStatus() == null) return error("缺少 showStatus");
        return run(() -> game.updateSettings(uid(), body.getShowStatus()));
    }
}
