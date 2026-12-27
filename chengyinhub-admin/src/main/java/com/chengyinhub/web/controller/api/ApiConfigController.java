package com.chengyinhub.web.controller.api;

import com.chengyinhub.common.annotation.Anonymous;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.business.service.ai.SpeechToTextService;
import com.chengyinhub.system.service.ISysConfigService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * M10 灰度功能开关
 *
 * <p>读取 sys_config 中的 feature.flag.* 配置(默认 false)，供小程序启动时拉取入 globalData.features。
 * 缓存复用 RuoYi 的 sys_config Redis 缓存(改配置即清缓存生效)。新功能一律默认关闭。
 */
@RestController
@Tag(name = "灰度功能开关")
@RequestMapping("/api/config")
public class ApiConfigController extends BaseController {

    @Autowired
    private ISysConfigService configService;

    @Autowired
    private NpcFeatureFlags npcFeatureFlags;

    @Autowired
    private CommunityPostFeatureGate communityPostFeatureGate;

    @Autowired
    private SpeechToTextService speechToTextService;

    @Autowired(required = false)
    private com.chengyinhub.business.service.compliance.ComplianceFeatureSwitches complianceFeatureSwitches;

    @Autowired(required = false)
    private com.chengyinhub.business.service.support.FreeExploreBundleSwitches freeExploreBundleSwitches;

    /** 与账号关联接口同一个开关;关着时 App 不摆「绑定手机号 / 微信」入口。 */
    @Value("${chengyin.account-link.enabled:false}")
    private boolean accountLinkEnabled;

    /** 与密码登录接口同一个开关;关着时 App 不摆「密码登录 / 设置密码」入口。 */
    @Value("${chengyin.password-sign-in.enabled:false}")
    private boolean passwordSignInEnabled;

    /**
     * 通用特性键(短名)；实际 sys_config key = "feature.flag." + 短名。
     *
     * <p>漫游提示层与遗留 Chat 键不在此列：前者由 NpcFeatureFlags 读取，后者在无形陪伴 V1 固定下发 false。
     */
    private static final String[] FLAG_KEYS = {
            // X09:只保留真正有读取方的开关。曾经下发但两端都没人读的
            // selfPlay / citymap / eggs / trackRecord / xpBudget 已移除 ——
            // 运营在后台改它们不会有任何效果,留着是个会骗人的按钮。
            // 要重新启用某个开关,先接上判断点再加回来。
            "drops",              // 服务端 RewardDropServiceImpl 读
            "roamDemoPois",       // 小程序 utils/roam-demo-gate.js 读(开发版演示种子门)
            "playTogether",       // 两端都读(PlayCrewService 建队/加入闸 + PlayTogetherFeatureGate 在场名单 + App 一起玩入口),默认关
            "finishNearbyRoute",  // 小程序 play/index.js 读
            "clubMembership",     // 两端都读(ClubMembershipFeatureGate + club 页)
            "giftBuyEntry",       // 小程序主题购买层「买一份送给好友」读(r17-L24),默认关;送礼在 #459 卖票第一批期间不开
            "merchantDeskProducts", // 两端都读(MerchantDeskSwitch 写入口 + 商家工作台商品与履约段),D2 默认关
            "supportTickets", // 服务端 CmsSupportTicketServiceImpl 读;iOS「我的工单」(POST /api/support/tickets/list|detail),默认关
            "appDiagnostics",      // 服务端 AppDiagnosticsFeatureGate 读(POST /api/app/diagnostics);App 据此决定是否上传 MetricKit
            "clubRsvp",           // be-clubs:ClubRsvpFeatureGate(活动回复/分享落地页/照片墙)+ App 活动页,默认关
            "clubCalendarFeed",    // be-clubs:ClubCalendarFeedFeatureGate(日历订阅 ICS + 列表)+ App 俱乐部日历,默认关
            "clubMeetupCheckin",  // 服务端 ClubMeetupCheckinFeatureGate(/api/club/lead/checkin* 与 /medals/my)读,默认关
            "clubEventTimezone",  // 服务端 ClubEventTimezoneFeatureGate(系列/单场的 timezone 写入)读;App 只在开时发送 timezone,默认关
            "usageRecords", // 服务端 ConsentRecordServiceImpl 读;iOS 设置「同意记录」(GET /api/compliance/usage-records),默认关
            "imMessageRequests",  // 两端都读(ImMessageRequestFeatureGate 私信消息请求闸 + App/小程序请求界面),12-19 #46 默认关
            "imGroupExtras"       // 两端都读(ImGroupExtrasFeatureGate 群聊编辑/撤回/置顶/搜索/慢速模式 + App 入口),12-19 #47 默认关
    };

