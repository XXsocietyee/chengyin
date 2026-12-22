package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.dto.AnalyticsBatchDTO;
import com.chengyinhub.business.domain.dto.AnalyticsEventDTO;
import com.chengyinhub.business.service.IAnalyticsEventService;
import static com.chengyinhub.business.service.impl.AnalyticsEventServiceImpl.REJECT_REGISTRATION_FACT;
import com.chengyinhub.business.service.IAnalyticsPreferenceService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.utils.StringUtils;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map.Entry;
import java.util.regex.Pattern;

/**
 * P3 行为事件采集接口。
 */
@RestController
@Tag(name = "P3行为事件")
@RequestMapping("/api/analytics")
public class ApiAnalyticsController extends BaseController {

    private static final int MAX_BATCH_SIZE = 50;
    /** 服务端没有给出这一条的落库结果(不应发生):按未确认拒收,客户端出队不重试。 */
    private static final String REJECT_UNCONFIRMED = "UNCONFIRMED";
    private static final int MAX_PROPERTIES_LENGTH = 4000;
    private static final long MAX_EVENT_AGE_MILLIS = 14L * 24 * 60 * 60 * 1000;
    private static final long MAX_FUTURE_SKEW_MILLIS = 5L * 60 * 1000;
    /** 按客户端发送时钟最多校正 24 小时:手机快慢几小时照常收,报多大的偏差都不能把事件挪到任意日期。 */
    static final long MAX_CLOCK_CORRECTION_MILLIS = 24L * 60 * 60 * 1000;
    private static final Pattern BIZ_TYPE_PATTERN = Pattern.compile("[a-z][a-z0-9_]{0,39}");
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
    private static final Set<String> SENSITIVE_PROPERTY_KEYS = new HashSet<>(Arrays.asList(
            "phone", "mobile", "bank", "card", "identity", "idcard", "realname", "name", "email",
            "address", "location", "latitude", "longitude", "openid", "unionid", "session", "token",
            "keyword", "content", "comment", "message", "text", "title", "description"
    ));
    private static final Set<String> ALLOWED_EVENTS = new HashSet<>(Arrays.asList(
            "search_submit",
            "content_view",
            "content_like",
            "content_favorite",
            "content_share",
            "community_post_impression",
            "community_post_open",
            "community_post_qualified_view",
            "signup_start",
            "signup_submit",
            "payment_success",
            "coupon_receive",
            "coupon_verify",
            "topic_publish_success",
            "activity_publish_success",
            "template_reuse",
            "mission_complete",
            "withdrawal_submit",
            "solo_ticket_purchase",
            "play_arrive_success",
            "play_arrive_fallback",
            "node_abandon",
            // 2026-09-09:途中彩蛋整条下线(接口已删、小程序与 App 的入口都撤了),
            //   彩蛋曝光事件一并从白名单摘掉 —— 留一个再也不会有人发的事件名,
            //   只会让后来的人以为这条链路还活着。
            // ⚠️ 这段注释里不许再出现被双引号包起来的字面量:两端的白名单合同
            //   都是拿正则扫这一整段里的双引号字面量,写进注释等于没删,
            //   还会凭空多出一个事件名把合同判红。
            "drop_shown",
            "citymap_view",
            "citymap_share",
            "track_record_start",
            "track_record_finish",
            "track_to_topic",
            "xp_alloc_done",
            "become_leader_cta",
            "play_rec_swap",
            "play_rec_accept",
            // 1.06 体验版真机自报(小程序 pages/play/utils/perf-probe.js,只在体验版 / 开发版发)
            "client_perf",
            "finish_route_recommendation_shown",
            "finish_route_recommendation_click",
            "roam_start",
            "roam_poi_found",
            "roam_finish",
            "roam_discover_reward_click",
            "roam_exploreday_reco_shown",
            "roam_exploreday_reco_click",
            "roam_share_channel",
            // U-171 分享回执 / P1-021 章节块流回落:properties 只放渠道码、原因码。
            "roam_share_complete",
            "roam_share_fail",
            "square_share_complete",
            "square_share_fail",
            "chapter_blocks_parse_failed",
            // 无形陪伴 V1：仅表面展示/关闭，properties 不得带话术、地点或轨迹。
            "roam_route_story_shown",
            "roam_poi_meaning_shown",
            "roam_footprint_hint_shown",
            "roam_footprint_hint_dismissed",
            // 漫游 NPC Event 轨(补充方案 §14.1):properties 只放 eventType/lineLen 等非敏感键,
            // 不放话术原文(FORBIDDEN_KEYS 已拦 text/content/message 等键名,但原文更不该发)。
            "npc_profile_loaded",
            "npc_bubble_impression",
            "npc_chat_open",
            "npc_chat_submit",
            "npc_chat_complete",
            "npc_chat_cancel",
            // CG-01-P2-9 / CG-09-P2-6 / CG-10-P2-6 游玩过程记录:bizType=topic_node,bizId=节点 id;
            // properties 只放 nodeId/level/issueKind 这类码，不放题面、答案或玩家输入原文。
            "stage_enter",
            "hint_open",
            "stage_skip",
            "assisted_complete",
            "wrong_answer",
            "stage_issue_report",
            "material_view",
            // R6 购买与游玩漏斗:结账/支付/开玩/完赛/兑换码的客户端观察；成交与完赛以服务端事实为准。
            "checkout_open",
            "checkout_profile_done",
            "pay_start",
            "pay_cancel",
            "pay_fail",
            "play_start",
            "route_finish",
            "finish_offer_shown",
            "finish_offer_click",
            "code_redeem_open",
            "code_redeem_success",
            // r17-L04 让「卡住」看得见(小程序 pages/play/utils/chapter-events.js 与 chein-app 同名同字段):
            //   bizType=topic_chapter / topic_node,properties 只放 topicId/runId/chapterIdx/blocked/control/code 这类 id 与枚举码。
            "chapter_enter",
            "chapter_end_shown",
            "chapter_continue_tap",
            "tap_dead",
            "kit_fail",
            // 客户端被本接口拒收的计数(只带拒收码与条数),用来发现「管道失明」。
            "analytics_reject",
            // r17-L22 反馈闭环(c6 P1-3/P1-5/P1-6/C2/C7):局后一题满意度 / 切后台 / 判定久等 / 故事流死胡同 / 前端异常计数。
            // properties 只放 topicId/chapterId/nodeId 与枚举码、整数,不放正文、错误原文或坐标。
            "route_survey",
            "play_hide",
            "verdict_wait",
            "flow_dead_end",
            "client_error",
            // App 端使用漏斗：登录会员的一次冷启动；主题海报等内容分享失败（与 content_share 成对），properties 只放渠道码。
            "app_open",
            "content_share_fail",
            // App 内三款城市游戏（大富翁 / 迷雾 / 定向）：开局、终局、加载失败或崩溃；
            // bizType 固定 city_game，不带 bizId；properties 只放 game / resumed / reason 码，不带位置与文字。
            "city_game_start",
            "city_game_finish",
            "city_game_fail"
    ));
    private static final Set<String> CITY_GAME_EVENTS = new HashSet<>(Arrays.asList(
            "city_game_start",
            "city_game_finish",
            "city_game_fail"
    ));
    private static final Set<String> CITY_GAMES = new HashSet<>(Arrays.asList(
            "monopoly", "mist", "orienteering"
    ));
    private static final Set<String> CITY_GAME_FAIL_REASONS = new HashSet<>(Arrays.asList("load", "crash"));
    /** stage_issue_report 的分类码:替代材料 / 找不到 / 看不清 / 逻辑有误 / 卡住了(r17-L22,章末、结局也能报)。 */
    private static final Set<String> STAGE_ISSUE_KINDS = new HashSet<>(Arrays.asList(
            "ALT_MATERIAL", "NOT_FOUND", "UNREADABLE", "LOGIC_ERROR", "STUCK"
    ));
    private static final Set<String> ROAM_AI_SURFACE_EVENTS = new HashSet<>(Arrays.asList(
            "roam_route_story_shown",
            "roam_poi_meaning_shown",
            "roam_footprint_hint_shown",
            "roam_footprint_hint_dismissed"
    ));
    @Autowired
    private IAnalyticsEventService analyticsEventService;
    @Autowired(required = false)
    private IAnalyticsPreferenceService analyticsPreferenceService;

