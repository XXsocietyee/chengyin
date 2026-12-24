package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.service.support.AdvancedGameClock;
import com.chengyinhub.business.service.support.AdvancedGameRandom;
import com.chengyinhub.business.service.support.BarterGameplay;
import com.chengyinhub.business.service.support.DeductionKits;
import com.chengyinhub.business.service.support.HangmanGameplay;
import com.chengyinhub.common.utils.StringUtils;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.LongSupplier;

/**
 * Closed gameplay-judgement subsystem. No mapper, transaction, runtime callback, reward or charge capability.
 * Frozen config/raw input/current provider objects enter; proposed JSON/local score/choice/evidence leave.
 * "awarded" remains the original per-run JSON flag, not a member balance/coupon grant.
 */
public final class AdvancedActionJudgement {
    private final ObjectMapper objectMapper;
    private final AdvancedGameClock clock;
    private final AdvancedGameRandom random;
    private final LongSupplier attemptIdSource;

    AdvancedActionJudgement(ObjectMapper objectMapper, AdvancedGameClock clock,
                            AdvancedGameRandom random, LongSupplier attemptIdSource) {
        this.objectMapper = objectMapper; this.clock = clock;
        this.random = random; this.attemptIdSource = attemptIdSource;
    }

    enum Action {
        SUBMIT_BLIND_TASTE,
        SUBMIT_ESTIMATE,
        SUBMIT_PRICE_PAIR,
        SUBMIT_HIDDEN_OBJECT,
        DRAW,
        FLIP_COIN,
        ROLL_DICE,
        START_CHALLENGE,
        SUBMIT_REACTION,
        SUBMIT_BALL_SHAKE,
        SUBMIT_QUIET_HOLD,
        SUBMIT_COMPASS,
        SUBMIT_SHOUT,
        SUBMIT_COUNTDOWN,
        SUBMIT_STOPWATCH,
        SUBMIT_QA,
        SUBMIT_SORT,
        SUBMIT_MATCH,
        SUBMIT_CLASSIFY,
        SUBMIT_COMPARE,
        SUBMIT_TYPE_IN,
        /** 逐字猜词:只补空白槽,由 {@code HangmanGameplay} 判定;不加次数、不加费用。 */
        SUBMIT_HANGMAN,
        /** 以物换物:一次交整条换法,由 {@code BarterGameplay} 从初始背包重放判定。 */
        SUBMIT_BARTER,
        /** 调音台:指认哪一轨 + 打开了哪些轨,答案 mixer.answer 只在冻结配置里。 */
        SUBMIT_MIXER,
        /** r17 #12 多槽指认:谁(原 qa 选项)+ 追加陈述槽(怎么 / 为什么)一次交齐,答案仍只在冻结配置。 */
        SUBMIT_ACCUSATION,
        /** r17 #18 推理 kit 家族(DeductionKits):卷宗填句、证言追问 / 出示、街道序列。答案只在冻结配置里。 */
        SUBMIT_CASEBOOK,
        PRESS_TESTIMONY,
        SUBMIT_TESTIMONY,
        SUBMIT_STREET_SEQ,
        REPORT_SENSOR_FAILURE,
        SKIP_SENSOR_STATION
    }
    /** ownedNodes:本人(或本队)在这条路线已完成的站点 id,只给卷宗 / 证言判「卡和证据是否到手」用;其余玩法不读。 */
    record Input(JsonNode config, ObjectNode state, Map<String,Object> payload, Integer score, Long memberId, Set<Long> ownedNodes) {
        Input(JsonNode config, ObjectNode state, Map<String,Object> payload, Integer score, Long memberId) {
            this(config, state, payload, score, memberId, Collections.emptySet());
        }
    }
    record ChoiceRef(String stepOrKit, String optionId) {}
    record PhotoEvidence(String imageUrl, Long memberId) {}
    record Plan(ObjectNode state, Integer score, boolean scoreAssigned, List<ChoiceRef> choices, PhotoEvidence photoEvidence) {}

    private static final class ScoreChange {
        private Integer score;
        private boolean scoreAssigned;
        private PhotoEvidence photoEvidence;
        private ScoreChange(Integer score) { this.score = score; }
        private Integer getScore() { return score; }
        private void setScore(Integer score) { this.score = score; this.scoreAssigned = true; }
    }

    static boolean handles(String action) {
        try { Action.valueOf(action); return true; }
        catch (IllegalArgumentException unsupported) { return false; }
    }

    Plan evaluate(Action action, Input input) {
        JsonNode config = input.config();
        ObjectNode state = input.state().deepCopy();
        Map<String,Object> payload = input.payload();
        ScoreChange score = new ScoreChange(input.score());
        List<ChoiceRef> choices = new ArrayList<>();
        switch (action) {
            case SUBMIT_BLIND_TASTE -> submitBlindTaste(config, state, payload, score);
            case SUBMIT_ESTIMATE -> submitEstimate(config, state, payload, score);
            case SUBMIT_PRICE_PAIR -> addIfPresent(choices, submitPricePair(config, state, payload, score));
            case SUBMIT_HIDDEN_OBJECT -> addIfPresent(choices, submitHiddenObject(config, state, payload, score));
            case DRAW -> draw(config, state);
            case FLIP_COIN -> flipCoin(config, state);
            case ROLL_DICE -> rollDice(config, state);
            case START_CHALLENGE -> startChallenge(config, state, payload, input.memberId());
            case SUBMIT_REACTION -> submitReaction(config, state, payload);
            case SUBMIT_BALL_SHAKE -> { requireNotSkipped(state, "ballShake"); submitBallShake(config, state, payload); }
            case SUBMIT_QUIET_HOLD -> { requireNotSkipped(state, "quietHold"); submitQuietHold(config, state, payload); }
            case SUBMIT_COMPASS -> { requireNotSkipped(state, "compass"); submitCompass(config, state, payload, score); }
            case SUBMIT_SHOUT -> { requireNotSkipped(state, "shout"); submitShout(config, state, payload); }
            case SUBMIT_COUNTDOWN -> submitCountdown(config, state);
            case SUBMIT_STOPWATCH -> submitStopwatch(config, state, payload);
            case SUBMIT_QA -> choices.addAll(submitQa(config, state, payload, score, input.memberId()));
            case SUBMIT_SORT -> addIfPresent(choices, submitSort(config, state, payload, score));
            case SUBMIT_MATCH -> addIfPresent(choices, submitMatch(config, state, payload, score));
            case SUBMIT_CLASSIFY -> addIfPresent(choices, submitClassify(config, state, payload, score));
            case SUBMIT_COMPARE -> submitCompare(config, state, payload, score);
            case SUBMIT_TYPE_IN -> submitTypeIn(config, state, payload, score);
            case SUBMIT_HANGMAN -> submitHangman(config, state, payload);
            case SUBMIT_BARTER -> submitBarter(config, state, payload, score);
            case SUBMIT_MIXER -> submitMixer(config, state, payload, score);
            case SUBMIT_ACCUSATION -> choices.addAll(submitAccusation(config, state, payload, score));
            case SUBMIT_CASEBOOK -> addXp(score, DeductionKits.submitCasebook(config.get(DeductionKits.CASEBOOK), state.with(DeductionKits.CASEBOOK), payload, input.ownedNodes()));
            case PRESS_TESTIMONY -> DeductionKits.pressTestimony(config.get(DeductionKits.TESTIMONY), state.with(DeductionKits.TESTIMONY), payload);
            case SUBMIT_TESTIMONY -> addXp(score, DeductionKits.submitTestimony(config.get(DeductionKits.TESTIMONY), state.with(DeductionKits.TESTIMONY), payload, input.ownedNodes()));
            case SUBMIT_STREET_SEQ -> addXp(score, DeductionKits.submitStreet(config.get(DeductionKits.STREET), state.with(DeductionKits.STREET), payload));
            case REPORT_SENSOR_FAILURE -> reportSensorFailure(config, state, payload, input.memberId());
            case SKIP_SENSOR_STATION -> skipSensorStation(config, state, payload, input.memberId());
        }
        return new Plan(state, score.getScore(), score.scoreAssigned, List.copyOf(choices), score.photoEvidence);
    }

    /* 五个「设备报数」玩法的反作弊常量。客户端报的毫秒数是设备时钟算的,而设备时钟玩家改得动,
       所以每一条成绩都要拿 START_CHALLENGE 记的**服务器时间**复核一遍。 */
    /** 人的反应极限。比这还快的只能是提前按下去的 */
    private static final long MIN_HUMAN_REACTION_MS = 120L;
    /** 摇一摇每秒最多能撞几下。再快就不是手在摇了 */
    private static final long MAX_SHAKE_HITS_PER_SECOND = 12L;
    /** 网络往返与两端时钟的宽容量。给太小会把正常玩家judged成作弊 */
    static final long CLOCK_SLACK_MS = 1500L;
    /** C1:一次挑战身份的有效期 = 配置时长 + 这段余量。过期的成绩不结算,只能重新开始 */
    private static final long ATTEMPT_TTL_SLACK_MS = 10L * 60L * 1000L;
    /** C1:挑战身份落在 JS 安全整数内,小程序按 Number 读不丢精度 */
    private static final long JS_SAFE_INTEGER_MASK = (1L << 53) - 1L;
    /** C1:带服务端挑战身份(attemptId)的提交动作 → 对应玩法段 */
    static final Map<String, String> ATTEMPT_BOUND_SUBMITS;
    static {
        Map<String, String> submits = new HashMap<>();
        submits.put("SUBMIT_REACTION", "reaction");
        submits.put("SUBMIT_BALL_SHAKE", "ballShake");
        submits.put("SUBMIT_QUIET_HOLD", "quietHold");
        submits.put("SUBMIT_SHOUT", "shout");
        submits.put("SUBMIT_STOPWATCH", "stopwatch");
        submits.put("SUBMIT_COMPASS", "compass");
        ATTEMPT_BOUND_SUBMITS = Collections.unmodifiableMap(submits);
    }
    /**
     * C1 传感器小游戏的可信边界。这六段的成绩全由本机传感器/时钟产出,服务端只能复核
     * 「没超过真实用时」「方位在容差内」—— 证明不了真做到了,改客户端就能伪造。
     * ⇒ 只算娱乐成绩:可以过关、发探索值与徽章,不许触发积分、券、掉落等资金权益(C1 选项 A)。
     */
    static final List<String> SELF_REPORTED_SECTIONS = Collections.unmodifiableList(
            Arrays.asList("reaction", "ballShake", "quietHold", "shout", "stopwatch", "compass"));
    private static final String TEAM_MEMBER_CHALLENGES = "teamMemberChallenges";

    /**
     * P-23(2026-11-02 业主批准):传感器读不出数时的出路。只对这几段开放 —— 它们的完成全靠本机传感器,
     * 设备没有这个传感器就永远过不去。有对错的玩法(问答、排序……)不在这里,跳过等于送答案。
     */
    static final List<String> SKIPPABLE_SENSOR_SECTIONS = Collections.unmodifiableList(
            // 第十一轮 i1:弹球(加速度)、安静挑战 / 喊一嗓子(麦克风)、计步(微信运动)同罗盘一条规则 ——
            // 设备读不出数或玩家拒了权限,站点不能把人困住(业主规则:站点永远不许把玩家困住)。
            Arrays.asList("compass", "ballShake", "quietHold", "shout", "steps"));
    /** F02:qa TYPE 错答表与正确答案同一归一(LEGACY_V1:去空白、全角转半角、忽略大小写 + 共享归一器)。 */
    static final com.chengyinhub.business.service.support.WrongReplies.Matcher QA_TYPE_WRONG_MATCHER =
            (authored, submitted) -> com.chengyinhub.business.service.support.AnswerPolicy.legacy().matches(authored, submitted);

    /** F02:限时打字与逐字猜词用共享归一器,大小写开关与判对同一口径。 */
    static com.chengyinhub.business.service.support.WrongReplies.Matcher normalizerMatcher(JsonNode section) {
        boolean sensitive = section != null && section.path("caseSensitive").asBoolean(false);
        return sensitive ? com.chengyinhub.business.service.support.AnswerNormalizer::equivalentKeepCase
                : com.chengyinhub.business.service.support.AnswerNormalizer::equivalent;
    }

    /**
     * routes16 K1/N8(2026-12-19):拍照站作者勾了 allowSkip(fail 文案写着「或跳过」)时,
     * 不拍照也能走 SKIP_SENSOR_STATION 跳过。只认作者授权(AUTHOR),不进队长放行 / 自玩两次失败那套,
     * 也只在拍照本身就是这一站唯一主玩法时可跳(作证据步时跳过会把主玩法一起结算掉)。
     */
    static final String AUTHOR_SKIP_PHOTO = "photoCheck";

    /** 本人连续读取失败几次后才许跳过 */
    static final int SKIP_AFTER_FAILED_READS = 2;
    /** 失败次数只为跨过门槛,封顶免得刷成大数 */
    private static final int MAX_COUNTED_FAILED_READS = 9;

    /** 选中选项的“选中后的反馈”图片(每个选项最多 3 张,多选按选择顺序),写进本局状态供重入回读。 */
    private static void putFeedbackImages(ObjectNode node, List<JsonNode> picked) {
        ArrayNode images = node.putArray("lastFeedbackImages");
        for (JsonNode option : picked) {
            int count = 0;
            for (JsonNode image : option.path("fbImgs")) {
                if (count++ >= 3) break;
                if (image.isTextual() && !image.asText().trim().isEmpty()) images.add(image.asText().trim());
            }
        }
    }

    static String challengeGame(String action) {
        switch (action) {
            case "SUBMIT_BALL_SHAKE": return "ballShake";
            case "SUBMIT_REACTION": return "reaction";
            case "SUBMIT_QUIET_HOLD": return "quietHold";
            case "SUBMIT_SHOUT": return "shout";
            case "SUBMIT_COUNTDOWN": return "countdown";
            case "SUBMIT_STOPWATCH": return "stopwatch";
            default: return null;
        }
    }

    /**
     * 判客观题组的提交动作(归零挑战按人隔离题态、按题组判通过)。r17 L11 自检:多槽指认 SUBMIT_ACCUSATION
     * 判的是同一道 qa,必须与 SUBMIT_QA 同列,否则挑战局里多槽指认不按人隔离、也不进题组判定。
     */
    static final List<String> OBJECTIVE_ACTIONS = Collections.unmodifiableList(Arrays.asList(
            "SUBMIT_QA", "SUBMIT_ACCUSATION", "SUBMIT_SORT", "SUBMIT_MATCH", "SUBMIT_CLASSIFY", "SUBMIT_HANGMAN"));

    /** 客观题组(任务/归零挑战的备选题)。逐字猜词在这里是合法一员,它的通过标志是 solved。 */
    private static final List<String> OBJECTIVE_KITS =
            Collections.unmodifiableList(Arrays.asList("qa", "sort", "match", "classify", "hangman"));

    /** 客观题组里某一种是否已通过。逐字猜词写 {@code solved} 而不是 {@code passed},不能混用。 */
    private static boolean objectivePassed(ObjectNode state, String kind) {
        if ("hangman".equals(kind)) return state.path(HangmanGameplay.STATE_KEY).path("solved").asBoolean(false);
        return state.path(kind).path("passed").asBoolean(false);
    }

    static boolean challengeObjectivesPassed(JsonNode config, ObjectNode state,String selected) {
        boolean found = false;
        for (String kind : OBJECTIVE_KITS) if (enabled(config.get(kind)) && (selected.isEmpty() || selected.equals(kind))) {
            found = true; if (!objectivePassed(state, kind)) return false;
        }
        return found;
    }