    @Operation(summary = "M10 灰度功能开关:返回各特性 on/off")
    @Anonymous
    @PostMapping("/features")
    public AjaxResult features() {
        Map<String, Object> data = new LinkedHashMap<>();
        for (String k : FLAG_KEYS) {
            data.put(k, readFlag("feature.flag." + k));
        }
        // 漫游提示层与 /api/ai/npc/chat 的端点闸同源；Chat 在 V1 固定为 false。
        data.put("roamNpcEvent", npcFeatureFlags.eventOn());
        data.put("roamNpcChat", npcFeatureFlags.chatOn());
        boolean shopNpcChat = npcFeatureFlags.shopChatOn();
        boolean shopNpcVoice = shopNpcChat && speechToTextService.available();
        data.put("shopNpcChat", shopNpcChat);
        // 两个键同源：shopNpcVoice 是功能键，shopNpcVoiceAvailable 是 App 的能力就绪语义。
        data.put("shopNpcVoice", shopNpcVoice);
        data.put("shopNpcVoiceAvailable", shopNpcVoice);
        data.put("merchantNpcChat", npcFeatureFlags.merchantChatOn());
        data.put("petNpcChat", npcFeatureFlags.petChatOn());
        Long memberId = viewer();
        data.put("communityPostRead", communityPostFeatureGate.canRead(memberId));
        data.put("communityPostWrite", communityPostFeatureGate.canWrite(memberId));
        // R11 p1 F-7:入口按服务端同一个闸显示 —— 功能关着就不摆「发票」「自由探索权益」入口(端点闸照旧)
        data.put("userInvoice", complianceFeatureSwitches != null && complianceFeatureSwitches.userInvoiceOn());
        data.put("freeExploreBundle", freeExploreBundleSwitches != null && freeExploreBundleSwitches.ledgerEnabled());
        data.put("accountLink", accountLinkEnabled);
        data.put("passwordSignIn", passwordSignInEnabled);
        // P0-14 / P2-020:生成式 AI 算法备案号公示位;未配置为空串,小程序据此不显示
        data.put("aigcFilingNo", aigcFilingNo());
        // 2026-12-09 业主开启城市迷雾:小程序默认开,只有后台建了 feature.flag.roamMistV2 这一行才下发(远程关停用)
        // r17-L24 c8 P1-6:只下发已配置、且召回任务开着的订阅模板 ID(与后端发送同一个配置值);没配或任务关着就不出这个键,小程序不弹授权
        Map<String, String> tpl = subscribeTemplates();
        if (!tpl.isEmpty()) data.put("subscribeTpl", tpl);
        Boolean mist = roamMistV2();
        if (mist != null) data.put("roamMistV2", mist);
        // 完成页「下一条路线」:同样默认开,建了 feature.flag.finishNextRoute 才下发(远程关停用)
        Boolean nextRoute = optionalFlag("feature.flag.finishNextRoute");
        if (nextRoute != null) data.put("finishNextRoute", nextRoute);
        return success(data);
    }

    /** 城市迷雾远程开关:sys_config 没有这一行 / 读失败 → null(不下发,小程序按默认开);有就按 flagOn 判定 */
    Boolean roamMistV2() {
        return optionalFlag(ROAM_MIST_V2_KEY);
    }

    private Boolean optionalFlag(String key) {
        try {
            String value = configService.selectConfigByKey(key);
            if (value == null || value.trim().isEmpty()) return null;
            return NpcFeatureFlags.flagOn(value);
        } catch (RuntimeException e) {
            return null;
        }
    }

    static final String ROAM_MIST_V2_KEY = "feature.flag.roamMistV2";

    @org.springframework.beans.factory.annotation.Value("${wx.subscribe.tplRoamRecall:}")
    String tplRoamRecall;

    /** 与发送端 RoamRecallService 同一个配置键:任务关着就没人发,不能让小程序承诺「明天提醒你」。 */
    @org.springframework.beans.factory.annotation.Value("${feature.roamRecall.enabled:false}")
    boolean roamRecallEnabled;

    /** 召回类模板:公众平台建好填 application.yml、并打开 feature.roamRecall.enabled 才两端生效;缺一样都不下发。 */
    Map<String, String> subscribeTemplates() {
        Map<String, String> out = new LinkedHashMap<>();
        if (roamRecallEnabled && tplRoamRecall != null && tplRoamRecall.trim().matches("[\\w-]{20,64}")) out.put("roamRecall", tplRoamRecall.trim());
        return out;
    }

    private Long viewer() {
        try {
            Long id = getAppUserId();
            return id == null ? 0L : id;
        } catch (Exception ignored) {
            return 0L;
        }
    }

    /** sys_config 中的备案号原文(去首尾空白、限 64 字);缺失或读失败为空串。 */
    String aigcFilingNo() {
        try {
            String value = configService.selectConfigByKey(AIGC_FILING_NO_KEY);
            if (value == null) return "";
            value = value.trim();
            return value.length() > 64 ? value.substring(0, 64) : value;
        } catch (RuntimeException e) {
            return "";
        }
    }

    static final String AIGC_FILING_NO_KEY = "aigc.algorithm.filing-no";

    private boolean readFlag(String key) {
        return NpcFeatureFlags.flagOn(configService.selectConfigByKey(key));
    }
}