    @Operation(summary = "批量上报行为事件")
    @PostMapping("/events/batch")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult recordBatch(@RequestBody AnalyticsBatchDTO request) {
        // r17-L04:只有「整批形状不对 / 未登录」才整批失败;其余逐条校验,不合法的进 rejected[{index,idempotencyKey,eventName,code}],
        // 合法的照常落库,accepted = 真正落库(含同内容重放)的条数,msg = 第一条拒收的原文案。
        // 老客户端只认 accepted == 批大小,有拒收时照旧当失败重试(已落库的按幂等键重放确认,不重复计);
        // 新客户端(小程序 / chein-app)按 accepted + rejected = 批大小 整批出队,一条坏事件不再把整批永久卡在队列里。
        String error = validateBatch(request);
        if (error != null) {
            return error(error);
        }

        Long memberId = null;
        try {
            memberId = getAppUserId();
        } catch (Exception ignored) {
        }
        if (memberId == null) {
            return error("行为采集需要登录");
        }
        // 本人关掉了使用数据：不做任何业务读取、不落库，按正常确认返回，旧版 App 才不会一直重发。
        // 写库那一侧（AnalyticsEventServiceImpl.recordEach）在事务内再判一次，这里只是提前返回。
        // 缺省值按本会话的登录渠道：App 会话里本人没同意过 = 不采集；小程序会话沿用今天的行为。
        String loginChannel = ApiPrivacyAnalyticsController.sessionChannel(this);
        if (analyticsPreferenceService != null && analyticsPreferenceService.gate(memberId, loginChannel).dropAll()) {
            return acceptedResult(request.getEvents().size(), new ArrayList<>(), null);
        }

        List<AnalyticsEventDTO> events = request.getEvents();
        String[][] rejections = new String[events.size()][];
        long skew = clockSkew(request.getClientNowAtSend());
        String expectedActorScope = "member:" + memberId;
        Map<Long, Long> visiblePostAuthors = new HashMap<>();
        Set<Long> invisiblePostIds = new HashSet<>();
        List<AnalyticsEventDTO> valid = new ArrayList<>();
        List<Integer> validIndexes = new ArrayList<>();
        for (int i = 0; i < events.size(); i++) {
            AnalyticsEventDTO item = events.get(i);
            String[] rejection = validateEvent(item, skew);
            if (rejection == null) {
                rejection = validateScope(item, memberId, expectedActorScope, visiblePostAuthors, invisiblePostIds);
            }
            if (rejection != null) {
                rejections[i] = rejection;
            } else {
                valid.add(item);
                validIndexes.add(i);
            }
        }

        if (!valid.isEmpty()) {
            List<String> stored = analyticsEventService.recordEach(memberId, valid, loginChannel);
            for (int j = 0; j < valid.size(); j++) {
                String code = stored == null || j >= stored.size() ? REJECT_UNCONFIRMED : stored.get(j);
                if (code != null) {
                    rejections[validIndexes.get(j)] = reject(code, serviceMessage(code));
                }
            }
        }

        int accepted = 0;
        String firstMessage = null;
        List<Map<String, Object>> rejected = new ArrayList<>();
        for (int i = 0; i < events.size(); i++) {
            if (rejections[i] == null) {
                accepted++;
                continue;
            }
            AnalyticsEventDTO item = events.get(i);
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("index", i);
            row.put("idempotencyKey", item == null ? null : item.getIdempotencyKey());
            row.put("eventName", item == null ? null : item.getEventName());
            row.put("code", rejections[i][0]);
            rejected.add(row);
            if (firstMessage == null) firstMessage = rejections[i][1];
        }
        return acceptedResult(accepted, rejected, firstMessage);
    }