    static boolean sharedMechanicsReady(JsonNode config, ObjectNode state) {
        boolean objective=false;
        for (String kind : OBJECTIVE_KITS) if (enabled(config.get(kind))) {
            objective=true;
            if (!objectivePassed(state, kind)) return false;
        }
        if (objective) return true;
        if (enabled(config.get("scan"))) return state.path("scan").path("scanned").asBoolean();
        return mechanicsReady(config, state);
    }

    static boolean mechanicsReady(JsonNode config, ObjectNode state) {
        if (enabled(config.get("album")) && enabled(config.get("random"))
                && !state.path("album").path("done").asBoolean()) return false;
        if (enabled(config.get("random"))
                && state.path("draws").size() < config.path("random").path("drawCount").asInt()) return false;
        if (enabled(config.get("branch"))) {
            JsonNode step = findById(config.path("branch").path("steps"),
                    state.path("branch").path("currentStepId").asText());
            if (step == null || !step.path("terminal").asBoolean(false)) return false;
        }
        if (enabled(config.get("multiplayer"))) {
            JsonNode multi = state.path("multiplayer");
            if (!rolesMeetMinimum(config.path("multiplayer"), multi.path("roles"))) return false;
            if (multi.path("roles").size() != multi.path("members").size()) return false;
            int requiredTurns = config.path("multiplayer").path("requiredTurns").asInt(1);
            if (multi.path("completedUnitIds").size() < requiredTurns) return false;
        }
        // ===== Figma v5.1 新玩法 =====
        // 少查一个 = 纯该玩法的模板开局即可通关(打卡前置的 completeGate 恒放行)。
        // musicCorner / silentOrder 按 #857 拍板不判定通关;timeWindow 的闸在 start() 已把守。
        if (enabled(config.get("blindTaste"))
                && !state.path("blindTaste").path("solved").asBoolean(false)) return false;
        if (enabled(config.get("diyName"))
                && state.path("diyName").path("name").asText("").isEmpty()) return false;
        if (enabled(config.get("steps"))
                && !state.path("steps").path("reached").asBoolean(false)
                && !state.path("steps").path("skipped").asBoolean(false)) return false;
        if (enabled(config.get("dailySign"))
                && state.path("dailySign").path("claimedDate").asText("").isEmpty()) return false;
        if (enabled(config.get("slowTask"))
                && !state.path("slowTask").path("claimed").asBoolean(false)) return false;
        // 估数看的是「收摊了」:猜中,或配了次数上限且用完(2026-11-24 起猜错可接着猜)
        if (enabled(config.get("estimate"))
                && !state.path("estimate").path("submitted").asBoolean(false)) return false;
        // 比价同理:看的是"这一局走完了",答错收场也算走完
        if (enabled(config.get("pricePair"))
                && !state.path("pricePair").path("finished").asBoolean(false)) return false;
        // 竞猜:押了就算走完这一站。答案要等商家次日才给,不这样玩家会卡在一个
        // 当天根本无法判定的节点上,整条路线断在这里(施工文档 §1.3)。
        // R11 g1 F1:这一轮已关、玩家没选而跳过,也算走完(0 分、不发这一段 xp)
        if (enabled(config.get("predict"))
                && state.path("predict").path("optionKey").asText("").isEmpty()
                && !state.path("predict").path("skipped").asBoolean(false)) return false;
        // 找东西反过来:它有确定答案,必须全找齐才算过,可以无限点
        if (enabled(config.get("hiddenObject"))) {
            int need = config.path("hiddenObject").path("hotspots").size();
            if (state.path("hiddenObject").path("foundIds").size() < need) return false;
        }
        // 问答:答完就算走完(答错次数用完也算),与猜数字同一条口径
        if (enabled(config.get("qa"))
                && !state.path("qa").path("finished").asBoolean(false)) return false;
        // 扫码:扫了才算。这一条就是「进店」本身,没有别的判据
        if (enabled(config.get("scan"))
                && !state.path("scan").path("scanned").asBoolean(false)) return false;
        // R3 三个新玩法。排序有次数上限,排完(或次数用尽)就算走完,与猜图同口径;
        // 连线与分类有确定答案且可无限重试,必须全对才算过,与找东西同口径 ——
        // 没全对就放行等于「随便连一下就能打卡」,玩法的判定当场作废。
        if (enabled(config.get("sort"))
                && !state.path("sort").path("finished").asBoolean(false)) return false;
        if (enabled(config.get("match"))
                && !state.path("match").path("passed").asBoolean(false)) return false;
        if (enabled(config.get("classify"))
                && !state.path("classify").path("passed").asBoolean(false)) return false;
        // R16 对照题与排序同口径:有次数上限时交完(对或错)就算走完;
        // 没配上限时就得全标对才算过 —— 不这样,「随便标一下」的玩家会被永久卡在打卡闸前。
        if (enabled(config.get("compare"))
                && !state.path("compare").path("finished").asBoolean(false)) return false;
        // 调音台与排序同口径:答对或次数用完(finished)才算走完这一站。
        if (enabled(config.get("mixer"))
                && !state.path("mixer").path("finished").asBoolean(false)) return false;
        /* 预制人生四个新玩法。建档 / 留言是「交了就完」;拍照审核看的是 passed
           (兜底 pass 时也在提交里落成 passed=true,所以这一条就是唯一判据);
           打字与挑战类同口径,看 submitted 而不是 passed(没过也放行,理由同上)。 */
        if (enabled(config.get("profile"))
                && !state.path("profile").path("done").asBoolean(false)) return false;
        if (enabled(config.get("photoCheck"))
                && !state.path("photoCheck").path("passed").asBoolean(false)
                && !state.path("photoCheck").path("skipped").asBoolean(false)) return false;
        if (enabled(config.get("note"))
                && !state.path("note").path("done").asBoolean(false)) return false;
        if (enabled(config.get("typeIn"))
                && !state.path("typeIn").path("submitted").asBoolean(false)) return false;
        /* 决定类两个:抛/掷过就算走完这一站 —— 它们没有对错,结果本身就是任务。 */
        if (enabled(config.get("coinFlip"))
                && !state.path("coinFlip").path("flipped").asBoolean(false)) return false;
        if (enabled(config.get("diceRoll"))
                && !state.path("diceRoll").path("rolled").asBoolean(false)) return false;
        /* 挑战类六个(2026-09-22 现场感契约加了喊一嗓子):看的是「这一局交了」而不是「过了」。没过还卡着不让走,
           玩家只会退出而不是重来 —— 与猜数字同一条口径(施工文档 §1.3)。 */
        for (String game : new String[] { "reaction", "ballShake", "quietHold", "shout", "countdown", "stopwatch" }) {
            if (enabled(config.get(game))
                    && !state.path(game).path("submitted").asBoolean(false)
                    && !state.path(game).path("skipped").asBoolean(false)) return false;
        }
        // 罗盘:对准过一次就算走完 —— 与估数同口径,没有对错、可以一直转(现场感契约 §3.4)
        if (enabled(config.get("compass"))
                && !state.path("compass").path("done").asBoolean(false)) return false;
        /* 逐字猜词:必须真解开才算走完。少查这一条 = 只配 hangman 的模板开局即可通关
           (打卡前置的 completeGate 恒放行),那正是这套机制反复踩过的前科。 */
        if (enabled(config.get("hangman"))
                && !state.path(HangmanGameplay.STATE_KEY).path("solved").asBoolean(false)) return false;
        /* 以物换物与排序同口径:换对了,或有次数上限且用完了,才算走完;不限次时必须换对。 */
        if (enabled(config.get(BarterGameplay.SECTION))
                && !state.path(BarterGameplay.STATE_KEY).path("finished").asBoolean(false)) return false;
        // r17 推理 kit:卷宗 / 街道序列收摊才算走完;证言只有戳穿才算(它从不失败,见 DeductionKits)
        return DeductionKits.mechanicsReady(config, state);
    }

    private static void addXp(ScoreChange score, int xp) {
        if (xp > 0) score.setScore(value(score.getScore()) + xp);
    }

    private static boolean rolesMeetMinimum(JsonNode config, JsonNode assigned) {
        for (JsonNode role : config.path("roles")) {
            int count = 0;
            java.util.Iterator<JsonNode> values = assigned.elements();
            while (values.hasNext()) if (role.path("id").asText().equals(values.next().asText())) count++;
            if (count < role.path("min").asInt()) return false;
        }
        return true;
    }

    private static void addIfPresent(List<ChoiceRef> choices, ChoiceRef choice) {
        if (choice != null) choices.add(choice);
    }

    /**
     * 判定型玩法的成败(阶段 1 / 链路 D):返回 TRUE=判对、FALSE=判错、null=不属于判定型玩法
     * 或成败字段缺失。判据刻意不是「没判错=判对」—— 非判定动作(扫码 / 留言 / 建档)走同一个 act(),
     * 若按「非错即对」会凭空写 sys.passed=1。只有本清单内玩法且成败字段真有值时才写。
     *
     * <p>这也是判错扣血的汇合点(返回 FALSE 时 act() 调 recordMistake),字段缺失一律按「不写、不扣」处理,
     * 宁可不扣血也不误扣、更不给非判定动作凭空记成败。
     */
    ObjectNode serverGameplayDecision(String action, JsonNode config, ObjectNode state) {
        // r17 #12:多槽指认判的就是原 qa 这一题(同一状态节点、同一次数口径),结算按 SUBMIT_QA 走。
        if ("SUBMIT_ACCUSATION".equals(action)) action = "SUBMIT_QA";
        if ("SKIP_SENSOR_STATION".equals(action) && skippedSensorSection(state) != null)
            return objectMapper.createObjectNode().put("outcome", "SKIPPED");
        // 证言从不判这一站 FAIL:证人退场(无解收摊)按 SKIPPED 结算(不给分、不走失败分支)
        if ("SUBMIT_TESTIMONY".equals(action) && state.path(DeductionKits.TESTIMONY).path("withdrawn").asBoolean(false)
                && !state.path(DeductionKits.TESTIMONY).path("passed").asBoolean(false))
            return objectMapper.createObjectNode().put("outcome", "SKIPPED");
        // 拍照与另一个主玩法同开时只是证据步:结果(PASS/FAIL 与其结果规则)只由主玩法结算,拍照不结算。
        if (("SUBMIT_PHOTO_CHECK".equals(action) || "SUBMIT_PHOTO_RECORD".equals(action))
                && com.chengyinhub.business.service.support.GameplayOutcomeRules.isEvidenceStep(config, "photoCheck")) return null;
        Boolean passed = judgedOutcome(action, state);
        if (passed == null) passed = passedFact(action, state);
        String kit = null;
        /* 问答 maxTries 0 = 不限次(编辑器与 AdvancedGameConfigValidator 同口径),有限次数则用完才算终局:
           还有机会的答错不结算,留在本站重答。以前答错一次就写 FAIL,maxTries 0 的 TYPE 题一次错就整局失败。
           拍照(SHOT)交上来即 correct,不受影响;qa 已 finished(答对或次数用完)才往下判。 */
        if ("SUBMIT_QA".equals(action) && Boolean.FALSE.equals(passed) && !state.path("qa").path("finished").asBoolean(false)) return null;
        /* 排序 / 连线 / 分类同一口径:答错但本题还没收摊(finished=false,即不限次或次数未用完)不结算,留在本站重答。
           以前一次排错就写 FAIL,整局 FAILED,玩家只能点「重试」重开(2026-11-24 全线回放 10 站)。 */
        // 猜数字(2026-11-24 业主)同一口径:没猜中且还有次数(finished=false)不结算。
        String retryKit = "SUBMIT_SORT".equals(action) ? "sort" : "SUBMIT_MATCH".equals(action) ? "match"
                : "SUBMIT_CLASSIFY".equals(action) ? "classify"
                : "SUBMIT_BARTER".equals(action) ? BarterGameplay.STATE_KEY
                : "SUBMIT_MIXER".equals(action) ? "mixer"
                : "SUBMIT_CASEBOOK".equals(action) ? DeductionKits.CASEBOOK
                : "SUBMIT_STREET_SEQ".equals(action) ? DeductionKits.STREET
                : "SUBMIT_ESTIMATE".equals(action) ? "estimate" : null;
        if (retryKit != null && Boolean.FALSE.equals(passed) && !state.path(retryKit).path("finished").asBoolean(false)) return null;
        if ("SUBMIT_QA".equals(action)) kit = "qa";
        else if ("SUBMIT_PRICE_PAIR".equals(action)) kit = "pricePair";
        else if ("SUBMIT_BLIND_TASTE".equals(action)) { kit = "blindTaste"; passed = state.path(kit).path("solved").asBoolean(); }
        else if ("FLIP_COIN".equals(action)) { kit = "coinFlip"; passed = state.path(kit).path("flipped").asBoolean() ? Boolean.TRUE : null; }
        else if ("ROLL_DICE".equals(action)) { kit = "diceRoll"; passed = !state.path(kit).path("rolled").asBoolean() ? null : "d20".equals(config.path(kit).path("mode").asText()) ? state.path(kit).path("success").asBoolean() : Boolean.TRUE; }
        else if ("DRAW".equals(action)) { kit = "random"; passed = state.path("draws").size() >= config.path(kit).path("drawCount").asInt() ? Boolean.TRUE : null; }
        if("SUBMIT_CHECK".equals(action)){kit="check";passed=state.path("check").path("success").asBoolean();}
        if ("SUBMIT_ALBUM".equals(action)) passed=state.path("album").path("done").asBoolean()?Boolean.TRUE:null;
        // routes16 N1:RETRY / DEGRADED(还有机会)不结算;机会用完的 FALLBACK_PASS(降级或没达标,作者配 fallback=pass)按通过结算
        if ("SUBMIT_PHOTO_CHECK".equals(action))passed="PASS".equals(state.path("photoCheck").path("verdict").asText())||fallbackPassed(state)?Boolean.TRUE:"REJECT".equals(state.path("photoCheck").path("verdict").asText())?Boolean.FALSE:null;
        if ("SUBMIT_PHOTO_RECORD".equals(action)) passed="RECORDED".equals(state.path("photoCheck").path("verdict").asText())?Boolean.TRUE:null;
        if ("SUBMIT_PROFILE".equals(action)) passed=state.path("profile").path("done").asBoolean()?Boolean.TRUE:null;
        if ("SUBMIT_NOTE".equals(action)) passed=state.path("note").path("done").asBoolean()?Boolean.TRUE:null;
        if ("CLAIM_DAILY_SIGN".equals(action)) passed=state.path("dailySign").path("claimedDate").asText().isEmpty()?null:Boolean.TRUE;
        if ("SUBMIT_HIDDEN_OBJECT".equals(action)) {
            JsonNode hidden=state.path("hiddenObject");
            passed=hidden.path("foundIds").size()>=config.path("hiddenObject").path("hotspots").size()?Boolean.TRUE:hidden.path("exhausted").asBoolean()?Boolean.FALSE:null;
        }
        if (passed == null) return null;
        ObjectNode decision = objectMapper.createObjectNode().put("outcome", passed ? "PASS" : "FAIL");
        if (kit != null) {
            ObjectNode selection = decision.putObject("selection").put("kit", kit);
            if ("check".equals(kit))selection.put("nat",state.path("check").path("nat").asText());
            else if ("qa".equals(kit) && !config.path(kit).path("multi").asBoolean() && "PICK".equals(config.path(kit).path("mode").asText())) selection.put("optionId", state.path(kit).path("lastOptionId").asText());
            else if ("qa".equals(kit) && !passed && state.path(kit).path(com.chengyinhub.business.service.support.WrongReplies.STATE_INDEX).isIntegralNumber())
                selection.put("wrongReplyIndex", state.path(kit).path(com.chengyinhub.business.service.support.WrongReplies.STATE_INDEX).asInt());
            else if ("pricePair".equals(kit)) selection.put("optionId", state.path(kit).path("lastPickId").asText());
            else if ("blindTaste".equals(kit)) selection.put("optionId", state.path(kit).path("lastKey").asText());
            else if ("coinFlip".equals(kit)) selection.put("side", "HEADS".equals(state.path(kit).path("side").asText()) ? "heads" : "tails");
            else if ("diceRoll".equals(kit)) selection.put("face", state.path(kit).path("sum").asInt());
            else if ("random".equals(kit)) selection.put("optionId", state.path("draws").path(state.path("draws").size() - 1).path("id").asText());
        }
        return decision;
    }

