package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 路线内容发布 lint(r17 #14):对**一整条路线**的站点配置做四条内容检查,只读、不改配置、不抛异常。
 *
 * <ol>
 *   <li>{@link #KIT_SHARE}:同一种玩法不超过全线站点的 40%(c2-P1-1:20 条线 45% 是四选一;不足 5 站的线不算)。</li>
 *   <li>{@link #L2_REVEALS_ANSWER}:第二级提示不得直接给出答案原文(c2-P1-3:43 站 L2 就是答案)。</li>
 *   <li>{@link #COMPASS_L1_DIGITS}:罗盘站第一级提示不出现数字 —— L1 只说往哪看,度数留到后面。</li>
 *   <li>{@link #ON_SITE_SHARE}:现场题(根层 {@code onSite} 标记)不少于非分支站的 30%(c2-P1-2)。</li>
 * </ol>
 * 外加 {@link #FAIL_REPLY_REVEALS_ANSWER}:答错回复不得带出答案原文(c2-P0-1,同一把答案尺)。
 *
 * <p>现场题标记 {@code onSite = {kind, target}} 是作者声明:{@code kind} 取
 * read / count / measure / find / orient,{@code target} 写清玩家要在现场看哪样东西。
 * 它住在模板根层,{@link AdvancedGameConfigValidator} 原样透传,公开投影是白名单,不会下发。
 *
 * <p>本类只出结论。是否在发布时拦截由调用方决定:其余 15 条线尚未重做,
 * 现在把它接成硬闸会让存量路线无法再发布(见 docs/delivery/r17/L02.md 待定事项)。
 */
public final class RouteContentLint {

    public static final String KIT_SHARE = "KIT_SHARE";
    public static final String L2_REVEALS_ANSWER = "L2_REVEALS_ANSWER";
    public static final String COMPASS_L1_DIGITS = "COMPASS_L1_DIGITS";
    public static final String ON_SITE_SHARE = "ON_SITE_SHARE";
    public static final String FAIL_REPLY_REVEALS_ANSWER = "FAIL_REPLY_REVEALS_ANSWER";

    public static final double MAX_KIT_SHARE = 0.40;
    /** 少于 5 站的线(含单站检查)不算玩法占比:3 站里两站同玩法就过 40%,没有意义。 */
    public static final int MIN_STATIONS_FOR_KIT_SHARE = 5;
    public static final double MIN_ON_SITE_SHARE = 0.30;

    public static final Set<String> ON_SITE_KINDS = Collections.unmodifiableSet(
            new LinkedHashSet<>(List.of("read", "count", "measure", "find", "orient")));

    /** 主玩法段的识别顺序:与 {@link GameplayOutcomeRules#MAIN_GAMEPLAYS} 同一张表,再补上分支与相册之外的叙事段。 */
    private static final List<String> KIT_KEYS;
    static {
        List<String> keys = new ArrayList<>(GameplayOutcomeRules.MAIN_GAMEPLAYS);
        keys.add("branch");
        keys.add("accusation");
        KIT_KEYS = Collections.unmodifiableList(keys);
    }

    /** 没有「对的答案」的玩法:答案级只是操作说明(拍下即可、任选一项),不查 L2 是否泄露答案。 */
    private static final Set<String> NO_ANSWER_KITS = Set.of("branch", "note", "photoCheck", "album", "profile", "dailySign",
            "countdown", "quietHold", "ballShake", "reaction", "stopwatch", "steps", "shout", "coinFlip", "diceRoll",
            "random", "compass", "check", "none");

    private static final Pattern DIGIT = Pattern.compile("[0-9０-９]");
    private static final Pattern ANSWER_SPLIT = Pattern.compile("[、,，/|;；]");
    private static final Pattern ANSWER_PREFIX = Pattern.compile("^(参考)?答案(是|为)?[:：]?");
    private static final Pattern NOISE = Pattern.compile("[\\s「」『』“”\"'《》。．.!！？?]");

    private RouteContentLint() {
    }

    /** 一站:模板 id(仅用于定位)、标题(仅用于报告)与该站的 advanced_config_json。 */
    public record Station(Long templateId, String title, JsonNode config) {
    }

    /** 一条结论。templateId 为空表示整条路线层面的问题。 */
    public record Finding(String code, Long templateId, String message) {
    }

    public static List<Finding> lint(List<Station> route) {
        List<Finding> out = new ArrayList<>();
        if (route == null || route.isEmpty()) return out;
        Map<String, Integer> kitCount = new LinkedHashMap<>();
        int nonBranch = 0;
        int onSite = 0;
        for (Station station : route) {
            JsonNode cfg = station.config();
            String kit = mainKit(cfg);
            kitCount.merge(kit, 1, Integer::sum);
            if (!"branch".equals(kit)) {
                nonBranch++;
                if (hasOnSite(cfg)) onSite++;
            }
            checkHints(station, kit, out);
        }
        int total = route.size();
        for (Map.Entry<String, Integer> e : kitCount.entrySet()) {
            if (total >= MIN_STATIONS_FOR_KIT_SHARE && e.getValue() > MAX_KIT_SHARE * total + 1e-9) {
                out.add(new Finding(KIT_SHARE, null, String.format(Locale.ROOT,
                        "玩法 %s 占 %d/%d 站，超过 %.0f%%", e.getKey(), e.getValue(), total, MAX_KIT_SHARE * 100)));
            }
        }
        int required = requiredOnSite(nonBranch);
        if (onSite < required) {
            out.add(new Finding(ON_SITE_SHARE, null, String.format(Locale.ROOT,
                    "现场题 %d/%d 站，至少需要 %d 站（%.0f%%）", onSite, nonBranch, required, MIN_ON_SITE_SHARE * 100)));
        }
        return out;
    }

    /** 30% 按站数四舍五入(7–8 站的线要 2 站,10 站要 3 站,19 站里 17 个非分支站要 5 站);有题就至少 1 站。 */
    public static int requiredOnSite(int nonBranchStations) {
        if (nonBranchStations <= 0) return 0;
        return Math.max(1, (int) Math.round(MIN_ON_SITE_SHARE * nonBranchStations));
    }

    /** 该站的主玩法段:按 {@link #KIT_KEYS} 顺序取第一个 enabled 的段;都没有记为 none。 */
    public static String mainKit(JsonNode cfg) {
        if (cfg == null || !cfg.isObject()) return "none";
        for (String key : KIT_KEYS) {
            JsonNode section = cfg.get(key);
            if (section != null && section.isObject() && section.path("enabled").asBoolean(false)) return key;
        }
        return "none";
    }

    public static boolean hasOnSite(JsonNode cfg) {
        JsonNode mark = cfg == null ? null : cfg.get("onSite");
        if (mark == null || !mark.isObject()) return false;
        return ON_SITE_KINDS.contains(mark.path("kind").asText("").trim())
                && !mark.path("target").asText("").trim().isEmpty();
    }

    private static void checkHints(Station station, String kit, List<Finding> out) {
        JsonNode cfg = station.config();
        String l1 = ladderText(cfg, 1);
        String l2 = ladderText(cfg, 2);
        String answerLevel = answerLevelText(cfg);
        if ("compass".equals(kit) && l1 != null && DIGIT.matcher(l1).find()) {
            out.add(new Finding(COMPASS_L1_DIGITS, station.templateId(),
                    label(station) + " 罗盘第一级提示出现了数字：" + l1));
        }
        List<String> answers = answerTokens(cfg, kit);
        if (NO_ANSWER_KITS.contains(kit)) {
            // 只查罗盘 L1(上面)与答错回复(下面);答案级在这些玩法里只是操作说明
        } else if (levelType(cfg, 2).equalsIgnoreCase("ANSWER")) {
            // 「TEXT / ANSWER / SKIP」式阶梯:第二级本身就是答案(c2-P1-3 的 43 站)
            out.add(new Finding(L2_REVEALS_ANSWER, station.templateId(), label(station) + " 第二级提示就是答案级"));
        } else if (l2 != null) {
            String n2 = normalize(l2);
            String na = answerLevel == null ? "" : normalize(ANSWER_PREFIX.matcher(answerLevel.trim()).replaceFirst(""));
            String hit = firstHit(l2, answers, kit);
            if (hit != null) {
                out.add(new Finding(L2_REVEALS_ANSWER, station.templateId(),
                        label(station) + " 第二级提示带出了答案「" + hit + "」"));
            } else if (!na.isEmpty() && (n2.equals(na) || (na.length() >= 6 && n2.contains(na)))) {
                out.add(new Finding(L2_REVEALS_ANSWER, station.templateId(),
                        label(station) + " 第二级提示与答案级提示相同"));
            }
        }
        String fail = cfg == null ? "" : cfg.path("outcomeRules").path("fail").path("reply").asText("");
        if (!fail.isEmpty()) {
            String hit = firstHit(fail, answers, kit);
            if (hit != null) {
                out.add(new Finding(FAIL_REPLY_REVEALS_ANSWER, station.templateId(),
                        label(station) + " 答错回复带出了答案「" + hit + "」"));
            }
        }
    }

    /** 文本型答案的原文(去掉过短的):qa 正确项 / 打字答案、逐字猜词、限时打字、估数、猜图正确项、调音台那一轨。 */
    static List<String> answerTokens(JsonNode cfg, String kit) {
        List<String> tokens = new ArrayList<>();
        if (cfg == null) return tokens;
        JsonNode s = cfg.path(kit);
        switch (kit) {
            case "qa" -> {
                if ("TYPE".equalsIgnoreCase(s.path("mode").asText(""))) {
                    for (String one : ANSWER_SPLIT.split(s.path("answerText").asText(""))) tokens.add(one.trim());
                } else {
                    for (JsonNode option : s.path("options")) {
                        if (option.path("correct").asBoolean(false)) tokens.add(option.path("label").asText("").trim());
                    }
                }
            }
            case "hangman" -> tokens.add(s.path("answer").asText("").trim());
            case "typeIn" -> tokens.add(s.path("target").asText("").trim());
            case "estimate" -> {
                if (s.path("answer").isNumber()) tokens.add(plainNumber(s.path("answer").asDouble()));
            }
            case "pricePair" -> {
                for (JsonNode item : s.path("items")) {
                    if (item.path("correct").asBoolean(false)) tokens.add(item.path("name").asText("").trim());
                }
            }
            case "mixer" -> {
                String answer = s.path("answer").asText("");
                for (JsonNode track : s.path("tracks")) {
                    if (answer.equals(track.path("id").asText(""))) tokens.add(track.path("label").asText("").trim());
                }
            }
            default -> {
            }
        }
        tokens.removeIf(String::isEmpty);
        return tokens;
    }

    /**
     * 文本里是否出现某个答案。数字答案按整数边界比(提示里「第 2 行第 3 列」不算带出 7);
     * 文字答案至少 2 字才比(单字答案在提示里太容易撞车,宁可放过)。
     */
    private static String firstHit(String text, List<String> answers, String kit) {
        String plain = normalize(text);
        for (String answer : answers) {
            String a = normalize(answer);
            if (a.isEmpty()) continue;
            if (a.matches("-?\\d+(\\.\\d+)?")) {
                Matcher m = Pattern.compile("(?<![0-9.])" + Pattern.quote(a) + "(?![0-9])").matcher(text);
                if (m.find()) return answer;
                continue;
            }
            if (a.codePointCount(0, a.length()) < 2) continue;
            if (plain.contains(a)) return answer;
        }
        return null;
    }

    private static String ladderText(JsonNode cfg, int level) {
        if (cfg == null) return null;
        for (JsonNode h : cfg.path("hintLadder")) {
            if (h.path("level").asInt(-1) == level && "TEXT".equalsIgnoreCase(h.path("type").asText("TEXT"))) {
                return h.path("payload").asText(null);
            }
        }
        return null;
    }

    private static String levelType(JsonNode cfg, int level) {
        if (cfg == null) return "";
        for (JsonNode h : cfg.path("hintLadder")) {
            if (h.path("level").asInt(-1) == level) return h.path("type").asText("TEXT");
        }
        return "";
    }

    private static String answerLevelText(JsonNode cfg) {
        if (cfg == null) return null;
        for (JsonNode h : cfg.path("hintLadder")) {
            if ("ANSWER".equalsIgnoreCase(h.path("type").asText(""))) return h.path("payload").asText(null);
        }
        return null;
    }

    private static String normalize(String text) {
        return text == null ? "" : NOISE.matcher(text).replaceAll("").toLowerCase(Locale.ROOT);
    }

    private static String plainNumber(double value) {
        return value == Math.rint(value) ? String.valueOf((long) value) : String.valueOf(value);
    }

    private static String label(Station station) {
        String title = station.title() == null ? "" : station.title();
        return (station.templateId() == null ? "" : "#" + station.templateId() + " ") + title;
    }
}