    private AjaxResult acceptedResult(int accepted, List<Map<String, Object>> rejected, String firstMessage) {
        Map<String, Object> data = new HashMap<>();
        data.put("accepted", accepted);
        data.put("rejected", rejected);
        AjaxResult result = success(data);
        if (firstMessage != null) {
            result.put(AjaxResult.MSG_TAG, firstMessage);
        }
        return result;
    }

    /** 整批级校验:空批 / 超过 50 条。 */
    private String validateBatch(AnalyticsBatchDTO request) {
        if (request == null || request.getEvents() == null || request.getEvents().isEmpty()) {
            return "事件不能为空";
        }
        if (request.getEvents().size() > MAX_BATCH_SIZE) {
            return "单次最多上报50条事件";
        }
        return null;
    }

    /**
     * 服务端时钟 − 客户端发送时钟,封顶 ±24 小时;未带或在 1 分钟内视为 0。
     * 只用来校正时间窗,不改写落库时间(保持幂等重放一致),所以落库时间另有绝对边界,见 {@link #storable}。
     */
    static long clockSkew(Long clientNowAtSend) {
        if (clientNowAtSend == null || clientNowAtSend <= 0) return 0;
        long skew = System.currentTimeMillis() - clientNowAtSend;
        if (Math.abs(skew) < 60_000L) return 0;
        return Math.max(-MAX_CLOCK_CORRECTION_MILLIS, Math.min(MAX_CLOCK_CORRECTION_MILLIS, skew));
    }