    static Boolean judgedOutcome(String action, ObjectNode state) {
        switch (action) {
            // r17-L18 round-2:命中作者标的「接着走」中间答案不是判错 —— 不扣血、不记 mistake、不写 sys.passed=0、
            // 不触发挑战重试;本站仍未结算(null = 这次动作不产生成败)。
            case "SUBMIT_QA": return keepGoingHit(state) ? null : lastCorrect(state, "qa");
            case "SUBMIT_ACCUSATION": return lastCorrect(state, "qa");   // r17 #12 多槽指认(L11)
            case "SUBMIT_SORT": return lastCorrect(state, "sort");
            case "SUBMIT_MATCH": return lastCorrect(state, "match");
            case "SUBMIT_CLASSIFY": return lastCorrect(state, "classify");
            case "SUBMIT_BARTER": return lastCorrect(state, BarterGameplay.STATE_KEY);
            case "SUBMIT_COMPARE": return lastCorrect(state, "compare");
            case "SUBMIT_MIXER": return lastCorrect(state, "mixer");
            /* round-2:卷宗一次只交一句时,「这一句对」不等于整份卷宗过 —— 只有全部定稿才 TRUE,交对一句但没合上 → null。 */
            case "SUBMIT_CASEBOOK": return DeductionKits.casebookOutcome(state.path(DeductionKits.CASEBOOK));
            case "SUBMIT_STREET_SEQ": return lastCorrect(state, DeductionKits.STREET);
            case "SUBMIT_PRICE_PAIR": return lastCorrect(state, "pricePair");
            case "SUBMIT_HIDDEN_OBJECT":
                JsonNode hit = state.path("hiddenObject").path("lastHit");
                return hit.isBoolean() ? Boolean.valueOf(hit.asBoolean()) : null;
            default: return null;
        }
    }

    /**
     * 扣血清单之外、服务端同样有权威成败的玩法:只写 sys.passed 事实,**不扣血**(扣血口径见
     * judgedOutcome,9-21 拍板不动)。一律读「本局已定」的字段 —— 没到终局(还有次数 / 还在走)
     * 返回 null 不写,免得把「还没完」记成失败。
     */
    static Boolean passedFact(String action, ObjectNode state) {
        switch (action) {
            case "SUBMIT_REACTION": return flag(state, "reaction", "passed");
            /* 证言从不判 FAIL、不扣路线血量(不在 judgedOutcome 里):戳穿才写 PASS,答错只扣本段可信度。 */
            /* round-2 防卡死:证人退场(无解收摊)记「走完但没过」,同 SKIP_SENSOR_STATION 口径,不扣血;结果规则走 SKIPPED。 */
            case "SUBMIT_TESTIMONY": {
                JsonNode t = state.path(DeductionKits.TESTIMONY);
                if (t.path("passed").asBoolean(false)) return Boolean.TRUE;
                return t.path("withdrawn").asBoolean(false) ? Boolean.FALSE : null;
            }
            case "SUBMIT_BALL_SHAKE": return flag(state, "ballShake", "passed");
            case "SUBMIT_QUIET_HOLD": return flag(state, "quietHold", "passed");
            case "SUBMIT_SHOUT": return flag(state, "shout", "passed");
            case "SUBMIT_COUNTDOWN": return flag(state, "countdown", "passed");
            case "SUBMIT_STOPWATCH": return flag(state, "stopwatch", "passed");     // 次数没用完不写
            case "SUBMIT_TYPE_IN": return flag(state, "typeIn", "passed");          // 同上
            // 逐字猜词:只有「已解开」写 PASS;猜错不写 FAIL 事实 —— 答题机会归共用题级配置,
            // 不能把一次猜错当成这一题失败结算。
            case "SUBMIT_HANGMAN":
                return state.path(HangmanGameplay.STATE_KEY).path("solved").asBoolean(false) ? Boolean.TRUE : null;
            case "SUBMIT_COMPASS": return state.path("compass").path("done").asBoolean(false) ? Boolean.TRUE : null;
            case "SUBMIT_STEPS": return state.path("steps").path("reached").asBoolean(false) ? Boolean.TRUE : null;
            // P-23:跳过记成「没过」—— 这一站走完了,但不是对准的;不扣血(不在 judgedOutcome 里)
            case "SKIP_SENSOR_STATION": return skippedSensorSection(state) != null ? Boolean.FALSE : null;
            // 猜数字:猜中才算过;接近(CLOSE)有安慰分,但不是「猜中」。
            // 2026-11-24:还能接着猜(没收摊)不写事实,免得把「这次没猜中」记成这一站没过。
            case "SUBMIT_ESTIMATE": {
                JsonNode est = state.path("estimate");
                String tier = est.path("tier").asText("");
                if (tier.isEmpty() || !est.path("submitted").asBoolean(false)) return null;
                return Boolean.valueOf("HIT".equals(tier));
            }
            // 拍照审核:只认视觉模型当场真判的结论。通道降级不可信(9-21 口径);次数用完被「放过」算没过。
            case "SUBMIT_PHOTO_CHECK": {
                String verdict = state.path("photoCheck").path("verdict").asText("");
                if ("PASS".equals(verdict)) return Boolean.TRUE;
                if (degradedFallbackPass(state)) return Boolean.TRUE;
                if ("FALLBACK_PASS".equals(verdict)) return Boolean.FALSE;
                return null;
            }
            default: return null;
        }
    }

    /** 审核通道不可用且作者配了 fallback=pass 的兜底放行:这一站算过(不是 AI 通过,photoVerified 仍为 false)。 */
    private static boolean degradedFallbackPass(JsonNode state) {
        JsonNode photo = state.path("photoCheck");
        return "FALLBACK_PASS".equals(photo.path("verdict").asText("")) && photo.path("degraded").asBoolean(false);
    }

    /** 兜底放行已落成 passed=true(降级或次数用完没达标,作者配 fallback=pass):按结果分支的站结算成通过,走作者写的「通过之后」。 */
    private static boolean fallbackPassed(JsonNode state) {
        JsonNode photo = state.path("photoCheck");
        return "FALLBACK_PASS".equals(photo.path("verdict").asText("")) && photo.path("passed").asBoolean(false);
    }

    private static Boolean flag(ObjectNode state, String kit, String field) {
        JsonNode value = state.path(kit).path(field);
        return value.isBoolean() ? Boolean.valueOf(value.asBoolean()) : null;
    }

    /** 随机类玩法本次动作的结果序号(1 起);不是随机动作或算不出来返回 0。 */
    static int randomOutcome(String action, JsonNode config, ObjectNode state) {
        switch (action) {
            case "FLIP_COIN": {
                String side = state.path("coinFlip").path("side").asText("");
                return "HEADS".equals(side) ? 1 : "TAILS".equals(side) ? 2 : 0;
            }
            case "ROLL_DICE": return state.path("diceRoll").path("sum").asInt(0);
            case "DRAW": {
                JsonNode draws = state.path("draws");
                if (!draws.isArray() || draws.size() == 0) return 0;
                String id = draws.get(draws.size() - 1).path("id").asText("");
                int index = 0;
                for (JsonNode item : config.path("random").path("items")) {
                    index++;
                    if (id.equals(item.path("id").asText())) return index;
                }
                return 0;
            }
            default: return 0;
        }
    }

    /** 问答打字题这一次提交命中了 keepGoing 行(WrongReplies.record 每次提交都会重写或清掉这个标记)。 */
    static boolean keepGoingHit(ObjectNode state) {
        JsonNode qa = state == null ? null : state.path("qa");
        return qa != null && !qa.path("passed").asBoolean(false) && !qa.path("finished").asBoolean(false)
                && qa.path(com.chengyinhub.business.service.support.WrongReplies.STATE_KEEP_GOING).asBoolean(false);
    }

    private static Boolean lastCorrect(ObjectNode state, String kit) {
        JsonNode flag = state.path(kit).path("lastCorrect");
        return flag.isBoolean() ? Boolean.valueOf(flag.asBoolean()) : null;
    }

    /**
     * 盲品作答。2026-08-26 用户拍板:**可重答,答对才给分**。
     * 比对发生在服务端(answerKey 只在 config_snapshot 里,从不下发),所以重答不是漏洞。
     * 已答对后再提交直接拒绝 —— 否则同一题的 xp 能反复领。
     */
    private static void submitBlindTaste(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        JsonNode cfg = config.get("blindTaste");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启盲品挑战");
        ObjectNode node = state.with("blindTaste");
        if (node.path("solved").asBoolean(false)) {
            throw new IllegalStateException("这一题已经答对了");
        }
        String key = text(payload, "key");
        if (findOptionByKey(cfg.path("options"), key) == null) {
            throw new IllegalArgumentException("没有这个选项");
        }
        node.put("attempts", node.path("attempts").asInt(0) + 1);
        node.put("lastKey", key);
        boolean correct = key.equals(cfg.path("answerKey").asText(""));
        node.put("solved", correct);
        if (correct) {
            score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
        }
    }

    static JsonNode findOptionByKey(JsonNode options, String key) {
        if (key == null || key.isEmpty() || options == null || !options.isArray()) return null;
        for (JsonNode option : options) {
            if (key.equals(option.path("key").asText(""))) return option;
        }
        return null;
    }

    static String text(Map<String, Object> payload, String field) {
        Object raw = payload.get(field);
        return raw == null ? "" : String.valueOf(raw).trim();
    }

