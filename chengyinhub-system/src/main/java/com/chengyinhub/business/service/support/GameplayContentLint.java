package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * r17-L18 玩法内容发布 lint(只提示,不拦发布)。来源:cloud-2 玩法评审 P0-1 / P2-2 / P2-3 / P2-4,
 * G2 解谜对标 #9(教学站)。输入是一条路线按站序排好的高级玩法配置,纯函数,不碰库。
 *
 * <ul>
 *   <li>{@link #CODE_FAIL_REPLY_LEAK}:选项题的判错回复 / 错选项反馈里出现正确项文字(前 4 个字),
 *       打字题的判错回复里出现答案原文 —— 答错一次就拿到答案,比要提示还便宜。</li>
 *   <li>{@link #CODE_ALL_OPTIONS_CORRECT}:判对错的选项题每个选项都标了对 —— 应改成 {@code judge:false}
 *       (不判断对错,记录选择、不进解谜分)。</li>
 *   <li>{@link #CODE_POOL_THIN}:逐字猜词 / 打字题字符池不到答案长度的 2 倍,剩下的字一眼就能拼出来。</li>
 *   <li>{@link #CODE_PHOTO_CHECK_IN}:路线里超过一半的拍照站没写 {@code requirement},拍照只是打卡。</li>
 *   <li>{@link #CODE_TEACH_ROW}:某种多项玩法(排序 / 分类 / 连线)在路线里第一次出现就有 5 项以上,
 *       没有一道 2–3 项的教学站。</li>
 * </ul>
 *
 * <p>只读冻结前的作者配置;一个站坏了跳过这一站,不影响其它站,也不抛错。
 */
public final class GameplayContentLint {

    public static final String CODE_FAIL_REPLY_LEAK = "GAMEPLAY_FAIL_REPLY_LEAKS_ANSWER";
    public static final String CODE_ALL_OPTIONS_CORRECT = "GAMEPLAY_QA_ALL_OPTIONS_CORRECT";
    public static final String CODE_POOL_THIN = "GAMEPLAY_LETTER_POOL_THIN";
    public static final String CODE_PHOTO_CHECK_IN = "GAMEPLAY_PHOTO_ONLY_CHECK_IN";
    public static final String CODE_TEACH_ROW = "GAMEPLAY_NO_TEACH_ROW";
    /** lint 自身出错(没检查完)。单独一个码,不冒充任何一条内容问题。 */
    public static final String CODE_LINT_UNAVAILABLE = "GAMEPLAY_LINT_UNAVAILABLE";

    /** 正确项取前几个字去比对(cloud-2 P0-1 的口径)。 */
    static final int LEAK_PREFIX = 4;
    /** 第一次出现就超过这个项数,算缺教学站。 */
    static final int TEACH_ROW_MAX_ITEMS = 4;

    private GameplayContentLint() {
    }

    /** 一站:节点 id(定位用,可空)+ 该站模板的高级玩法配置根。 */
    public static final class Station {
        final Long nodeId;
        final JsonNode root;

        public Station(Long nodeId, JsonNode root) {
            this.nodeId = nodeId;
            this.root = root;
        }
    }

    /** 一条提示。field 是作者配置里的 JSON 路径。 */
    public static final class Finding {
        public final String code;
        public final Long nodeId;
        public final String field;
        public final String message;

        Finding(String code, Long nodeId, String field, String message) {
            this.code = code;
            this.nodeId = nodeId;
            this.field = field;
            this.message = message;
        }

        @Override
        public String toString() {
            return code + "@" + nodeId + ":" + message;
        }
    }

    public static List<Finding> lint(List<Station> stations) {
        if (stations == null || stations.isEmpty()) return Collections.emptyList();
        List<Finding> out = new ArrayList<>();
        Set<String> seenKits = new HashSet<>();
        int photos = 0;
        int bareChecks = 0;
        for (Station station : stations) {
            if (station == null || station.root == null || !station.root.isObject()) continue;
            JsonNode root = station.root;
            try {
                leak(out, station.nodeId, root);
                allCorrect(out, station.nodeId, root);
                pool(out, station.nodeId, root);
                teachRow(out, station.nodeId, root, seenKits);
                JsonNode photo = root.path("photoCheck");
                if (enabled(photo)) {
                    photos++;
                    if (photo.path("requirement").asText("").trim().isEmpty()) bareChecks++;
                }
            } catch (RuntimeException unreadable) {
                // 一站形状不对由块配置校验报 error,这里只跳过
            }
        }
        if (photos >= 2 && bareChecks * 2 > photos) {
            out.add(new Finding(CODE_PHOTO_CHECK_IN, null, "nodes[].template.advancedConfigJson.photoCheck.requirement",
                    photos + " 个拍照站里有 " + bareChecks + " 个没写要拍到什么(requirement),拍照只是打卡。"
                            + "可以改成「拍到门匾上缺的那个字」这类要找的东西"));
        }
        return out;
    }

    private static void leak(List<Finding> out, Long nodeId, JsonNode root) {
        JsonNode qa = root.path("qa");
        if (!enabled(qa)) return;
        String failReply = root.path("outcomeRules").path("fail").path("reply").asText("");
        String mode = qa.path("mode").asText("");
        if ("PICK".equals(mode) && qa.path("judge").asBoolean(true)) {
            List<String> keys = new ArrayList<>();
            for (JsonNode option : qa.path("options")) {
                if (option.path("correct").asBoolean(false)) {
                    String key = leakKey(option.path("label").asText(""));
                    if (key != null) keys.add(key);
                }
            }
            // 全对的题另有一条提示;这里只看「有对有错」的题
            boolean anyWrong = false;
            for (JsonNode option : qa.path("options")) if (!option.path("correct").asBoolean(false)) anyWrong = true;
            if (keys.isEmpty() || !anyWrong) return;
            String hit = firstContained(keys, failReply);
            if (hit != null) {
                out.add(new Finding(CODE_FAIL_REPLY_LEAK, nodeId, "outcomeRules.fail.reply",
                        "判错回复里出现了正确选项「" + hit + "」,答错一次就拿到答案"));
            }
            for (JsonNode option : qa.path("options")) {
                if (option.path("correct").asBoolean(false)) continue;
                String fbHit = firstContained(keys, option.path("fb").asText(""));
                if (fbHit != null) {
                    out.add(new Finding(CODE_FAIL_REPLY_LEAK, nodeId, "qa.options[id=" + option.path("id").asText("") + "].fb",
                            "错选项的反馈里出现了正确选项「" + fbHit + "」"));
                }
            }
        } else if ("TYPE".equals(mode)) {
            for (String candidate : AnswerNormalizer.split(qa.path("answerText").asText(""))) {
                String key = AnswerNormalizer.normalize(candidate);
                if (key.length() >= 2 && AnswerNormalizer.normalize(failReply).contains(key)) {
                    out.add(new Finding(CODE_FAIL_REPLY_LEAK, nodeId, "outcomeRules.fail.reply",
                            "判错回复里写出了答案「" + candidate + "」"));
                    return;
                }
            }
        }
    }

    private static void allCorrect(List<Finding> out, Long nodeId, JsonNode root) {
        JsonNode qa = root.path("qa");
        if (!enabled(qa) || !"PICK".equals(qa.path("mode").asText("")) || !qa.path("judge").asBoolean(true)) return;
        int total = 0;
        int correct = 0;
        for (JsonNode option : qa.path("options")) {
            total++;
            if (option.path("correct").asBoolean(false)) correct++;
        }
        if (total >= 2 && correct == total) {
            out.add(new Finding(CODE_ALL_OPTIONS_CORRECT, nodeId, "qa.judge",
                    "每个选项都标了对,选什么都满分。心情题请关掉「判断对错」(judge:false),只记录选择"));
        }
    }

    private static void pool(List<Finding> out, Long nodeId, JsonNode root) {
        JsonNode hangman = root.path("hangman");
        if (enabled(hangman) && "pool".equals(hangman.path("inputMode").asText(""))) {
            int answer = blanks(hangman);
            int size = hangman.path("pool").size();
            if (answer > 0 && size < answer * 2) {
                out.add(new Finding(CODE_POOL_THIN, nodeId, "hangman.pool",
                        "字符池 " + size + " 个字、答案 " + answer + " 个字:池子至少要答案的 2 倍,"
                                + "补几个形近 / 义近的干扰字(到/抵、安/好)"));
            }
        }
        JsonNode qa = root.path("qa");
        if (enabled(qa) && "TYPE".equals(qa.path("mode").asText("")) && qa.path("letterPool").isArray()
                && qa.path("letterPool").size() > 0) {
            List<String> answers = AnswerNormalizer.split(qa.path("answerText").asText(""));
            int answer = answers.isEmpty() ? 0 : answers.get(0).codePointCount(0, answers.get(0).length());
            int size = qa.path("letterPool").size();
            if (answer > 0 && size < answer * 2) {
                out.add(new Finding(CODE_POOL_THIN, nodeId, "qa.letterPool",
                        "字符池 " + size + " 个字、答案 " + answer + " 个字:池子至少要答案的 2 倍"));
            }
        }
    }

    private static void teachRow(List<Finding> out, Long nodeId, JsonNode root, Set<String> seenKits) {
        String[][] kits = {{"sort", "items", "排序"}, {"classify", "items", "分类"}, {"match", "left", "连线"}};
        for (String[] kit : kits) {
            JsonNode section = root.path(kit[0]);
            if (!enabled(section)) continue;
            if (!seenKits.add(kit[0])) continue;
            int items = section.path(kit[1]).size();
            if (items > TEACH_ROW_MAX_ITEMS) {
                out.add(new Finding(CODE_TEACH_ROW, nodeId, kit[0] + "." + kit[1],
                        "这条路线第一次出现" + kit[2] + "就有 " + items + " 项。先放一道 2–3 项的同款小题当教学站,"
                                + "再上这一道,就不用写操作说明"));
            }
        }
    }

    /** 答案格里要玩家填的格数(format 里 "_" 的个数;没写 format 就按答案字数)。 */
    private static int blanks(JsonNode hangman) {
        JsonNode format = hangman.path("format");
        if (format.isArray() && format.size() > 0) {
            int n = 0;
            for (JsonNode cell : format) if ("_".equals(cell.asText(""))) n++;
            return n;
        }
        String answer = hangman.path("answer").asText("");
        return answer.codePointCount(0, answer.length());
    }

    /** 正确项的比对键:归一后取前 {@link #LEAK_PREFIX} 个字;不到 2 个字的(「是」「A」)不比,误报太多。 */
    static String leakKey(String label) {
        String key = AnswerNormalizer.normalize(label);
        if (key.codePointCount(0, key.length()) < 2) return null;
        int end = key.offsetByCodePoints(0, Math.min(LEAK_PREFIX, key.codePointCount(0, key.length())));
        return key.substring(0, end);
    }

    private static String firstContained(List<String> keys, String text) {
        if (text == null || text.isEmpty()) return null;
        String hay = AnswerNormalizer.normalize(text);
        for (String key : keys) if (hay.contains(key)) return key;
        return null;
    }

    private static boolean enabled(JsonNode section) {
        return section != null && section.isObject() && section.path("enabled").asBoolean(false);
    }
}