    /** 落库的就是客户端原始时间:不管校正怎么算,它都不得早于 14 天 + 24 小时前,也不得晚于 24 小时 + 5 分钟后。 */
    static boolean storable(long occurredAt, long now) {
        return occurredAt >= now - MAX_EVENT_AGE_MILLIS - MAX_CLOCK_CORRECTION_MILLIS
                && occurredAt <= now + MAX_FUTURE_SKEW_MILLIS + MAX_CLOCK_CORRECTION_MILLIS;
    }

    private static String serviceMessage(String code) {
        return REJECT_REGISTRATION_FACT.equals(code) ? "成交埋点必须关联原报名事实" : "事件幂等键已用于不同内容或未确认落库";
    }

    private static String[] reject(String code, String message) {
        return new String[] {code, message};
    }

    /** 单条事件的字段校验;返回 {拒收码, 原错误文案},合法返回 null。 */
    private String[] validateEvent(AnalyticsEventDTO item, long skew) {
        if (item == null || StringUtils.isBlank(item.getEventName())) {
            return reject("EVENT_NAME", "事件名称不能为空");
        }
        if (!ALLOWED_EVENTS.contains(item.getEventName())) {
            return reject("UNKNOWN_EVENT", "不支持的埋点事件：" + item.getEventName());
        }
        if (StringUtils.isBlank(item.getIdempotencyKey())) {
            return reject("IDEMPOTENCY_KEY", item.getEventName().startsWith("community_post_")
                    ? "社区埋点必须携带幂等键" : "埋点必须携带幂等键");
        }
        if (item.getBizType() != null) {
            String normalizedBizType = item.getBizType().trim().toLowerCase(Locale.ROOT);
            if (normalizedBizType.isEmpty()) {
                item.setBizType(null);
            } else if (!BIZ_TYPE_PATTERN.matcher(normalizedBizType).matches()) {
                return reject("BIZ_TYPE", "业务类型格式不合法");
            } else {
                item.setBizType(normalizedBizType);
            }
        }
        if (item.getPropertiesJson() != null && item.getPropertiesJson().length() > MAX_PROPERTIES_LENGTH) {
            return reject("PROPERTIES_TOO_LONG", "事件属性过长");
        }
        if (tooLong(item.getAnonymousId(), 80)
                || tooLong(item.getSessionId(), 80)
                || tooLong(item.getSource(), 80)
                || tooLong(item.getPagePath(), 255)
                || tooLong(item.getBizType(), 40)
                || tooLong(item.getCityCode(), 40)
                || tooLong(item.getIdempotencyKey(), 120)
                || tooLong(item.getActorScope(), 96)) {
            return reject("FIELD_TOO_LONG", "事件字段超过长度限制");
        }
        if (containsSensitiveProperties(item.getPropertiesJson())) {
            return reject("SENSITIVE", "事件属性不得包含敏感个人信息");
        }
        if ("stage_issue_report".equals(item.getEventName()) && !hasStageIssueKind(item.getPropertiesJson())) {
            return reject("ISSUE_KIND", "问题分类不合法");
        }
        if ("route_survey".equals(item.getEventName()) && !hasSurveyScore(item.getPropertiesJson())) {
            return reject("SURVEY_SCORE", "满意度不合法");
        }
        if (ROAM_AI_SURFACE_EVENTS.contains(item.getEventName()) && !isMinimalRoamAiSurfaceEvent(item)) {
            return reject("ROAM_SURFACE", "漫游 AI 表面埋点不得关联业务对象或携带属性");
        }
        if (CITY_GAME_EVENTS.contains(item.getEventName()) && !isCityGameEvent(item)) {
            return reject("CITY_GAME", "城市游戏埋点只接受约定的游戏与原因码");
        }
        if (item.getOccurredAt() != null) {
            long now = System.currentTimeMillis();
            long raw = item.getOccurredAt().getTime();
            long occurredAt = raw + skew;
            if (!storable(raw, now) || occurredAt < now - MAX_EVENT_AGE_MILLIS
                    || occurredAt > now + MAX_FUTURE_SKEW_MILLIS) {
                return reject("TIME_WINDOW", "事件时间超出允许窗口");
            }
        }
        return null;
    }