    /**
     * 估数作答。按偏差分三档:命中(≤容差)· 接近(≤3 倍容差)· 偏离。
     *
     * <p>2026-11-24 业主拍板:猜错可以接着猜,与排序 / 连线 / 分类同口径。猜中(HIT)才算过;
     * 配了 {@code maxTries}(>0)时用完还没猜中就收摊算没过;0 或不配 = 不限次。
     * {@code submitted} 的含义是「这一题收摊了」(猜中或次数用完),打卡闸、揭晓真值都看它。
     *
     * <p>xp:猜中当场发满分一次;收摊时没猜中、最好一档是「接近」才发半分安慰。两者互斥,不会发两次。
     */
    private static void submitEstimate(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        JsonNode cfg = config.get("estimate");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启估数题");
        ObjectNode node = state.with("estimate");
        if (node.path("submitted").asBoolean(false)) {
            throw new IllegalStateException("这一题已经答过了");
        }

        Object raw = payload.get("value");
        if (raw == null) throw new IllegalArgumentException("请先给出一个估数");
        double guess;
        try {
            guess = Double.parseDouble(String.valueOf(raw).trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("估数必须是数字");
        }
        if(!Double.isFinite(guess))throw new IllegalArgumentException("估数必须是有限数字");
        double min = cfg.path("min").asDouble();
        double max = cfg.path("max").asDouble();
        if (guess < min || guess > max) {
            // 越界直接拒绝而不是夹取:夹取会把"手滑填了个天文数字"记成一次正经作答
            throw new IllegalArgumentException("估数必须落在 " + trimNumber(min) + " 到 " + trimNumber(max) + " 之间");
        }

        double answer = cfg.path("answer").asDouble();
        double tolerance = cfg.path("tolerance").asDouble();
        double deviation = Math.abs(guess - answer);
        int fullXp = cfg.path("xp").asInt(0);

        String tier = deviation <= tolerance ? "HIT" : deviation <= tolerance * 3 ? "CLOSE" : "MISS";
        int attempts = node.path("attempts").asInt(0) + 1;
        String best = betterEstimateTier(node.path("bestTier").asText(""), tier);
        int maxTries = Math.max(0, cfg.path("maxTries").asInt(0));
        boolean finished = "HIT".equals(tier) || (maxTries > 0 && attempts >= maxTries);

        node.put("attempts", attempts);
        node.put("guess", guess);
        node.put("tier", tier);
        node.put("bestTier", best);
        node.put("submitted", finished);
        node.put("finished", finished);
        // routes16(爷爷的画 st7):还能接着猜的错估回作者写的 fail.reply;猜中或收摊清掉(收摊由结算回执说话)
        putFailReply(config, node, finished, !finished, revealsAnswer("estimate", cfg, failReply(config)));
        int awarded = 0;
        if (finished && !node.path("xpAwarded").asBoolean(false)) {
            awarded = "HIT".equals(tier) ? fullXp : "CLOSE".equals(best) ? fullXp / 2 : 0;
            node.put("xpAwarded", true);
        }
        node.put("awardedXp", awarded);
        if (awarded > 0) {
            score.setScore(value(score.getScore()) + awarded);
        }
    }

    private static String betterEstimateTier(String a, String b) {
        int ra = "HIT".equals(a) ? 3 : "CLOSE".equals(a) ? 2 : "MISS".equals(a) ? 1 : 0;
        int rb = "HIT".equals(b) ? 3 : "CLOSE".equals(b) ? 2 : "MISS".equals(b) ? 1 : 0;
        return rb > ra ? b : a;
    }

    /**
     * 猜图:几张图里挑出正确的那一张。
     *
     * <p>★ 2026-09-10 改模型。这一段原来是**比价**(每件带价格、两两比谁贵、连对算 streak),
     * 而产品口径里「猜图」从来就是「几张图挑正确的那张」—— 两者不是同一个玩法。
     *
     * <p>哪一张是对的**只在服务端**:投影下发的 items 不带 correct,客户端手里只有图和名字。
     */
    private static ChoiceRef submitPricePair(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        JsonNode cfg = config.get("pricePair");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启猜图");
        ObjectNode node = state.with("pricePair");
        if (node.path("finished").asBoolean(false)) {
            throw new IllegalStateException("这一局猜图已经结束了");
        }

        String pickId = text(payload, "pickId");
        boolean known = false;
        String answerId = "";
        for (JsonNode item : cfg.path("items")) {
            String id = item.path("id").asText();
            if (id.equals(pickId)) known = true;
            if (item.path("correct").asBoolean(false)) answerId = id;
        }
        if (!known) throw new IllegalArgumentException("请从这几张图里选一张");

        int attempts = node.path("attempts").asInt(0) + 1;
        node.put("attempts", attempts);
        node.put("lastPickId", pickId);

        boolean correct = pickId.equals(answerId);
        node.put("lastCorrect", correct);
        if (correct) {
            node.put("finished", true);
            node.put("passed", true);
            node.put("answerId", answerId);
            score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
            return new ChoiceRef("pricePair", null);
        }
        int allowed = qaAllowedTries(config, cfg);
        if (allowed > 0 && attempts >= allowed) {
            node.put("finished", true);
            node.put("passed", false);
            // 次数用完了才揭晓答案:还有次数时给出来,这一关就没了
            node.put("answerId", answerId);
        }
        return null;
    }

    /**
     * 找东西作答:玩家在图上点一下,服务端判这一点落没落进某个热区。
     *
     * <p>坐标是归一化的 0–1,与玩家把图缩放到多大无关 —— 客户端把屏幕坐标反变换回
     * 原图比例再报上来。热区坐标只进不出(投影里没有它们),所以这里的比对是这个
     * 玩法**唯一**的判定点,没有第二道防线。
     *
     * <p>点空不报错,只累计 missCount:点空是玩法的一部分,把它当异常会让客户端
     * 每点空一次弹一个错误提示。
     */
    private static ChoiceRef submitHiddenObject(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        JsonNode cfg = config.get("hiddenObject");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启找东西");
        ObjectNode node = state.with("hiddenObject");
        ArrayNode found = node.withArray("foundIds");
        JsonNode spots = cfg.path("hotspots");
        if (found.size() >= spots.size()) {
            throw new IllegalStateException("已经全部找到了");
        }
        if (node.path("exhausted").asBoolean(false)) {
            throw new IllegalStateException("这一关的次数已经用完了");
        }

        Object rawX = payload.get("x");
        Object rawY = payload.get("y");
        if (rawX == null || rawY == null) throw new IllegalArgumentException("请给出点击位置");
        double x;
        double y;
        try {
            x = Double.parseDouble(String.valueOf(rawX).trim());
            y = Double.parseDouble(String.valueOf(rawY).trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("点击位置必须是数字");
        }
        if (!Double.isFinite(x) || !Double.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) {
            throw new IllegalArgumentException("点击位置必须是 0 到 1 之间的比例值");
        }

        String hitId = null;
        String hitLabel = null;
        for (JsonNode spot : spots) {
            String id = spot.path("id").asText("");
            if (containsText(found, id)) continue;          // 已经找到的不重复命中
            double dx = x - spot.path("x").asDouble();
            double dy = y - spot.path("y").asDouble();
            double r = spot.path("r").asDouble();
            if (dx * dx + dy * dy <= r * r) {
                hitId = id;
                hitLabel = spot.path("label").asText("");
                break;
            }
        }

        if (hitId == null) {
            int miss = node.path("missCount").asInt(0) + 1;
            node.put("missCount", miss);
            node.put("lastHit", false);
            node.putNull("lastLabel");
            /* 限次用完这一关就结束。★ 闸必须在服务端:客户端那圈点数只是画给人看的,
               不拦的话点完最后一次照样能接着点,「限定次数」就是句空话。 */
            int allowedMiss = cfg.path("maxTries").asInt(0);
            if (allowedMiss > 0 && miss >= allowedMiss) node.put("exhausted", true);
            return null;
        }
        found.add(hitId);
        node.put("lastHit", true);
        node.put("lastLabel", hitLabel);
        if (found.size() >= spots.size()) {
            // 分是找齐才给的:找到一半就发分,玩家没有找完的理由
            score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
            return new ChoiceRef("hiddenObject", null);
        }
        return null;
    }

    /** 数轴边界报错时把 480.0 写成 480,报错文案里不该出现小数点尾巴。 */
    private static String trimNumber(double number) {
        if (number == Math.rint(number) && !Double.isInfinite(number)) {
            return String.valueOf((long) number);
        }
        return String.valueOf(number);
    }

    /**
     * v5.1 新玩法的运行期视图:公开配置 + 本局状态。
     * ★ 和 AdvancedGamePublicProjection 同规矩的白名单:blindTaste.answerKey 与 dailySign.poems
     *   在这里同样不出现 —— 它们只留在 config_snapshot 里供服务端比对。
     */
    /**
     * 问答三种模式。答案**只在服务端**:打字题的 answerText、选项题的 correct
     * 都不下发,客户端报的只是「我填了什么 / 我点了第几个」。
     */
    private static List<ChoiceRef> submitQa(JsonNode config,ObjectNode state,Map<String,Object> payload,ScoreChange score) {
        return submitQa(config,state,payload,score,null);
    }

    private static List<ChoiceRef> submitQa(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score,Long memberId) {
        List<ChoiceRef> choices = new ArrayList<>();
        JsonNode cfg = config.get("qa");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启问答");
        ObjectNode node = state.with("qa");
        if (node.path("finished").asBoolean(false)) throw new IllegalStateException("这一题已经答完了");
        // r17 #12 自检:配了追加陈述槽的站,老客户端(线上小程序、chein-app main)仍只交「谁」(SUBMIT_QA optionId)。
        // 向后兼容:照旧只按「谁」判(与加槽前同口径),不拒收;新客户端走 SUBMIT_ACCUSATION 一次交齐。
        // 清掉上一次多槽提交留下的槽回显与「≤N 处错」,免得旧口径的回执里挂着新口径的提示。
        if (com.chengyinhub.business.service.support.AccusationTemplateSupport.hasSlots(config)) {
            node.remove("lastSlots");
            node.remove(com.chengyinhub.business.service.support.CloseHintSupport.STATE_FIELD);
        }

        String mode = cfg.path("mode").asText("");
        int attempts = node.path("attempts").asInt(0) + 1;
        node.put("attempts", attempts);

        boolean correct;
        if ("TYPE".equals(mode)) {
            String input = text(payload, "input");
            if (input.isEmpty()) throw new IllegalArgumentException("请先写下你的答案");
            if (input.length() > 200) throw new IllegalArgumentException("答案不能超过 200 字");
            // BE-08:同一政策来源(模板 advancedConfigJson 根层),但不改存量判定规则 ——
            // 没配政策仍是原来的「首尾空格 + 大小写 + 、分隔」;配了才走 LEGACY_V1 + 显式别名。
            // answerText 里用、分隔的多写法是既有作者口径,保留;别名不覆盖 canonical,
            // 也不做模糊/拼音/语义判定。
            com.chengyinhub.business.service.support.AnswerPolicy policy =
                    com.chengyinhub.business.service.support.AnswerPolicy
                            .of(config.path(com.chengyinhub.business.service.support.AnswerPolicy.FIELD));
            correct = policy.isEmpty()
                    ? com.chengyinhub.business.service.support.AnswerPolicy
                            .matchesAdvancedType(cfg.path("answerText").asText(""), input)
                    : policy.matchesAny(com.chengyinhub.business.service.support.AnswerPolicy
                            .answerTextCandidates(cfg.path("answerText").asText("")), input);
            // F03 字符池:判错的提交里用了池外的字(或超次数)直接拒收,不计这次作答。
            if (!correct) com.chengyinhub.business.service.support.LetterPoolSupport.requireQaChars(cfg, node, input);
            node.put("lastInput", input);
            // F02:判错先查作者的错答表(同一归一口径),命中给那一条话,没命中给通用错答。
            if (correct) com.chengyinhub.business.service.support.WrongReplies.clear(node);
            else {
                int row = com.chengyinhub.business.service.support.WrongReplies.match(cfg,
                        java.util.Collections.singletonList(input), QA_TYPE_WRONG_MATCHER);
                com.chengyinhub.business.service.support.WrongReplies.record(config, "qa", node, row);
                // r17-L18(G2 #8):作者标了「接着走」的中间答案 —— 不算这次作答(次数退回、不用掉 maxTries、
                // 不起冷却),判定结果仍是没答对,本站不结算。
                if (com.chengyinhub.business.service.support.WrongReplies.keepGoing(cfg, row)) {
                    attempts -= 1;
                    node.put("attempts", attempts);
                }
                int tries = qaAllowedTries(config, cfg);
                if (!(tries > 0 && attempts >= tries)) retryReply(config, "qa", node);
            }
        } else if ("PICK".equals(mode)) {
            boolean judge = cfg.path("judge").asBoolean(true);
            if (!judge) {
                // 不判断对错:单选,任一有效选项即完成;正确答案 / 多选 / 次数等判断设置不参与
                if (payload != null && payload.containsKey("optionIds")) throw new IllegalArgumentException("这道题只能选一项");
                String optionId = text(payload, "optionId");
                JsonNode picked = null;
                for (JsonNode option : cfg.path("options")) {
                    if (optionId.equals(option.path("id").asText())) picked = option;
                }
                if (picked == null) throw new IllegalArgumentException("请从这几个选项里选一个");
                node.put("lastOptionId", optionId);
                node.put("lastFeedback", picked.path("fb").asText(""));
                putFeedbackImages(node, java.util.Collections.singletonList(picked));
                choices.add(new ChoiceRef("qa", optionId));
                node.put("lastCorrect", true);
                node.put("finished", true);
                node.put("passed", true);
                score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
                return choices;
            }
            if (cfg.path("multi").asBoolean(false)) {
                // 多选:集合完全相等才过 —— 少选、多选、选错任何一个都不过
                correct = submitQaMulti(cfg, node, payload);
                // R14:多选里每个被选中的选项都是一个「选择」,各自的 effects 都写。
                for (JsonNode pickedId : node.path("lastOptionIds")) {
                    choices.add(new ChoiceRef("qa", pickedId.asText("")));
                }
            } else {
                String optionId = text(payload, "optionId");
                JsonNode picked = null;
                for (JsonNode option : cfg.path("options")) {
                    if (optionId.equals(option.path("id").asText())) picked = option;
                }
                if (picked == null) throw new IllegalArgumentException("请从这几个选项里选一个");
                correct = picked.path("correct").asBoolean(false);
                node.put("lastOptionId", optionId);
                // 证据表:答错时记下所选这一行挂的规则序号,客户端把那枚规则标红;答对 / 没挂规则就摘掉
                com.chengyinhub.business.service.support.QaEvidenceTableSupport.recordPick(cfg, node, picked, correct);
                // 这一条的反馈是商家写给「选了它的人」看的,判完才给
                node.put("lastFeedback", picked.path("fb").asText(""));
                putFeedbackImages(node, java.util.Collections.singletonList(picked));
                // R14:选了这个选项就写它的 effects(对错都算作者写下的结果)。
                choices.add(new ChoiceRef("qa", optionId));
            }
        } else {
            /* 拍照:判不了照片内容,交上来就算做到了。
               地址要留痕 —— 商家事后想看「玩家到底交了什么」时,这是唯一的证据。 */
            String imageUrl = text(payload, "imageUrl");
            if (imageUrl.isEmpty()) throw new IllegalArgumentException("请先拍一张");
            score.photoEvidence = new PhotoEvidence(imageUrl, memberId);
            node.put("lastImageUrl", imageUrl);
            node.put("photoUploaderMemberId", memberId);
            correct = true;
        }

        node.put("lastCorrect", correct);
        if (correct) {
            node.put("finished", true);
            node.put("passed", true);
            revealQaAnswer(cfg, node);
            score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
            return choices;
        }
        int allowed = qaAllowedTries(config, cfg);
        if (allowed > 0 && attempts >= allowed) {
            node.put("finished", true);
            node.put("passed", false);
            // 次数用完才揭晓,而且要商家开了「答错亮答案」才给 —— 一次性的题亮了就没下次
            if (cfg.path("reveal").asBoolean(false)) revealQaAnswer(cfg, node);
        }
        return choices;
    }

    /**
     * r17 #9:问答的有效机会数,见 {@link com.chengyinhub.business.service.support.AccusationTemplateSupport#allowedTries}
     * (R3A:指认 1–2 次只对带计分版本号的快照生效)。
     */
    static int qaAllowedTries(JsonNode config, JsonNode qa) {
        return com.chengyinhub.business.service.support.AccusationTemplateSupport.allowedTries(config, qa);
    }

    /**
     * 多选作答:payload.optionIds 是一个 id 数组,提交的集合必须与正确答案集合**完全相等**。
     * 与单选一样,correct 标记只在服务端(config_snapshot),客户端手里只有选项文案。
     */
    private static boolean submitQaMulti(JsonNode cfg, ObjectNode node, Map<String, Object> payload) {
        Object raw = payload.get("optionIds");
        if (!(raw instanceof List)) throw new IllegalArgumentException("请从这几个选项里选");
        List<?> picked = (List<?>) raw;
        if (picked.isEmpty()) throw new IllegalArgumentException("请从这几个选项里选");
        Set<String> known = new HashSet<>();
        for (JsonNode option : cfg.path("options")) known.add(option.path("id").asText(""));
        Set<String> chosen = new LinkedHashSet<>();
        for (Object one : picked) {
            String id = one == null ? "" : String.valueOf(one).trim();
            if (!known.contains(id)) throw new IllegalArgumentException("选了不存在的选项");
            if (!chosen.add(id)) throw new IllegalArgumentException("同一个选项不能重复选");
        }

        Set<String> answers = new HashSet<>(correctOptionIds(cfg));
        ArrayNode lastIds = node.putArray("lastOptionIds");
        StringBuilder feedback = new StringBuilder();
        List<JsonNode> pickedOptions = new ArrayList<>();
        for (JsonNode option : cfg.path("options")) {
            String id = option.path("id").asText("");
            if (!chosen.contains(id)) continue;
            lastIds.add(id);
            pickedOptions.add(option);
            // 反馈与单选同源:把选中的每个选项的 fb 拼起来,判完才给
            String fb = option.path("fb").asText("");
            if (fb.isEmpty()) continue;
            if (feedback.length() > 0) feedback.append(' ');
            feedback.append(fb);
        }
        node.put("lastFeedback", feedback.toString());
        putFeedbackImages(node, pickedOptions);
        return chosen.equals(answers);
    }

    /** 揭晓答案:单选给 answerId,多选给 answerIds —— 没开启的玩法一个字段都不加。 */
    private static void revealQaAnswer(JsonNode cfg, ObjectNode node) {
        if (!"PICK".equals(cfg.path("mode").asText(""))) return;
        if (cfg.path("multi").asBoolean(false)) {
            ArrayNode ids = node.putArray("answerIds");
            for (String id : correctOptionIds(cfg)) ids.add(id);
        } else {
            node.put("answerId", answerOptionId(cfg));
        }
    }

    private static List<String> correctOptionIds(JsonNode cfg) {
        List<String> ids = new ArrayList<>();
        for (JsonNode option : cfg.path("options")) {
            if (option.path("correct").asBoolean(false)) ids.add(option.path("id").asText(""));
        }
        return ids;
    }

    private static String answerOptionId(JsonNode cfg) {
        for (JsonNode option : cfg.path("options")) {
            if (option.path("correct").asBoolean(false)) return option.path("id").asText("");
        }
        return "";
    }

    /* ==================== R3 三个新玩法:排序 / 连线 / 分类 ====================
       三者的答案都只在 config_snapshot 里:sort.answerOrder / match.pairs / classify.answer。
       投影与运行期视图只下发题面,客户端手里没有答案 —— 判定就是服务的这一层做的。 */

    /**
     * 排序作答:提交玩家排好的 id 序列,与服务端冻结的 answerOrder 逐位比对。
     *
     * <p>回执只给整体对错(lastCorrect),不给逐位置对错 —— 逐位提示配合可重排
     * 等于把答案一格格试出来。这是有意的口径,前端的「哪几个位置错了」提示需要
     * 后端另开字段时再评估(见不确定清单)。
     *
     * <p>maxAttempts > 0 时,次数用尽即收摊(finished 但 passed=false),与猜图同口径:
     * 卡在一个排不出来的题上,玩家会退出而不是重排,整条路线断了。
     */
    /**
     * r17 #12 多槽指认(Obra Dinn / Golden Idol「谁 + 怎么 + 为什么」):
     * 「谁」仍是原 qa PICK 的 optionId(正确答案唯一真源 qa.options[].correct),
     * 追加槽的答案只在冻结配置 accusation.slots[].options[].correct。全对才算对;
     * 次数、揭晓、加分与普通单选同一口径({@link #qaAllowedTries} / reveal / xp),结论仍由 AccusationOutcomePolicy 出。
     * 回执只给整体对错 + 可选的 closeHint(≤N 处错),不给哪一槽错。
     *
     * <p>r17 R3A:closeHint 只在「有限次、还能再指、且不是重试局」时给 —— 不限次的老快照或反复重试时,
     * 它会变成逐槽试答案的对照表。
     */
    private static List<ChoiceRef> submitAccusation(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        if (!com.chengyinhub.business.service.support.AccusationTemplateSupport.hasSlots(config))
            throw new IllegalArgumentException("这一站的指认只需要选人");
        JsonNode cfg = config.get("qa");
        if (!enabled(cfg) || !"PICK".equals(cfg.path("mode").asText("")))
            throw new IllegalArgumentException("指认结案必须复用已启用的选项问答");
        ObjectNode node = state.with("qa");
        if (node.path("finished").asBoolean(false)) throw new IllegalStateException("这一题已经答完了");
        String optionId = text(payload, "suspectId");
        if (optionId.isEmpty()) optionId = text(payload, "optionId");
        JsonNode picked = null;
        for (JsonNode option : cfg.path("options")) {
            if (!optionId.isEmpty() && optionId.equals(option.path("id").asText())) picked = option;
        }
        if (picked == null) throw new IllegalArgumentException("请先选出你要指认的人");
        Object rawSlots = payload == null ? null : payload.get("slots");
        if (!(rawSlots instanceof Map)) throw new IllegalArgumentException("请把每一项陈述都选上");
        Map<String, String> picks = new java.util.LinkedHashMap<>();
        for (Map.Entry<?, ?> entry : ((Map<?, ?>) rawSlots).entrySet()) {
            picks.put(String.valueOf(entry.getKey()), entry.getValue() == null ? "" : String.valueOf(entry.getValue()).trim());
        }
        // 坏输入(缺槽 / 不认识的槽或选项)在这里抛,不计这次指认
        int wrongSlots = com.chengyinhub.business.service.support.AccusationTemplateSupport.wrongSlotCount(config, picks);
        boolean whoRight = picked.path("correct").asBoolean(false);
        boolean correct = whoRight && wrongSlots == 0;

        int attempts = node.path("attempts").asInt(0) + 1;
        node.put("attempts", attempts);
        node.put("lastOptionId", optionId);
        ObjectNode lastSlots = node.putObject("lastSlots");
        picks.forEach(lastSlots::put);
        node.put("lastCorrect", correct);
        int allowed = qaAllowedTries(config, cfg);
        boolean hintable = !correct && allowed > attempts && !state.path(ACCUSATION_HINT_SPENT).asBoolean(false);
        com.chengyinhub.business.service.support.CloseHintSupport.apply(
                com.chengyinhub.business.service.support.AccusationTemplateSupport.closeHint(config), node,
                hintable ? (whoRight ? 0 : 1) + wrongSlots : 0);
        List<ChoiceRef> choices = new ArrayList<>();
        choices.add(new ChoiceRef("qa", optionId));
        if (correct) {
            node.put("finished", true);
            node.put("passed", true);
            revealQaAnswer(cfg, node);
            score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
            return choices;
        }
        if (allowed > 0 && attempts >= allowed) {
            node.put("finished", true);
            node.put("passed", false);
            if (cfg.path("reveal").asBoolean(false)) revealQaAnswer(cfg, node);
        }
        return choices;
    }

    /** 本局状态根层标记:多槽指认已经重试过,之后不再给「≤N 处错」。 */
    static final String ACCUSATION_HINT_SPENT = "accusationHintSpent";

    /** 失败重试会把次数清零;多槽指认的接近提示不随之重来。 */
    static void carryAccusationHint(JsonNode config, ObjectNode restarted) {
        if (com.chengyinhub.business.service.support.AccusationTemplateSupport.hasSlots(config))
            restarted.put(ACCUSATION_HINT_SPENT, true);
    }

    private static ChoiceRef submitSort(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        JsonNode cfg = config.get("sort");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启排序题");
        ObjectNode node = state.with("sort");
        if (node.path("finished").asBoolean(false)) {
            throw new IllegalStateException("这一局排序已经结束了");
        }

        Object raw = payload.get("order");
        if (!(raw instanceof List)) throw new IllegalArgumentException("请提交排好的顺序");
        List<?> submitted = (List<?>) raw;
        JsonNode items = cfg.path("items");
        if (submitted.size() != items.size()) {
            throw new IllegalArgumentException("排好的顺序必须包含全部待排项");
        }
        Set<String> known = new HashSet<>();
        for (JsonNode item : items) known.add(item.path("id").asText(""));
        List<String> order = new ArrayList<>();
        for (Object one : submitted) {
            String id = one == null ? "" : String.valueOf(one).trim();
            if (!known.contains(id)) throw new IllegalArgumentException("排好的顺序里有不存在的待排项");
            if (order.contains(id)) throw new IllegalArgumentException("排好的顺序不能重复引用同一项");
            order.add(id);
        }

        JsonNode answerOrder = cfg.path("answerOrder");
        int misplaced = 0;
        for (int i = 0; i < answerOrder.size(); i++) {
            if (!answerOrder.get(i).asText("").equals(order.get(i))) misplaced++;
        }
        boolean correct = misplaced == 0;
        // r17 #12 closeHint:只回「≤N 处错」,不回哪几处
        com.chengyinhub.business.service.support.CloseHintSupport.apply(cfg.get("closeHint"), node, misplaced);

        int attempts = node.path("attempts").asInt(0) + 1;
        node.put("attempts", attempts);
        node.put("lastCorrect", correct);
        ArrayNode lastOrder = node.putArray("lastOrder");
        for (String id : order) lastOrder.add(id);
        int allowedSorts = cfg.path("maxAttempts").asInt(0);
        putFailReply(config, node, correct, !(allowedSorts > 0 && attempts >= allowedSorts),
                revealsAnswer("sort", cfg, failReply(config)));
        if (correct) {
            node.put("finished", true);
            node.put("passed", true);
            // 排对才给分,与猜图/问答同口径;错了不给,重排也不会攒分
            score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
            return new ChoiceRef("sort", null);
        }
        int allowed = cfg.path("maxAttempts").asInt(0);
        if (allowed > 0 && attempts >= allowed) {
            node.put("finished", true);
            node.put("passed", false);
        }
        return null;
    }

    /**
     * routes16 K5(2026-12-19):排序 / 连线 / 分类答错还能重来时,以前什么都不回,作者写在
     * outcomeRules.fail.reply 里的那句(哪里不对)从没到过玩家。与 submitMixer 同口径:
     * 答错写 lastFeedback = fail.reply(作者没写就不写),答对清掉。
     */
    /**
     * routes16 cloud-2 F4(业主决定):fail.reply 作者是当「没过之后」的话写的,常见「正确顺序是 A→B→C」
     * 「答案是 1937」。还能重来时原样下发 = 照着改一次就过。所以还能重来、且这句点出了答案时,
     * 只回一句通用的 {@link #GENERIC_RETRY_REPLY};收摊后的揭示仍走 authoredOutcomeFeedback。
     */
    static void putFailReply(JsonNode config, ObjectNode node, boolean correct, boolean retriesRemain,
            boolean replyRevealsAnswer) {
        String reply = correct ? "" : failReply(config);
        if (!reply.isEmpty() && retriesRemain && replyRevealsAnswer) reply = GENERIC_RETRY_REPLY;
        if (reply.isEmpty()) node.remove("lastFeedback");
        else node.put("lastFeedback", reply);
    }

    /**
     * 逐项判题判错的那一步,回整份交错时同一句(掷骰的局、不再算次数的步):还能接着做,所以点出答案的那句照样换成通用的。
     * text 是选字题交上来的字,别的题不看。作者没写是空串。
     */
    static String stepWrongReply(JsonNode config, String kit, String text) {
        ObjectNode node = com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.objectNode();
        JsonNode cfg = config.path(kit);
        if ("qa".equals(kit) || "hangman".equals(kit)) {
            com.chengyinhub.business.service.support.WrongReplies.record(config, kit, node,
                    com.chengyinhub.business.service.support.WrongReplies.match(cfg, java.util.Collections.singletonList(text),
                            "qa".equals(kit) ? QA_TYPE_WRONG_MATCHER : normalizerMatcher(cfg)));
            retryReply(config, kit, node);
        } else {
            putFailReply(config, node, false, true, revealsAnswer(kit, cfg, failReply(config)));
        }
        return node.path("lastFeedback").asText("");
    }

    static final String GENERIC_RETRY_REPLY = "还不对，再试一次";

    /** 打字题、选字题还能重来时,答错那句和排序、连线、分类同一条规则。 */
    private static void retryReply(JsonNode config, String kit, ObjectNode node) {
        String reply = java.text.Normalizer.normalize(node.path("lastFeedback").asText(""), java.text.Normalizer.Form.NFKC)
                .replace('’', '\'').toLowerCase(java.util.Locale.ROOT);
        JsonNode cfg = config.path(kit);
        List<String> answers = new ArrayList<>();
        if ("qa".equals(kit)) {
            answers.addAll(com.chengyinhub.business.service.support.AnswerPolicy.answerTextCandidates(cfg.path("answerText").asText("")));
            config.path(com.chengyinhub.business.service.support.AnswerPolicy.FIELD).path("acceptedAliases").forEach(one -> answers.add(one.asText("")));
        } else {
            answers.add(cfg.path("answer").asText(""));
            cfg.path("aliases").forEach(one -> answers.add(one.asText("")));
        }
        for (String answer : answers) {
            String key = com.chengyinhub.business.service.support.AnswerNormalizer.normalize(answer);
            if (!key.isEmpty() && names(reply, key)) {
                node.put("lastFeedback", GENERIC_RETRY_REPLY);
                return;
            }
        }
    }

    /** 原句里有没有这个词,中间有空格也算;数字和字母要整个对上,「180」里的「18」不算。 */
    private static boolean names(String reply, String key) {
        String word = key.codePoints().mapToObj(cp -> java.util.regex.Pattern.quote(new String(Character.toChars(cp))))
                .collect(java.util.stream.Collectors.joining("\\s*"));
        return java.util.regex.Pattern.compile(edge(key.charAt(0), "(?<!") + word + edge(key.charAt(key.length() - 1), "(?!"))
                .matcher(reply).find();
    }

    private static String edge(char c, String look) {
        return c >= '0' && c <= '9' ? look + "[0-9])" : c >= 'a' && c <= 'z' ? look + "[a-z])" : "";
    }

    private static String failReply(JsonNode config) {
        return config.path("outcomeRules").path("fail").path("reply").asText("").trim();
    }

    /**
     * 这句 fail.reply 有没有点出答案:估算 = 写出了真值;排序 = 提到两项及以上的名字(已足够排出相对顺序);
     * 连线 = 同一对的两边名字都出现;分类 = 某张卡片和它的正确分类名都出现。只看作者配置里的名字,不猜语义。
     */
    static boolean revealsAnswer(String kind, JsonNode cfg, String reply) {
        if (reply == null || reply.isEmpty() || cfg == null) return false;
        switch (kind) {
            case "estimate":
                return cfg.has("answer") && reply.contains(trimNumber(cfg.path("answer").asDouble()));
            case "sort": {
                int named = 0;
                for (JsonNode item : cfg.path("items")) if (mentions(reply, item)) named++;
                return named >= 2;
            }
            case "match": {
                Map<String, JsonNode> left = byId(cfg.path("left"));
                Map<String, JsonNode> right = byId(cfg.path("right"));
                for (JsonNode pair : cfg.path("pairs")) {
                    if (mentions(reply, left.get(pair.path(0).asText("")))
                            && mentions(reply, right.get(pair.path(1).asText("")))) return true;
                }
                return false;
            }
            case "classify": {
                Map<String, JsonNode> bins = byId(cfg.path("bins"));
                for (JsonNode item : cfg.path("items")) {
                    JsonNode bin = bins.get(cfg.path("answer").path(item.path("id").asText("")).asText(""));
                    if (mentions(reply, item) && mentions(reply, bin)) return true;
                }
                return false;
            }
            default:
                return false;
        }
    }

    private static boolean mentions(String reply, JsonNode item) {
        String label = item == null ? "" : item.path("label").asText("").trim();
        return !label.isEmpty() && reply.contains(label);
    }

    private static Map<String, JsonNode> byId(JsonNode rows) {
        Map<String, JsonNode> out = new HashMap<>();
        for (JsonNode row : rows) out.put(row.path("id").asText(""), row);
        return out;
    }

    /**
     * 调音台作答:{@code trackId} 是玩家指认的那一轨,{@code unmuted} 是玩家亲手打开的轨。
     * 指认的是 answer 且 answer 确实被打开才算过 —— 只点对行、没把它打开,不算找回那一轨。
     *
     * <p>答错回执只给 lastTrackId 与作者写的 wrongReply,不给逐轨对错。maxTries 与排序同口径:
     * 0 = 不限;有上限时用完即收摊(finished、passed=false)。答对只发一次 xp。
     */
    private static void submitMixer(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        JsonNode cfg = config.get("mixer");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启调音台");
        ObjectNode node = state.with("mixer");
        if (node.path("finished").asBoolean(false)) throw new IllegalStateException("这一局调音台已经结束了");
        Set<String> known = new HashSet<>();
        for (JsonNode track : cfg.path("tracks")) known.add(track.path("id").asText(""));
        Object rawTrack = payload.get("trackId");
        String trackId = rawTrack == null ? "" : String.valueOf(rawTrack).trim();
        if (!known.contains(trackId)) throw new IllegalArgumentException("请选择一条音轨");
        Object rawUnmuted = payload.get("unmuted");
        if (rawUnmuted != null && !(rawUnmuted instanceof List)) throw new IllegalArgumentException("打开的音轨格式不正确");
        List<String> unmuted = new ArrayList<>();
        if (rawUnmuted != null) for (Object one : (List<?>) rawUnmuted) {
            String id = one == null ? "" : String.valueOf(one).trim();
            if (!known.contains(id)) throw new IllegalArgumentException("打开的音轨里有不存在的轨");
            if (!unmuted.contains(id)) unmuted.add(id);
        }
        String answer = cfg.path("answer").asText("");
        boolean correct = answer.equals(trackId) && unmuted.contains(answer);
        int attempts = node.path("attempts").asInt(0) + 1;
        node.put("attempts", attempts);
        node.put("lastCorrect", correct);
        node.put("lastTrackId", trackId);
        if (correct) {
            node.remove("lastFeedback");
            node.put("finished", true);
            node.put("passed", true);
            score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
            return;
        }
        node.put("lastFeedback", cfg.path("wrongReply").asText(""));
        int allowed = qaAllowedTries(config, cfg);
        if (allowed > 0 && attempts >= allowed) {
            node.put("finished", true);
            node.put("passed", false);
        }
    }

    /**
     * 连线作答:提交 [左 id, 右 id] 列表,与服务端冻结的 pairs 比对。
     *
     * <p>提交顺序无关紧要 —— 判的是每一条连线在不在答案里;由于两侧都不允许重复,
     * 「提交的每条都在答案里」等价于「两边一一对应且完全相等」。
     */
    private static ChoiceRef submitMatch(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        JsonNode cfg = config.get("match");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启连线题");
        ObjectNode node = state.with("match");
        if (node.path("passed").asBoolean(false)) {
            throw new IllegalStateException("这一局连线已经结束了");
        }

        Object raw = payload.get("pairs");
        if (!(raw instanceof List)) throw new IllegalArgumentException("请提交连好的线");
        List<?> submitted = (List<?>) raw;
        JsonNode left = cfg.path("left");
        if (submitted.size() != left.size()) {
            throw new IllegalArgumentException("连线必须覆盖左侧全部条目");
        }
        Set<String> leftIds = new HashSet<>();
        for (JsonNode item : left) leftIds.add(item.path("id").asText(""));
        Set<String> rightIds = new HashSet<>();
        for (JsonNode item : com.chengyinhub.business.util.AdvancedGamePublicProjection.matchRight(cfg)) rightIds.add(item.path("id").asText(""));

        Set<String> seenLeft = new HashSet<>();
        Set<String> seenRight = new HashSet<>();
        boolean correct = true;
        int wrongPairs = 0;
        for (Object one : submitted) {
            if (!(one instanceof List) || ((List<?>) one).size() != 2) {
                throw new IllegalArgumentException("每条连线必须是 [左 id, 右 id] 两个值");
            }
            List<?> pair = (List<?>) one;
            String leftId = pair.get(0) == null ? "" : String.valueOf(pair.get(0)).trim();
            String rightId = pair.get(1) == null ? "" : String.valueOf(pair.get(1)).trim();
            if (!leftIds.contains(leftId)) throw new IllegalArgumentException("连线里有不存在的左侧条目");
            if (!rightIds.contains(rightId)) throw new IllegalArgumentException("连线里有不存在的右侧条目");
            if (!seenLeft.add(leftId)) throw new IllegalArgumentException("左侧条目不能重复连线");
            if (!seenRight.add(rightId)) throw new IllegalArgumentException("右侧条目不能重复连线");
            if (!hasPair(cfg.path("pairs"), leftId, rightId)) { correct = false; wrongPairs++; }
        }
        com.chengyinhub.business.service.support.CloseHintSupport.apply(cfg.get("closeHint"), node, wrongPairs);

        node.put("attempts", node.path("attempts").asInt(0) + 1);
        node.put("lastCorrect", correct);
        putFailReply(config, node, correct, true, revealsAnswer("match", cfg, failReply(config)));
        if (correct) {
            node.put("finished", true);
            node.put("passed", true);
            // 全连对才给分;passed 一旦置位重复提交直接拒,不会重领
            score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
            return new ChoiceRef("match", null);
        }
        return null;
    }

    private static boolean hasPair(JsonNode pairs, String leftId, String rightId) {
        for (JsonNode pair : pairs) {
            if (leftId.equals(pair.path(0).asText("")) && rightId.equals(pair.path(1).asText(""))) {
                return true;
            }
        }
        return false;
    }

    /**
     * 分类作答:提交 itemId → binId 的映射,与服务端冻结的 answer 比对。
     *
     * <p>提交的键必须恰好覆盖全部卡片(尺寸相等 + 逐张在册),多一张少一张都拒 ——
     * 少了那张永远分不对,多了说明客户端手里有已经删掉的卡片。
     */
    private static ChoiceRef submitClassify(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        JsonNode cfg = config.get("classify");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启分类题");
        ObjectNode node = state.with("classify");
        if (node.path("passed").asBoolean(false)) {
            throw new IllegalStateException("这一局分类已经结束了");
        }

        Object raw = payload.get("placement");
        if (!(raw instanceof Map)) throw new IllegalArgumentException("请提交每张卡片放进哪个分类");
        Map<?, ?> placement = (Map<?, ?>) raw;
        JsonNode items = cfg.path("items");
        if (placement.size() != items.size()) {
            throw new IllegalArgumentException("每张卡片都要放进一个分类");
        }
        Set<String> binIds = new HashSet<>();
        for (JsonNode bin : cfg.path("bins")) binIds.add(bin.path("id").asText(""));

        JsonNode answer = cfg.path("answer");
        boolean correct = true;
        int wrongItems = 0;
        for (JsonNode item : items) {
            String itemId = item.path("id").asText("");
            if (!placement.containsKey(itemId)) {
                throw new IllegalArgumentException("每张卡片都要放进一个分类");
            }
            Object chosen = placement.get(itemId);
            String binId = chosen == null ? "" : String.valueOf(chosen).trim();
            if (!binIds.contains(binId)) throw new IllegalArgumentException("放进了不存在的分类");
            if (!binId.equals(answer.path(itemId).asText(""))) { correct = false; wrongItems++; }
        }
        com.chengyinhub.business.service.support.CloseHintSupport.apply(cfg.get("closeHint"), node, wrongItems);

        node.put("attempts", node.path("attempts").asInt(0) + 1);
        node.put("lastCorrect", correct);
        putFailReply(config, node, correct, true, revealsAnswer("classify", cfg, failReply(config)));
        if (correct) {
            node.put("finished", true);
            node.put("passed", true);
            // 全分对才给分;passed 一旦置位重复提交直接拒,不会重领
            score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
            return new ChoiceRef("classify", null);
        }
        return null;
    }

    /**
     * 对照作答:提交标出的条目 id 列表,与服务端冻结的 answer 做**集合相等**判定。
     *
     * <p>多标一条、少标一条都不过 —— 判的就是「缺失 / 被改动」的完整名单。
     * 提交顺序无关紧要,重复标记与不存在的 id 是坏输入直接拒,不算一次作答。
     *
     * <p>回执只给整体对错(lastCorrect)与次数,不给逐条对错 —— 逐条提示配合可重标
     * 等于把答案一条条试出来(排序题同一条口径)。
     *
     * <p>maxAttempts 配了才有上限(1 至 10):用尽即收摊(finished 但 passed=false),
     * 与排序题同口径;没配就是不限次,交对为止。
     */
    private static void submitCompare(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        JsonNode cfg = config.get("compare");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启对照题");
        ObjectNode node = state.with("compare");
        if (node.path("finished").asBoolean(false)) {
            throw new IllegalStateException("这一局对照已经结束了");
        }

        Object raw = payload.get("marked");
        if (!(raw instanceof List)) throw new IllegalArgumentException("请提交标出的条目");
        List<?> submitted = (List<?>) raw;
        Set<String> known = new HashSet<>();
        for (JsonNode item : cfg.path("left").path("items")) known.add(item.path("id").asText(""));
        for (JsonNode item : cfg.path("right").path("items")) known.add(item.path("id").asText(""));
        // LinkedHashSet:集合判等用它,回显 lastMarked 时又保留玩家提交顺序
        Set<String> marked = new LinkedHashSet<>();
        for (Object one : submitted) {
            String id = one == null ? "" : String.valueOf(one).trim();
            if (!known.contains(id)) throw new IllegalArgumentException("标出的条目里有不存在的项");
            if (!marked.add(id)) throw new IllegalArgumentException("同一条目不能标两次");
        }

        Set<String> answer = new HashSet<>();
        for (JsonNode one : cfg.path("answer")) answer.add(one.asText(""));
        boolean correct = marked.equals(answer);

        int attempts = node.path("attempts").asInt(0) + 1;
        node.put("attempts", attempts);
        node.put("lastCorrect", correct);
        ArrayNode lastMarked = node.putArray("lastMarked");
        for (String id : marked) lastMarked.add(id);
        if (correct) {
            node.put("finished", true);
            node.put("passed", true);
            // 全标对才给分,与排序/连线/分类同口径;错了不给,重标也不会攒分
            score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
            return;
        }
        int allowed = cfg.path("maxAttempts").asInt(0);
        if (allowed > 0 && attempts >= allowed) {
            node.put("finished", true);
            node.put("passed", false);
        }
    }

    /**
     * 限时打字:必须先在 START_CHALLENGE 开表,服务端拿那一刻的服务器时间复核 ——
     * 设备时钟玩家改得动,不先开表的提交一律判「还没开始」。
     *
     * <p>判定 = 内容相等(按 caseSensitive)+ 用时 ≤ seconds。没过还有次数时把表清掉,
     * 下一次要重新开表(与精准停表同一条口径)。
     */
    private void submitTypeIn(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        JsonNode cfg = config.get("typeIn");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启限时打字");
        ObjectNode node = state.with("typeIn");
        if (node.path("submitted").asBoolean(false)) throw new IllegalStateException("这一局已经交过了");
        long serverElapsed = serverElapsedMs(node, "限时打字");

        long elapsedMs = requireNonNegativeLong(payload, "elapsedMs", "用时必须是非负整数");
        long limitMs = cfg.path("seconds").asLong(0L) * 1000L;
        if (config.path("outcomeRules").path("version").asInt()!=1 && elapsedMs > limitMs + CLOCK_SLACK_MS) throw new IllegalStateException("已经超时了");
        // 报的用时比服务器记的还长 —— 这两个数只能来自同一段真实经过的时间
        if (elapsedMs > serverElapsed + CLOCK_SLACK_MS) throw new IllegalArgumentException("用时与记录对不上");
        String typed = text(payload, "text");
        if (typed.isEmpty()) throw new IllegalArgumentException("请先打出这行字");
        if (typed.length() > 40) throw new IllegalArgumentException("提交内容不能超过 40 字");

        String target = cfg.path("target").asText("");
        boolean same = cfg.path("caseSensitive").asBoolean(false)
                ? typed.equals(target) : typed.equalsIgnoreCase(target);
        // E-A5:目标与输入两边 trim + 共享归一器,只放宽(目标带尾空格、全角、NBSP 不再永远判错)。
        // 区分大小写时只放宽空白/全角,不折叠大小写。
        if (!same) {
            same = cfg.path("caseSensitive").asBoolean(false)
                    ? com.chengyinhub.business.service.support.AnswerNormalizer.equivalentKeepCase(target, typed)
                    : com.chengyinhub.business.service.support.AnswerNormalizer.equivalent(target, typed);
        }
        int attempts = node.path("attempts").asInt(0) + 1;
        node.put("attempts", attempts);
        node.remove("startedAtMs");     // 重来要重新开表,老表不留给下一次
        node.put("lastText", typed);
        if (same) com.chengyinhub.business.service.support.WrongReplies.clear(node);
        else com.chengyinhub.business.service.support.WrongReplies.record(config, "typeIn", node,
                com.chengyinhub.business.service.support.WrongReplies.match(cfg,
                        java.util.Collections.singletonList(typed), normalizerMatcher(cfg)));
        if (same) {
            node.put("submitted", true);
            node.put("passed", true);
            awardOnce(node);
            score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
            return;
        }
        int allowed = cfg.path("tries").asInt(0);
        if (allowed > 0 && attempts >= allowed) {
            node.put("submitted", true);
            node.put("passed", false);
        }
    }

    /**
     * 以物换物:玩家在客户端预演好整条换法,一次交上来;服务端从冻结的初始背包重放判定
     * (见 {@link BarterGameplay#judge})。某一步背包里没有要换出去的东西 → 400,不记次数。
     * 换对才给 xp —— 换对即收摊(finished),这一局不会再进来,所以只给一次。
     */
    private static void submitBarter(JsonNode config, ObjectNode state, Map<String, Object> payload, ScoreChange score) {
        JsonNode cfg = config.get(BarterGameplay.SECTION);
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启换物题");
        ObjectNode kit = state.with(BarterGameplay.STATE_KEY);
        boolean correct = BarterGameplay.judge(cfg, kit, payload == null ? null : payload.get("order"));
        if (correct) score.setScore(value(score.getScore()) + cfg.path("xp").asInt(0));
    }

    /**
     * 逐字猜词。判定与状态全部委托 {@link HangmanGameplay}:本类只负责把它接进动作/回执链。
     *
     * <p>只写本局状态,不动分数、不加次数、不扣余额 —— 答题机会归共用题级配置(0.4),
     * 猜错也不写 FAIL 事实(见 passedFact)。
     */
    private void submitHangman(JsonNode config, ObjectNode state, Map<String, Object> payload) {
        JsonNode cfg = config.get("hangman");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启逐字猜词");
        // 状态节点缺失时按新局补一份:老局首次提交也能自愈,不会因为没开局状态直接拒绝。
        ObjectNode kit = state.path(HangmanGameplay.STATE_KEY).isObject()
                ? state.with(HangmanGameplay.STATE_KEY)
                : HangmanGameplay.initialState(cfg);
        HangmanGameplay.judge(cfg, kit, payload == null ? null : objectMapper.valueToTree(payload));
        // r17 #12 closeHint:补齐后的整词与答案逐位比,错 1..N 位才提示;整词长度对不上(算不出)不提示。
        com.chengyinhub.business.service.support.CloseHintSupport.apply(cfg.get("closeHint"), kit,
                kit.path("solved").asBoolean(false) ? 0
                        : HangmanGameplay.wrongSlotCount(cfg, kit, payload == null ? null : objectMapper.valueToTree(payload)));
        // F02:整词/补齐后的词判错时查错答表;答对清掉旧回复。
        if (kit.path("solved").asBoolean(false)) {
            com.chengyinhub.business.service.support.WrongReplies.clear(kit);
        } else if ("WRONG".equals(kit.path("lastVerdict").asText())) {
            List<String> submitted = new ArrayList<>();
            Object raw = payload == null ? null : payload.get("input");
            if (raw != null) submitted.add(String.valueOf(raw).trim());
            submitted.add(HangmanGameplay.filledWord(cfg, kit));
            com.chengyinhub.business.service.support.WrongReplies.record(config, "hangman", kit,
                    com.chengyinhub.business.service.support.WrongReplies.match(cfg, submitted, normalizerMatcher(cfg)));
            retryReply(config, HangmanGameplay.STATE_KEY, kit);
        }
        state.set(HangmanGameplay.STATE_KEY, kit.deepCopy());
    }

    /* ==================== 决定类:抛硬币 / 掷骰子 ====================
       秘密不在配置里 —— 朝哪面、几个点都是**服务端现掷**的。客户端只负责把那一下演出来。 */

    /** 抛一次,认结果。已经抛过就原样返回:能抛到满意为止的话,这一屏就不是「认」而是「挑」。 */
    private void flipCoin(JsonNode config, ObjectNode state) {
        JsonNode cfg = config.get("coinFlip");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启抛硬币");
        ObjectNode node = state.with("coinFlip");
        if (node.path("flipped").asBoolean(false)) return;
        boolean heads = random.nextInt(2) == 0;
        JsonNode face = cfg.path(heads ? "heads" : "tails");
        node.put("flipped", true);
        node.put("side", heads ? "HEADS" : "TAILS");
        node.put("action", face.path("action").asText(""));
        awardOnce(node);
    }

    /** 掷一次。两颗只报点数和 —— 拿两颗的和去索引六个面本来就是这一屏的规则。 */
    private void rollDice(JsonNode config, ObjectNode state) {
        JsonNode cfg = config.get("diceRoll");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启掷骰子");
        ObjectNode node = state.with("diceRoll");
        if (node.path("rolled").asBoolean(false)) return;
        if ("d20".equals(cfg.path("mode").asText())) {
            String rollMode = cfg.path("rollMode").asText();
            int first = random.nextInt(20) + 1;
            ArrayNode dice = node.putArray("pips").add(first);
            int kept = first;
            if (!"normal".equals(rollMode)) {
                int second = random.nextInt(20) + 1;
                dice.add(second);
                kept = "advantage".equals(rollMode) ? Math.max(first, second) : Math.min(first, second);
            }
            int total = kept + cfg.path("modifier").asInt();
            boolean success = total >= cfg.path("dc").asInt();
            node.put("rolled", true);
            node.put("kept", kept);
            node.put("total", total);
            node.put("success", success);
            node.put("action", cfg.path(success ? "successText" : "failText").asText());
            awardOnce(node);
            return;
        }
        int count = cfg.path("diceCount").asInt(1) == 2 ? 2 : 1;
        ArrayNode pips = node.putArray("pips");
        int sum = 0;
        for (int i = 0; i < count; i++) {
            int pip = random.nextInt(6) + 1;
            pips.add(pip);
            sum += pip;
        }
        node.put("rolled", true);
        node.put("sum", sum);
        JsonNode faces = cfg.path("faces");
        node.put("action", sum >= 1 && sum <= faces.size() ? (faces.get(sum - 1).isObject()?faces.get(sum - 1).path("action").asText(""):faces.get(sum - 1).asText("")) : "");
        awardOnce(node);
    }

    /* ==================== 挑战类五个:开表 → 报成绩 → 服务端复核 ====================
       ★ 客户端报的毫秒数是**设备时钟**算的,而设备时钟玩家改得动。所以每一条成绩都要
       拿 START_CHALLENGE 记下的服务器时间复核一遍,对不上就拒。 */

    private void startChallenge(JsonNode config, ObjectNode state, Map<String, Object> payload, Long memberId) {
        String game = challengeKey(payload);
        if (!enabled(config.path(game))) throw new IllegalArgumentException("该玩法未开启这一项");
        requireNotSkipped(state, game);
        ObjectNode node = state.with(game);
        if (node.path("submitted").asBoolean(false)) throw new IllegalStateException("这一局已经交过了");
        node.put("startedAtMs", clock.now().getTime());
        node.put("attempts", node.path("attempts").asInt(0));
        if (SELF_REPORTED_SECTIONS.contains(game)) issueAttempt(node, config.path(game), memberId);
    }

    /**
     * C1:每次开表发一个服务端挑战身份,绑本人 + 本局(state 就在本局会话里)+ 本节点,单次消费、会过期。
     * 重开就换新的 —— 后台切走/中断前那次的成绩不能拿来结算。
     */
    private void issueAttempt(ObjectNode node, JsonNode cfg, Long memberId) {
        long now = clock.now().getTime();
        long previous = node.path("attempt").path("id").asLong(0L);
        long id = attemptIdSource.getAsLong() & JS_SAFE_INTEGER_MASK;
        if (id == 0L || id == previous) id = previous % JS_SAFE_INTEGER_MASK + 1L;
        double configuredSeconds = Math.max(cfg.path("seconds").asDouble(0d),
                Math.max(cfg.path("targetSeconds").asDouble(0d), cfg.path("holdSeconds").asDouble(0d)));
        ObjectNode attempt = node.putObject("attempt");
        attempt.put("id", id);
        attempt.put("memberId", memberId == null ? 0L : memberId);
        attempt.put("issuedAtMs", now);
        attempt.put("expiresAtMs", now + (long) Math.ceil(configuredSeconds * 1000d) + ATTEMPT_TTL_SLACK_MS);
        attempt.put("used", false);
    }

    /**
     * 提交带了 attemptId 就必须是本人当前这一次开表、没交过、没过期;对不上一律不结算。
     * 没带(存量客户端)按原复核口径走 —— 奖励上限在完成关卡那一步统一封顶,不靠这里。
     */
    void requireCurrentAttempt(JsonNode node, Map<String, Object> payload, Long memberId) {
        Object raw = payload.get("attemptId");
        if (raw == null || String.valueOf(raw).trim().isEmpty()) return;
        long claimed;
        try {
            claimed = Long.parseLong(String.valueOf(raw).trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("挑战身份不对，请重新开始");
        }
        JsonNode attempt = node.path("attempt");
        if (!attempt.isObject() || claimed != attempt.path("id").asLong(0L)
                || memberId == null || memberId.longValue() != attempt.path("memberId").asLong(0L)) {
            throw new IllegalStateException("这一次挑战已经作废，请重新开始");
        }
        if (attempt.path("used").asBoolean(false)) throw new IllegalStateException("这一次挑战已经交过了，请重新开始");
        if (clock.now().getTime() > attempt.path("expiresAtMs").asLong(0L)) throw new IllegalStateException("这一次挑战已经过期，请重新开始");
    }

    /** 把本人那份开表现场摆回共享段;本人没有(升级前开的表)就按原共享口径,返回 false */
    static boolean restoreTeamMemberChallenge(ObjectNode state, String game, Long memberId) {
        JsonNode own = state.path(TEAM_MEMBER_CHALLENGES).path(String.valueOf(memberId)).path(game);
        if (!own.isObject()) return false;
        ObjectNode mechanic = state.with(game);
        if (own.path("startedAtMs").isNumber()) mechanic.put("startedAtMs", own.path("startedAtMs").asLong()); else mechanic.remove("startedAtMs");
        if (own.path("attempt").isObject()) mechanic.set("attempt", own.path("attempt").deepCopy()); else mechanic.remove("attempt");
        return true;
    }

    /** 共享段上本人这次开表/提交后的现场存回本人名下;别人的挑战身份不会被存进来 */
    static void saveTeamMemberChallenge(ObjectNode state, String game, Long memberId) {
        JsonNode mechanic = state.path(game);
        ObjectNode own = state.with(TEAM_MEMBER_CHALLENGES).with(String.valueOf(memberId)).putObject(game);
        if (mechanic.path("startedAtMs").isNumber()) own.put("startedAtMs", mechanic.path("startedAtMs").asLong());
        JsonNode attempt = mechanic.path("attempt");
        if (attempt.isObject() && memberId != null && memberId.longValue() == attempt.path("memberId").asLong(0L)) own.set("attempt", attempt.deepCopy());
    }

    static void consumeAttempt(JsonNode node) {
        JsonNode attempt = node.path("attempt");
        if (attempt.isObject()) ((ObjectNode) attempt).put("used", true);
    }

    /**
     * 本人、未用、未过期的挑战身份才下发;别人的(队伍共享局)、交过的、过期的一律不给。
     * 按成员各存的那份(队伍共享局 / 归零挑战)优先,共享段上可能是队友刚开的那份。
     */
    void putAttempt(Map<String, Object> value, JsonNode state, String game, Long actorMemberId) {
        String member = String.valueOf(actorMemberId);
        JsonNode attempt = state.path(TEAM_MEMBER_CHALLENGES).path(member).path(game).path("attempt");
        if (!attempt.isObject()) attempt = state.path("zeroChallengeAttempts").path(member).path(game);
        if (!attempt.isObject()) attempt = state.path(game).path("attempt");
        if (!attempt.isObject() || attempt.path("used").asBoolean(false) || actorMemberId == null
                || actorMemberId.longValue() != attempt.path("memberId").asLong(0L)
                || clock.now().getTime() > attempt.path("expiresAtMs").asLong(0L)) return;
        value.put("attemptId", attempt.path("id").asLong());
        value.put("attemptExpiresAtMs", attempt.path("expiresAtMs").asLong());
    }

    static String challengeKey(Map<String, Object> payload) {
        String game = StringUtils.defaultString(String.valueOf(payload.get("game"))).trim();
        switch (game) {
            case "reaction": case "ballShake": case "quietHold":
            // 喊一嗓子(现场感契约 §4):与 quietHold 同路,先开表再按服务器时间复核
            case "shout":
            case "countdown": case "stopwatch":
            // 罗盘没有计时,开表只为领 C1 挑战身份;不开表的存量客户端照旧能交
            case "compass":
            // 预制人生限时打字:和上面五个同路,先开表再提交
            case "typeIn":
                return game;
            default:
                throw new IllegalArgumentException("这一项不支持开始计时");
        }
    }

    /** 从 START_CHALLENGE 到现在,服务端这边真的过去了多少毫秒。没开始过就报错。 */
    private long serverElapsedMs(ObjectNode node, String label) {
        long startedAt = node.path("startedAtMs").asLong(0L);
        if (startedAt <= 0L) throw new IllegalStateException(label + "还没开始");
        long elapsed = clock.now().getTime() - startedAt;
        if (elapsed < 0L) throw new IllegalStateException("时间不对");
        return elapsed;
    }

    private void submitReaction(JsonNode config, ObjectNode state, Map<String, Object> payload) {
        JsonNode cfg = config.get("reaction");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启变色就点");
        ObjectNode node = state.with("reaction");
        if (node.path("submitted").asBoolean(false)) throw new IllegalStateException("这一局已经交过了");
        long elapsed = serverElapsedMs(node, "变色就点");

        Object raw = payload.get("roundsMs");
        if (!(raw instanceof List)) throw new IllegalArgumentException("请提交每一轮的反应毫秒");
        List<?> rounds = (List<?>) raw;
        if (rounds.isEmpty()) throw new IllegalArgumentException("请提交每一轮的反应毫秒");
        if (rounds.size() != cfg.path("rounds").asInt(0)) {
            throw new IllegalArgumentException("请完成配置的全部轮次后提交");
        }
        long sum = 0L;
        long best = Long.MAX_VALUE;
        for (Object one : rounds) {
            long ms;
            try {
                ms = Long.parseLong(String.valueOf(one).trim());
            } catch (NumberFormatException e) {
                throw new IllegalArgumentException("反应毫秒必须是整数");
            }
            // 比人的极限还快的那一轮不是反应,是提前按下去的
            if (ms < MIN_HUMAN_REACTION_MS) throw new IllegalArgumentException("有一轮抢跑了");
            sum += ms;
            best = Math.min(best, ms);
        }
        // 几轮加起来比这一局真实用时还长 —— 这些数不可能是这一局产生的
        if (sum > elapsed) throw new IllegalArgumentException("成绩与用时对不上");

        long average = Math.round((double) sum / rounds.size());
        node.put("averageMs", average);
        node.put("bestMs", best);
        node.put("submitted", true);
        boolean passed = best <= cfg.path("goalMs").asLong(Long.MAX_VALUE);
        node.put("passed", passed);
        if (passed) awardOnce(node);
    }

    private void submitBallShake(JsonNode config, ObjectNode state, Map<String, Object> payload) {
        JsonNode cfg = config.get("ballShake");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启弹球");
        ObjectNode node = state.with("ballShake");
        if (node.path("submitted").asBoolean(false)) throw new IllegalStateException("这一局已经交过了");
        long elapsed = serverElapsedMs(node, "弹球");

        long hits = requireNonNegativeLong(payload, "hits", "撞击次数必须是非负整数");
        long ceiling = Math.max(1L, elapsed * MAX_SHAKE_HITS_PER_SECOND / 1000L);
        if (hits > ceiling) throw new IllegalArgumentException("撞击次数与用时对不上");
        if (cfg.path("timed").asBoolean(false)) {
            long limitMs = cfg.path("seconds").asLong(0L) * 1000L;
            if (limitMs > 0L && elapsed > limitMs + CLOCK_SLACK_MS) {
                throw new IllegalStateException("已经超时了");
            }
        }
        boolean passed = hits >= cfg.path("goal").asLong(Long.MAX_VALUE);
        node.put("hits", hits);
        node.put("submitted", true);
        node.put("passed", passed);
        if (passed) awardOnce(node);
    }

    private void submitQuietHold(JsonNode config, ObjectNode state, Map<String, Object> payload) {
        JsonNode cfg = config.get("quietHold");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启安静挑战");
        ObjectNode node = state.with("quietHold");
        if (node.path("submitted").asBoolean(false)) throw new IllegalStateException("这一局已经交过了");
        long elapsed = serverElapsedMs(node, "安静挑战");

        long heldMs = requireNonNegativeLong(payload, "heldMs", "安静时长必须是非负整数");
        if (heldMs > elapsed + CLOCK_SLACK_MS) throw new IllegalArgumentException("安静时长与用时对不上");
        boolean passed = heldMs >= cfg.path("seconds").asLong(Long.MAX_VALUE) * 1000L;
        node.put("heldMs", heldMs);
        node.put("submitted", true);
        node.put("passed", passed);
        if (passed) awardOnce(node);
    }

    /**
     * 罗盘指向:客户端报它对准后保持住了,服务端只复核「报来的方位确实在容差内」这一条。
     *
     * <p>★ 这层是**防误发,不是防作弊**(现场感契约 §3.3):改客户端代码就能伪造方位角,
     * 伪造成本与计步同档 —— 所以这一段的奖励只许是 xp,禁止挂到店凭证或任何有金额的完成条件。
     * 没有次数上限、没有对错:对不准就一直转,这一屏的完成口径是「对准过一次」。
     */
    private static void submitCompass(JsonNode config, ObjectNode state, Map<String, Object> payload,
            ScoreChange score) {
        JsonNode cfg = config.get("compass");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启罗盘指向");
        ObjectNode node = state.with("compass");
        if (node.path("done").asBoolean(false)) return;   // 对准过一次就不再收,也不重复发分
        long bearing = requireNonNegativeLong(payload, "bearing", "方位角须为 0 至 359 的整数");
        if (bearing > 359) throw new IllegalArgumentException("方位角须为 0 至 359 的整数");
        int tolerance = cfg.path("tolerance").asInt(0);
        if (angleDiff(bearing, cfg.path("bearing").asInt(0)) > tolerance) {
            throw new IllegalArgumentException("还没对准方向,再转一转");
        }
        node.put("bearing", bearing);
        node.put("done", true);
        int xp = cfg.path("xp").asInt(0);
        if (xp > 0 && !node.path("awarded").asBoolean(false)) {
            node.put("awarded", true);
            score.setScore(value(score.getScore()) + xp);
        }
    }

    /** 跳过/报失败的那一段:payload.game 必须是可跳过的传感器段,且本局开着它。 */
    private static String skippableSection(JsonNode config, JsonNode state, Map<String, Object> payload) {
        Object raw = payload == null ? null : payload.get("game");
        String game = raw == null ? "" : String.valueOf(raw).trim();
        if (AUTHOR_SKIP_PHOTO.equals(game)) {
            if (!enabled(config.get(game))) throw new IllegalArgumentException("本站没有这个玩法");
            if (!photoSkipOpen(config, state)) throw new IllegalStateException("这一站不允许跳过");
            return game;
        }
        if (!SKIPPABLE_SENSOR_SECTIONS.contains(game)) throw new IllegalArgumentException("这一项不支持跳过");
        if (!enabled(config.get(game))) throw new IllegalArgumentException("本站没有这个玩法");
        return game;
    }

    /** 本人在这一段上记下的读取失败次数 */
    static int failedReads(JsonNode state, String game, Long memberId) {
        return memberId == null ? 0 : state.path(game).path("failedReads").path(String.valueOf(memberId)).asInt(0);
    }

    /** 本人能否跳过:作者勾了「允许跳过」或队长现场放行了本人,且本人已连续读取失败够次数。 */
    static String skipGrant(JsonNode config, JsonNode state, String game, Long memberId) {
        if (memberId == null) return null;
        if (AUTHOR_SKIP_PHOTO.equals(game)) return photoSkipOpen(config, state) ? "AUTHOR" : null;
        if (config.path(game).path("allowSkip").asBoolean(false)) return "AUTHOR";
        if (state.path(game).path("releasedFor").has(String.valueOf(memberId))) return "LEADER";
        // 第十一轮 h5:自玩通行证没有队长能放行,读不出方向两次后本人可跳(0 分、不发这一段 xp),不困在这一站。
        return state.path(game).path("soloNoLead").asBoolean(false) ? "SOLO" : null;
    }

    static boolean canSkip(JsonNode config, JsonNode state, String game, Long memberId) {
        if (sensorSectionFinished(state, game)) return false;
        String grant = skipGrant(config, state, game, memberId);
        // routes16 K2:作者已允许跳过就当场能跳 —— 以前也要先读失败两次,真机上「已经看到它了」要点三下
        if ("AUTHOR".equals(grant)) return true;
        return grant != null && failedReads(state, game, memberId) >= SKIP_AFTER_FAILED_READS;
    }

    /**
     * review-1221 #8:作者没勾 allowSkip 的普通拍照站,被判没过够 maxTries 次(没配按 3 次)后服务端记 skipUnlocked,
     * 之后与作者允许跳过同口径可跳(0 分、不发这一段 xp)—— 不再无限重拍、每张都烧一次模型额度。
     */
    static boolean photoSkipOpen(JsonNode config, JsonNode state) {
        if (photoSkipAuthored(config)) return true;
        return config != null && state != null && enabled(config.get(AUTHOR_SKIP_PHOTO))
                && state.path(AUTHOR_SKIP_PHOTO).path("skipUnlocked").asBoolean(false)
                && !com.chengyinhub.business.service.support.GameplayOutcomeRules.isEvidenceStep(config, AUTHOR_SKIP_PHOTO);
    }

    /** 拍照站可跳:作者勾了 allowSkip,且拍照就是这一站的主玩法(不是另一个主玩法之后的证据步)。 */
    static boolean photoSkipAuthored(JsonNode config) {
        return config != null && enabled(config.get(AUTHOR_SKIP_PHOTO))
                && config.path(AUTHOR_SKIP_PHOTO).path("allowSkip").asBoolean(false)
                && !com.chengyinhub.business.service.support.GameplayOutcomeRules.isEvidenceStep(config, AUTHOR_SKIP_PHOTO);
    }

    /** 被跳过的那一段(没有 = null) */
    static String skippedSensorSection(JsonNode state) {
        for (String game : SKIPPABLE_SENSOR_SECTIONS) if (state.path(game).path("skipped").asBoolean(false)) return game;
        if (state.path(AUTHOR_SKIP_PHOTO).path("skipped").asBoolean(false)) return AUTHOR_SKIP_PHOTO;
        return null;
    }

    /**
     * 这一段已经走完(不再计失败、不再许跳、不再许放行):罗盘看 done,计步看 reached,
     * 挑战类看 submitted(与 mechanicsReady 同口径),跳过的一律算走完。
     */
    static boolean sensorSectionFinished(JsonNode state, String game) {
        JsonNode node = state.path(game);
        if (node.path("done").asBoolean(false) || node.path("skipped").asBoolean(false)) return true;
        if ("steps".equals(game)) return node.path("reached").asBoolean(false);
        if (AUTHOR_SKIP_PHOTO.equals(game)) return node.path("passed").asBoolean(false);
        return !"compass".equals(game) && node.path("submitted").asBoolean(false);
    }

    /** 跳过的那一段不再收成绩:0 分就是 0 分,事后补交不能再领这一段的 xp。 */
    static void requireNotSkipped(JsonNode state, String game) {
        if (state.path(game).path("skipped").asBoolean(false)) throw new IllegalStateException("这一站已经跳过了");
    }

    /**
     * 客户端报「这台设备没读出数」。只计数,不改完成;本人各计各的,队友的失败不替本人攒门槛。
     * 已经完成的一段不再计。
     */
    static void reportSensorFailure(JsonNode config, ObjectNode state, Map<String, Object> payload, Long memberId) {
        String game = skippableSection(config, state, payload);
        if (memberId == null) throw new IllegalArgumentException("参数有误");
        ObjectNode node = state.with(game);
        if (sensorSectionFinished(state, game)) return;
        ObjectNode reads = node.with("failedReads");
        String key = String.valueOf(memberId);
        int next = reads.path(key).asInt(0) + 1;
        // 第十一轮 i1:玩家拒了麦克风 / 微信运动权限,再读几次也是零,一次就到门槛(与「读不出两次」同等)
        if (payload != null && Boolean.TRUE.equals(payload.get("denied"))) next = Math.max(next, SKIP_AFTER_FAILED_READS);
        reads.put(key, Math.min(MAX_COUNTED_FAILED_READS, next));
    }

    /**
     * P-23 跳过这一站:0 分完成并记下是谁、凭什么跳的。门槛三条全在服务端:
     * 段可跳过、本人读取失败够次数、作者允许或队长放行了本人。不发这一段的 xp。
     */
    private static void skipSensorStation(JsonNode config, ObjectNode state, Map<String, Object> payload, Long memberId) {
        String game = skippableSection(config, state, payload);
        if (memberId == null) throw new IllegalArgumentException("参数有误");
        ObjectNode node = state.with(game);
        if (sensorSectionFinished(state, game)) {
            if (node.path("skipped").asBoolean(false)) return;   // 重放:已经跳过了
            throw new IllegalStateException("这一站已经完成了");
        }
        String grant = skipGrant(config, state, game, memberId);
        // routes16 K2:作者允许跳过的站不再要求先读失败两次;队长放行 / 自玩仍按两次门槛
        if (!"AUTHOR".equals(grant) && failedReads(state, game, memberId) < SKIP_AFTER_FAILED_READS) {
            throw new IllegalStateException("读取失败两次后才能跳过这一站");
        }
        if (grant == null) throw new IllegalStateException("这一站不允许跳过");
        node.put("done", true);
        node.put("skipped", true);
        node.put("skippedBy", memberId);
        node.put("skipVia", grant);
    }

    /** 两方位角的最小夹角:罗盘绕 360,359° 与 1° 相差 2° 而不是 358°(契约 §6.2 钉死的口径)。 */
    private static int angleDiff(long a, int b) {
        long raw = Math.abs(a - (long) b) % 360;
        return (int) Math.min(raw, 360 - raw);
    }

    /**
     * 喊一嗓子(现场感契约 §4):与安静挑战同一条复核线 —— 客户端只交持续毫秒数,
     * 服务端拿 START_CHALLENGE 记的服务器时间验它没超发,够不够长由配置秒数判。
     * 录音不上传、不落盘:这一屏要的只有每帧振幅的累计结果,不要内容。
     */
    private void submitShout(JsonNode config, ObjectNode state, Map<String, Object> payload) {
        JsonNode cfg = config.get("shout");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启喊一嗓子");
        ObjectNode node = state.with("shout");
        if (node.path("submitted").asBoolean(false)) throw new IllegalStateException("这一局已经交过了");
        long elapsed = serverElapsedMs(node, "喊一嗓子");

        long heldMs = requireNonNegativeLong(payload, "heldMs", "喊的时长必须是非负整数");
        if (heldMs > elapsed + CLOCK_SLACK_MS) throw new IllegalArgumentException("喊的时长与用时对不上");
        boolean passed = heldMs >= cfg.path("seconds").asLong(Long.MAX_VALUE) * 1000L;
        node.put("heldMs", heldMs);
        node.put("submitted", true);
        node.put("passed", passed);
        if (passed) awardOnce(node);
    }

    /** 倒计时不收客户端报的数:等没等够由服务端自己算 —— 报数这件事在这一屏上没有意义。 */
    private void submitCountdown(JsonNode config, ObjectNode state) {
        JsonNode cfg = config.get("countdown");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启倒计时");
        ObjectNode node = state.with("countdown");
        if (node.path("submitted").asBoolean(false)) throw new IllegalStateException("这一局已经交过了");
        long elapsed = serverElapsedMs(node, "倒计时");
        long needMs = cfg.path("seconds").asLong(0L) * 1000L;
        if (elapsed + CLOCK_SLACK_MS < needMs) throw new IllegalStateException("还没到点");
        node.put("submitted", true);
        node.put("passed", true);
        awardOnce(node);
    }

    private void submitStopwatch(JsonNode config, ObjectNode state, Map<String, Object> payload) {
        JsonNode cfg = config.get("stopwatch");
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启精准停表");
        ObjectNode node = state.with("stopwatch");
        if (node.path("submitted").asBoolean(false)) throw new IllegalStateException("这一局已经交过了");
        long elapsed = serverElapsedMs(node, "精准停表");

        long stoppedMs = requireNonNegativeLong(payload, "stoppedMs", "停表毫秒必须是非负整数");
        if (stoppedMs > elapsed + CLOCK_SLACK_MS) throw new IllegalArgumentException("停表成绩与用时对不上");

        int attempts = node.path("attempts").asInt(0) + 1;
        node.put("attempts", attempts);
        long targetMs = Math.round(cfg.path("targetSeconds").asDouble(0d) * 1000d);
        long diff = Math.abs(stoppedMs - targetMs);
        boolean hit = diff <= cfg.path("toleranceMs").asLong(0L);
        node.put("lastDiffMs", diff);
        long best = node.path("bestDiffMs").asLong(Long.MAX_VALUE);
        if (diff < best) node.put("bestDiffMs", diff);

        int allowed = cfg.path("tries").asInt(0);
        if (hit) {
            node.put("submitted", true);
            node.put("passed", true);
            awardOnce(node);
        } else if (allowed > 0 && attempts >= allowed) {
            node.put("submitted", true);
            node.put("passed", false);
        } else {
            // 还有次数就不收摊,但重新开始要再报一次 START_CHALLENGE
            node.remove("startedAtMs");
        }
    }

    /** 一局只记一次「拿到了」。重复提交不重复发 —— 发奖的真动作在完成关卡那一步。 */
    static void awardOnce(ObjectNode node) {
        if (node.path("awarded").asBoolean(false)) return;
        node.put("awarded", true);
    }

    private static long requireNonNegativeLong(Map<String, Object> payload, String key, String message) {
        Object raw = payload.get(key);
        long value;
        try {
            value = Long.parseLong(String.valueOf(raw).trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(message);
        }
        if (value < 0L) throw new IllegalArgumentException(message);
        return value;
    }

    static boolean enabled(JsonNode node) { return node != null && node.path("enabled").asBoolean(false); }

    static JsonNode findById(JsonNode array, String id) {
        if (array == null || !array.isArray()) return null;
        for (JsonNode item : array) if (id.equals(item.path("id").asText())) return item;
        return null;
    }

    static boolean containsText(ArrayNode array, String value) {
        for (JsonNode item : array) if (value.equals(item.asText())) return true;
        return false;
    }

    static int value(Integer number) { return number == null ? 0 : number; }

    /** 引导/终局题组复用真实判题，只返回事实，不写余额、奖励或尝试记录。 */
    public static boolean verifyObjectiveAnswers(JsonNode config, JsonNode answers) {
        if (config == null || !config.isObject() || answers == null || !answers.isObject()) throw new IllegalArgumentException("请提交完整题组答案");
        ObjectMapper mapper = new ObjectMapper();
        ObjectNode state = mapper.createObjectNode();
        ScoreChange score = new ScoreChange(0);
        boolean found = false;
        Iterator<Map.Entry<String, JsonNode>> fields = config.fields();
        while (fields.hasNext()) {
            Map.Entry<String, JsonNode> field = fields.next();
            if (!enabled(field.getValue())) continue;
            String kind = field.getKey();
            if (Arrays.asList("timer", "leaderboard", "multiplayer", "timeWindow", "blindTaste", "silentOrder", "diyName", "musicCorner", "dailySign", "slowTask", "random", "branch").contains(kind)) continue;
            if (!OBJECTIVE_KITS.contains(kind)) throw new IllegalArgumentException("引导只支持客观题组");
            JsonNode answer = answers.get(kind);
            if (answer == null || !answer.isObject() || answer.has("passed")) throw new IllegalArgumentException("请提交完整题组答案，不接受客户端通过标记");
            Map<String, Object> payload = mapper.convertValue(answer, new TypeReference<Map<String,Object>>(){});
            if ("qa".equals(kind)) {
                if (!Arrays.asList("TYPE", "PICK").contains(field.getValue().path("mode").asText())) throw new IllegalArgumentException("引导问答须有服务端答案");
                submitQa(config, state, payload, score);
            } else if ("sort".equals(kind)) submitSort(config, state, payload, score);
            else if ("match".equals(kind)) submitMatch(config, state, payload, score);
            else if ("hangman".equals(kind)) {
                // 逐字猜词:payload 是 {slots} / {input},判定仍在 HangmanGameplay;
                // 这里只补状态,不接受客户端 passed,也不因为猜错就整组失败。
                ObjectNode kit = state.withObject(HangmanGameplay.STATE_KEY);
                HangmanGameplay.judge(config.path("hangman"), kit, answer);
            } else submitClassify(config, state, payload, score);
            found = true;
        }
        if (answers.has("passed")) throw new IllegalArgumentException("不接受客户端通过标记");
        if (!found) throw new IllegalArgumentException("节点没有客观题组");
        for (String kind : OBJECTIVE_KITS) if (enabled(config.get(kind)) && !objectivePassed(state, kind)) return false;
        return true;
    }

    public static List<String[]> verifiedObjectiveChoices(JsonNode config,JsonNode answers) {
        if(!verifyObjectiveAnswers(config,answers))throw new IllegalArgumentException("题组尚未通过可信判定");
        ObjectMapper mapper = new ObjectMapper();List<String[]> choices=new ArrayList<>();
        for(String kind:OBJECTIVE_KITS)if(enabled(config.get(kind))) {
            if("qa".equals(kind)) {ObjectNode state=mapper.createObjectNode();ScoreChange score = new ScoreChange(0);
                for(ChoiceRef ref:submitQa(config,state,mapper.convertValue(answers.path("qa"),new TypeReference<Map<String,Object>>(){}),score))if(ref!=null)choices.add(new String[]{ref.stepOrKit,ref.optionId});
            } else choices.add(new String[]{kind,null});
        }
        return choices;
    }

    private void draw(JsonNode config, ObjectNode state) {
        JsonNode randomConfig = config.get("random");
        if (!enabled(randomConfig)) throw new IllegalArgumentException("该玩法未开启随机卡");
        if (enabled(config.get("album")) && !state.path("album").path("done").asBoolean())
            throw new IllegalStateException("请先查看相册");
        ArrayNode draws = state.withArray("draws");
        int drawCount = randomConfig.path("drawCount").asInt();
        if (draws.size() >= drawCount) throw new IllegalStateException("卡片已经全部翻开");
        List<JsonNode> remaining = new ArrayList<>();
        int totalWeight = 0;
        for (JsonNode item : randomConfig.path("items")) {
            if (!containsId(draws, item.path("id").asText())) {
                remaining.add(item);
                totalWeight += item.path("weight").asInt();
            }
        }
        int hit = random.nextInt(totalWeight);
        JsonNode selected = remaining.get(remaining.size() - 1);
        int cursor = 0;
        for (JsonNode item : remaining) {
            cursor += item.path("weight").asInt();
            if (hit < cursor) { selected = item; break; }
        }
        draws.add(selected.deepCopy());
    }

    private static boolean containsId(ArrayNode array, String id) {
        for (JsonNode item : array) if (id.equals(item.path("id").asText())) return true;
        return false;
    }
}