    /** 身份 / 社区归属校验(原整批循环,改为逐条)。 */
    private String[] validateScope(AnalyticsEventDTO item, Long memberId, String expectedActorScope,
                                   Map<Long, Long> visiblePostAuthors, Set<Long> invisiblePostIds) {
        boolean namedCommunityEvent = item.getEventName().startsWith("community_post_");
        if (namedCommunityEvent && !"community_post".equals(item.getBizType())) {
            return reject("COMMUNITY_BIZ_TYPE", "社区事件业务类型必须为 community_post");
        }
        boolean communityEvent = namedCommunityEvent
                || "community_post".equals(item.getBizType());
        if ((communityEvent || StringUtils.isNotBlank(item.getActorScope()))
                && !expectedActorScope.equals(item.getActorScope())) {
            return reject("ACTOR_SCOPE", "登录状态已变化，请丢弃旧埋点");
        }
        if (communityEvent && (item.getBizId() == null || item.getBizId() <= 0)) {
            return reject("COMMUNITY_POST", "社区埋点必须关联有效帖文");
        }
        if (communityEvent
                && !visiblePostAuthors.containsKey(item.getBizId())
                && !invisiblePostIds.contains(item.getBizId())) {
            Long authorId = analyticsEventService.visibleCommunityPostAuthor(memberId, item.getBizId());
            if (authorId == null) {
                invisiblePostIds.add(item.getBizId());
            } else {
                visiblePostAuthors.put(item.getBizId(), authorId);
            }
        }
        if (communityEvent && invisiblePostIds.contains(item.getBizId())) {
            return reject("COMMUNITY_POST_INVISIBLE", "帖文不存在或不可见");
        }
        if ("community_post_qualified_view".equals(item.getEventName())
                && memberId.equals(visiblePostAuthors.get(item.getBizId()))) {
            return reject("COMMUNITY_OWN_POST", "帖文不可见或不能计入合格阅读");
        }
        return null;
    }

    private boolean tooLong(String value, int maxLength) {
        return value != null && value.length() > maxLength;
    }

    private boolean containsSensitiveProperties(String propertiesJson) {
        if (StringUtils.isBlank(propertiesJson)) {
            return false;
        }
        try {
            JsonNode root = OBJECT_MAPPER.readTree(propertiesJson);
            return root == null || !root.isObject() || containsSensitiveNode(root);
        } catch (Exception e) {
            return true;
        }
    }

    private boolean containsSensitiveNode(JsonNode node) {
        Iterator<Entry<String, JsonNode>> fields = node.fields();
        while (fields.hasNext()) {
            Entry<String, JsonNode> field = fields.next();
            String normalizedKey = field.getKey().replaceAll("[^A-Za-z0-9]", "").toLowerCase();
            for (String sensitiveKey : SENSITIVE_PROPERTY_KEYS) {
                if (normalizedKey.contains(sensitiveKey)) {
                    return true;
                }
            }
            JsonNode value = field.getValue();
            if (value.isContainerNode()) {
                return true;
            }
            if (value.isTextual() && isSensitiveValue(value.asText())) {
                return true;
            }
        }
        return false;
    }

    private boolean isSensitiveValue(String value) {
        return value.matches("^1[3-9]\\d{9}$")
                || value.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")
                || value.matches("^\\d{15,19}$");
    }

    private boolean hasStageIssueKind(String propertiesJson) {
        if (StringUtils.isBlank(propertiesJson)) {
            return false;
        }
        try {
            JsonNode root = OBJECT_MAPPER.readTree(propertiesJson);
            return root != null && root.isObject() && STAGE_ISSUE_KINDS.contains(root.path("issueKind").asText(""));
        } catch (Exception e) {
            return false;
        }
    }

    /** route_survey:score 只能是 1(不满意)/ 2(一般)/ 3(满意)的整数。 */
    private boolean hasSurveyScore(String propertiesJson) {
        if (StringUtils.isBlank(propertiesJson)) {
            return false;
        }
        try {
            JsonNode score = OBJECT_MAPPER.readTree(propertiesJson).path("score");
            return score.isInt() && score.asInt() >= 1 && score.asInt() <= 3;
        } catch (Exception e) {
            return false;
        }
    }

    /** 四个 V1 表面只记“发生过”，避免 session/POI 可被反查成路线或地点。 */
    private boolean isMinimalRoamAiSurfaceEvent(AnalyticsEventDTO item) {
        Long bizId = item.getBizId();
        return (bizId == null || bizId == 0L) && hasEmptyProperties(item.getPropertiesJson());
    }

    /** 只收约定的键与取值：game 必填；resumed 只在开局、且为布尔；reason 只在失败时、且必填。多一个键就拒收。 */
    private boolean isCityGameEvent(AnalyticsEventDTO item) {
        Long bizId = item.getBizId();
        if (!"city_game".equals(item.getBizType()) || (bizId != null && bizId != 0L)
                || StringUtils.isBlank(item.getPropertiesJson())) {
            return false;
        }
        try {
            JsonNode root = OBJECT_MAPPER.readTree(item.getPropertiesJson());
            if (root == null || !root.isObject() || !CITY_GAMES.contains(root.path("game").asText(""))) {
                return false;
            }
            int expected = 1;
            if ("city_game_start".equals(item.getEventName()) && root.has("resumed")) {
                if (!root.path("resumed").isBoolean()) {
                    return false;
                }
                expected++;
            }
            if ("city_game_fail".equals(item.getEventName())) {
                if (!CITY_GAME_FAIL_REASONS.contains(root.path("reason").asText(""))) {
                    return false;
                }
                expected++;
            }
            return root.size() == expected;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean hasEmptyProperties(String propertiesJson) {
        if (StringUtils.isBlank(propertiesJson)) {
            return true;
        }
        try {
            JsonNode root = OBJECT_MAPPER.readTree(propertiesJson);
            return root != null && root.isObject() && root.size() == 0;
        } catch (Exception e) {
            return false;
        }
    }
}
