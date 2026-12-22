package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * r17 #18 推理 kit 家族(G2 报告 §5 kit A/B/C):卷宗 casebook、证言 testimony、街道序列 streetSeq。
 *
 * <p>三段共用一条底线:答案只在冻结配置里,判定只在服务端,状态只在会话 state_json 里(不建表)。
 * <ul>
 * <li><b>casebook</b>:前几站发「词卡」(人 / 物 / 地 / 时 / 因),卷宗站是 1–3 句带空的句子,玩家把卡填进空里。
 *     卡带 {@code fromNode} 时,只有本人(或本队)已完成那一站才算拿到;没拿到的卡以「?」卡下发:
 *     只给种类与作者写的传闻,不给字。答对的句子锁成「永久铅字」;答错且只错 ≤closeWithin 处时回「差一点」
 *     (只回一个布尔,不回哪一处)。confirmInSets=N 时是 Obra Dinn 口径:一次交多句,至少 N 句同时对才锁。</li>
 * <li><b>testimony</b>:证人 2–8 句证言。「追问」不判定、不限次,服务端回追问台词并解锁隐藏证言;
 *     「出示」= 一句证言 × 一件证据,命中作者配置的任一组合即过。出示错扣一格可信度,
 *     归零只重启这段证言(可信度回满、追问记录保留),<b>从不让这一站失败</b>,也不扣路线血量。</li>
 * <li><b>streetSeq</b>:答案是从现场读出的一串方向(heading,4 / 8 向)或地标图标(tap)。开局由服务端
 *     随机挑一版(variant,存在 state),只下发那一版的图;方向模式交原始方位角,服务端按 tolerance 复核;
 *     传感器坏了可退回点选(sensorFallback=tap)。整串全对才过,可选 closeWithin 只回「差一点」。</li>
 * </ul>
 * 与客户端(小程序 pages/playkit/components/playkit-casebook|testimony|streetseq、iOS DeductionKits.swift)同名同形。
 */
public final class DeductionKits {

    public static final String CASEBOOK = "casebook";
    public static final String TESTIMONY = "testimony";
    public static final String STREET = "streetSeq";
    public static final List<String> SECTIONS = Collections.unmodifiableList(Arrays.asList(CASEBOOK, TESTIMONY, STREET));

    /** 词卡种类:人 / 物 / 地 / 时 / 因。客户端按种类上色。 */
    public static final Set<String> KINDS = Collections.unmodifiableSet(new LinkedHashSet<>(Arrays.asList(
            "person", "object", "place", "time", "motive")));
    /** 方向 → 方位角(度,正北 0 顺时针)。4 向只认 N/E/S/W。 */
    static final Map<String, Integer> HEADINGS;
    static {
        Map<String, Integer> h = new LinkedHashMap<>();
        String[] names = {"N", "NE", "E", "SE", "S", "SW", "W", "NW"};
        for (int i = 0; i < names.length; i++) h.put(names[i], i * 45);
        HEADINGS = Collections.unmodifiableMap(h);
    }
    static final Set<String> FOUR_WAY = Collections.unmodifiableSet(new LinkedHashSet<>(Arrays.asList("N", "E", "S", "W")));

    public static final String CLOSE_REPLY = "差一点：最多 %d 处不对";
    public static final String TESTIMONY_DEFAULT_REPLY = "说不通，再想想";

    private static final Pattern ID = Pattern.compile("[A-Za-z0-9_-]{1,32}");
    private static final Pattern BLANK = Pattern.compile("\\{([A-Za-z0-9_-]{1,32})\\}");
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private DeductionKits() { }

    public static boolean enabled(JsonNode section) {
        return section != null && section.isObject() && section.path("enabled").asBoolean(false);
    }

    public static boolean anyEnabled(JsonNode root) {
        if (root == null) return false;
        for (String s : SECTIONS) if (enabled(root.get(s))) return true;
        return false;
    }

    /** 卷宗 / 证言需要「本人已完成哪些站」来判定卡和证据是否到手。 */
    public static boolean needsOwnedNodes(JsonNode root) {
        return root != null && (enabled(root.get(CASEBOOK)) || enabled(root.get(TESTIMONY)));
    }

    /** 本段卷宗词卡 / 证言证据引用的全部来源站点 id(fromNode)。 */
    public static Set<Long> sourceNodes(JsonNode root) {
        Set<Long> out = new LinkedHashSet<>();
        if (root == null) return out;
        if (enabled(root.get(CASEBOOK))) for (JsonNode c : root.path(CASEBOOK).path("chips")) addSource(out, c);
        if (enabled(root.get(TESTIMONY))) for (JsonNode e : root.path(TESTIMONY).path("evidence")) addSource(out, e);
        return out;
    }

    private static void addSource(Set<Long> out, JsonNode row) {
        long id = row.path("fromNode").asLong(0);
        if (id > 0) out.add(id);
    }

    /**
     * r17 L14 round-2 兜底:来源站点不属于本主题(复制 / 采用后旧 id 没换过来、站点被删)时,那张卡 / 那件证据
     * 永远不可能「到手」,卷宗与证言就被卡死。这类悬空来源一律按已到手处理(与没写 fromNode 同口径)。
     * {@code inTopic} 回答某个站点 id 是否属于本局主题;读失败时调用方应按「属于」处理(宁可不放,不误放)。
     */
    public static Set<Long> withDanglingSources(Set<Long> owned, JsonNode root, java.util.function.Predicate<Long> inTopic) {
        Set<Long> out = new HashSet<>(owned == null ? Collections.<Long>emptySet() : owned);
        for (Long id : sourceNodes(root)) if (!out.contains(id) && inTopic != null && !inTopic.test(id)) out.add(id);
        return out;
    }

    /**
     * 复制主题 / 重建模板节点时改写卷宗词卡与证言证据的 fromNode:映射里有就换成新 id;
     * 映射里没有(来源站没跟着复制过来)就去掉 fromNode —— 这张卡 / 这件证据从开局就到手,不留一张永远拿不到的卡。
     * 返回是否改动。
     */
    public static boolean remapSourceNodes(JsonNode root, Map<Long, Long> nodeMap) {
        if (root == null || !root.isObject()) return false;
        boolean touched = false;
        touched |= remapRows(root.path(CASEBOOK).path("chips"), nodeMap);
        touched |= remapRows(root.path(TESTIMONY).path("evidence"), nodeMap);
        return touched;
    }

    private static boolean remapRows(JsonNode rows, Map<Long, Long> nodeMap) {
        boolean touched = false;
        if (!rows.isArray()) return false;
        for (JsonNode row : rows) {
            if (!row.isObject() || !row.has("fromNode")) continue;
            long old = row.path("fromNode").asLong(0);
            Long target = old > 0 && nodeMap != null ? nodeMap.get(old) : null;
            if (target != null && target > 0) ((ObjectNode) row).put("fromNode", target.longValue());
            else ((ObjectNode) row).remove("fromNode");
            touched = true;
        }
        return touched;
    }

    /**
     * 卷宗的判定结果(扣血 / 成败事实口径):整份卷宗定稿才算 TRUE;本次交的句子有错算 FALSE(与其它判定型 kit 同口径);
     * 交对了一句但还有别的句子没定稿 → null(不写成败、不扣血),免得「一句对」就把整站记成过。
     */
    public static Boolean casebookOutcome(JsonNode st) {
        if (st == null) return null;
        if (st.path("finished").asBoolean(false)) return Boolean.valueOf(st.path("passed").asBoolean(false));
        JsonNode last = st.path("lastCorrect");
        if (!last.isBoolean()) return null;
        return last.asBoolean() ? null : Boolean.FALSE;
    }

    /** 证言默认「证人退场」门槛:可信度归零这么多次、且手里没有任何能戳穿的证据时收摊。作者可用 giveUpAfter 改(1–9)。 */
    public static final int TESTIMONY_GIVE_UP_AFTER = 2;
    public static final String TESTIMONY_WITHDRAW_REPLY = "证人不肯再开口了，先去别处找找线索";

    // ===================================================================== 校验

    public static void validate(JsonNode root) {
        if (root == null) return;
        validateCasebook(root.get(CASEBOOK));
        validateTestimony(root.get(TESTIMONY));
        validateStreet(root.get(STREET));
    }

    public static void validateCasebook(JsonNode cfg) {
        if (!enabled(cfg)) return;
        optionalText(cfg, "title", 40, "卷宗标题不能超过 40 字");
        JsonNode chips = cfg.get("chips");
        if (chips == null || !chips.isArray() || chips.size() < 2 || chips.size() > 24)
            throw new IllegalArgumentException("卷宗词卡须为 2 至 24 张");
        Map<String, String> kindOf = new HashMap<>();
        for (JsonNode chip : chips) {
            String id = id(chip, "卷宗词卡标识不正确");
            if (kindOf.containsKey(id)) throw new IllegalArgumentException("卷宗词卡标识不能重复");
            requiredText(chip, "label", 10, "卷宗词卡文字不能为空", "卷宗词卡文字不能超过 10 字");
            String kind = chip.path("kind").asText("");
            if (!KINDS.contains(kind)) throw new IllegalArgumentException("卷宗词卡种类须为 人物/物件/地点/时间/动机");
            fromNode(chip, "卷宗词卡来源站点不正确");
            optionalText(chip, "rumor", 40, "卷宗词卡传闻不能超过 40 字");
            kindOf.put(id, kind);
        }
        JsonNode panels = cfg.get("panels");
        if (panels == null || !panels.isArray() || panels.isEmpty() || panels.size() > 3)
            throw new IllegalArgumentException("卷宗句子须为 1 至 3 句");
        Set<String> panelIds = new HashSet<>();
        for (JsonNode panel : panels) {
            String pid = id(panel, "卷宗句子标识不正确");
            if (!panelIds.add(pid)) throw new IllegalArgumentException("卷宗句子标识不能重复");
            requiredText(panel, "text", 80, "卷宗句子不能为空", "卷宗句子不能超过 80 字");
            JsonNode blanks = panel.get("blanks");
            if (blanks == null || !blanks.isArray() || blanks.isEmpty() || blanks.size() > 6)
                throw new IllegalArgumentException("卷宗每句须有 1 至 6 个空");
            Map<String, Set<String>> accepts = new LinkedHashMap<>();
            for (JsonNode blank : blanks) {
                String bid = id(blank, "卷宗空格标识不正确");
                if (accepts.containsKey(bid)) throw new IllegalArgumentException("卷宗空格标识不能重复");
                Set<String> kinds = new HashSet<>();
                for (JsonNode k : blank.path("accepts")) {
                    if (!KINDS.contains(k.asText(""))) throw new IllegalArgumentException("卷宗空格可填种类不正确");
                    kinds.add(k.asText());
                }
                accepts.put(bid, kinds);
            }
            List<String> inText = new ArrayList<>();
            java.util.regex.Matcher m = BLANK.matcher(panel.path("text").asText(""));
            while (m.find()) inText.add(m.group(1));
            if (inText.size() != accepts.size() || !new HashSet<>(inText).equals(accepts.keySet()))
                throw new IllegalArgumentException("卷宗句子里的空要与空格表一一对应");
            validateFill(panel.get("answer"), accepts, kindOf, "卷宗句子答案须把每个空都填上已有的词卡");
            JsonNode alts = panel.get("alt");
            if (alts != null && !alts.isNull()) {
                if (!alts.isArray() || alts.size() > 3) throw new IllegalArgumentException("卷宗备选答案最多 3 组");
                for (JsonNode alt : alts) validateFill(alt, accepts, kindOf, "卷宗备选答案须把每个空都填上已有的词卡");
            }
        }
        intRange(cfg, "closeWithin", 0, 3, "卷宗「差一点」的处数须为 0 至 3");
        JsonNode sets = cfg.get("confirmInSets");
        if (sets != null && !sets.isNull()) {
            int n = sets.asInt(-1);
            if (!sets.isIntegralNumber() || (n != 0 && (n < 2 || n > panels.size())))
                throw new IllegalArgumentException("卷宗成组确认须为 0,或 2 至句子数");
        }
        common(cfg, "卷宗");
    }

    private static void validateFill(JsonNode fill, Map<String, Set<String>> accepts, Map<String, String> kindOf, String message) {
        if (fill == null || !fill.isObject() || fill.size() != accepts.size()) throw new IllegalArgumentException(message);
        Set<String> used = new HashSet<>();
        for (Map.Entry<String, Set<String>> blank : accepts.entrySet()) {
            String chip = fill.path(blank.getKey()).asText("");
            // 判定端「同一句里一张卡只能用一次」:答案若重复用卡,这一句永远交不对
            if (!chip.isEmpty() && !used.add(chip)) throw new IllegalArgumentException("卷宗同一句的答案里一张卡只能用一次");
            String kind = kindOf.get(chip);
            if (kind == null) throw new IllegalArgumentException(message);
            if (!blank.getValue().isEmpty() && !blank.getValue().contains(kind))
                throw new IllegalArgumentException("卷宗答案里的词卡种类与空格不符");
        }
    }

    public static void validateTestimony(JsonNode cfg) {
        if (!enabled(cfg)) return;
        JsonNode speaker = cfg.path("speaker");
        if (!speaker.isObject()) throw new IllegalArgumentException("证言须写证人");
        requiredText(speaker, "name", 12, "证人名字不能为空", "证人名字不能超过 12 字");
        optionalMedia(speaker, "avatar", "证人头像必须是 https 链接或站内路径");
        JsonNode statements = cfg.get("statements");
        if (statements == null || !statements.isArray() || statements.size() < 2 || statements.size() > 8)
            throw new IllegalArgumentException("证言须为 2 至 8 句");
        Set<String> ids = new HashSet<>();
        Set<String> hidden = new HashSet<>();
        for (JsonNode s : statements) {
            String id = id(s, "证言标识不正确");
            if (!ids.add(id)) throw new IllegalArgumentException("证言标识不能重复");
            requiredText(s, "text", 60, "证言不能为空", "证言不能超过 60 字");
            optionalText(s, "press", 80, "追问台词不能超过 80 字");
            if (s.path("hidden").asBoolean(false)) hidden.add(id);
        }
        if (statements.size() - hidden.size() < 2) throw new IllegalArgumentException("证言开局至少要有 2 句可见");
        Set<String> unlocked = new HashSet<>();
        for (JsonNode s : statements) for (JsonNode u : s.path("unlocks")) {
            if (!hidden.contains(u.asText(""))) throw new IllegalArgumentException("追问只能解锁隐藏证言");
            unlocked.add(u.asText());
        }
        if (!unlocked.containsAll(hidden)) throw new IllegalArgumentException("每句隐藏证言都要能被追问解锁");
        JsonNode evidence = cfg.get("evidence");
        if (evidence == null || !evidence.isArray() || evidence.isEmpty() || evidence.size() > 12)
            throw new IllegalArgumentException("证据须为 1 至 12 件");
        Set<String> evIds = new HashSet<>();
        for (JsonNode e : evidence) {
            String id = id(e, "证据标识不正确");
            if (!evIds.add(id)) throw new IllegalArgumentException("证据标识不能重复");
            requiredText(e, "label", 10, "证据名不能为空", "证据名不能超过 10 字");
            fromNode(e, "证据来源站点不正确");
            optionalText(e, "rumor", 40, "证据传闻不能超过 40 字");
        }
        JsonNode accept = cfg.get("accept");
        if (accept == null || !accept.isArray() || accept.isEmpty() || accept.size() > 6)
            throw new IllegalArgumentException("证言须配 1 至 6 组「证言 × 证据」正解");
        for (JsonNode pair : accept) {
            if (!ids.contains(pair.path("statement").asText("")) || !evIds.contains(pair.path("evidence").asText("")))
                throw new IllegalArgumentException("证言正解须指向已有的证言与证据");
        }
        JsonNode special = cfg.get("specialReplies");
        if (special != null && !special.isNull()) {
            if (!special.isArray() || special.size() > 12) throw new IllegalArgumentException("证言专属回复最多 12 条");
            for (JsonNode row : special) {
                if (!ids.contains(row.path("statement").asText("")) || !evIds.contains(row.path("evidence").asText("")))
                    throw new IllegalArgumentException("证言专属回复须指向已有的证言与证据");
                requiredText(row, "reply", 60, "证言专属回复不能为空", "证言专属回复不能超过 60 字");
            }
        }
        intRange(cfg, "credibility", 1, 5, "可信度须为 1 至 5");
        intRange(cfg, "giveUpAfter", 1, 9, "证人退场次数须为 1 至 9");
        optionalText(cfg, "wrongReply", 60, "证言答错回复不能超过 60 字");
        intRange(cfg, "xp", 0, 1000, "证言奖励分须为 0 至 1000");
        intRange(cfg, "mistakeCooldownSec", 0, 15, "证言答错冷却须为 0 至 15 秒");
    }

    public static void validateStreet(JsonNode cfg) {
        if (!enabled(cfg)) return;
        String mode = cfg.path("mode").asText("heading");
        if (!"heading".equals(mode) && !"tap".equals(mode)) throw new IllegalArgumentException("街道序列模式须为 方向 或 点选");
        optionalText(cfg, "prompt", 40, "街道序列题面不能超过 40 字");
        Set<String> allowed = new HashSet<>();
        if ("heading".equals(mode)) {
            int dirs = cfg.path("directions").asInt(4);
            if (dirs != 4 && dirs != 8) throw new IllegalArgumentException("街道序列方向须为 4 向或 8 向");
            allowed.addAll(dirs == 4 ? FOUR_WAY : HEADINGS.keySet());
            intRange(cfg, "tolerance", 10, 45, "街道序列方向容差须为 10 至 45 度");
            intRange(cfg, "holdSeconds", 0, 3, "街道序列每个方向停留须为 0 至 3 秒");
            String fallback = cfg.path("sensorFallback").asText("tap");
            if (!"tap".equals(fallback) && !"none".equals(fallback)) throw new IllegalArgumentException("街道序列传感器兜底须为 tap 或 none");
        } else {
            JsonNode icons = cfg.get("icons");
            if (icons == null || !icons.isArray() || icons.size() < 2 || icons.size() > 9)
                throw new IllegalArgumentException("街道序列地标须为 2 至 9 个");
            for (JsonNode icon : icons) {
                String id = id(icon, "街道序列地标标识不正确");
                if (!allowed.add(id)) throw new IllegalArgumentException("街道序列地标标识不能重复");
                requiredText(icon, "label", 6, "街道序列地标名不能为空", "街道序列地标名不能超过 6 字");
                optionalMedia(icon, "img", "街道序列地标图必须是 https 链接或站内路径");
            }
        }
        JsonNode variants = cfg.get("variants");
        if (variants == null || !variants.isArray() || variants.isEmpty() || variants.size() > 3)
            throw new IllegalArgumentException("街道序列须有 1 至 3 版题");
        Set<String> vids = new HashSet<>();
        for (JsonNode v : variants) {
            if (!vids.add(id(v, "街道序列版本标识不正确"))) throw new IllegalArgumentException("街道序列版本标识不能重复");
            JsonNode pic = v.get("pictogram");
            if (pic == null || pic.asText("").trim().isEmpty()) throw new IllegalArgumentException("街道序列每版都要一张图");
            optionalMedia(v, "pictogram", "街道序列图必须是 https 链接或站内路径");
            JsonNode answer = v.get("answer");
            if (answer == null || !answer.isArray() || answer.size() < 2 || answer.size() > 8)
                throw new IllegalArgumentException("街道序列答案须为 2 至 8 步");
            for (JsonNode step : answer) {
                if (!allowed.contains(step.asText(""))) throw new IllegalArgumentException("街道序列答案里有不认识的方向或地标");
            }
        }
        intRange(cfg, "closeWithin", 0, 2, "街道序列「差一点」的处数须为 0 至 2");
        common(cfg, "街道序列");
    }

    private static void common(JsonNode cfg, String label) {
        intRange(cfg, "maxTries", 0, 20, label + "可以试几次须为 0 至 20，0 表示不限");
        intRange(cfg, "mistakeCooldownSec", 0, 15, label + "答错冷却须为 0 至 15 秒");
        intRange(cfg, "xp", 0, 1000, label + "奖励分须为 0 至 1000");
    }

    // ===================================================================== 公开投影(模板详情 / 预览)

    /**
     * 只给题面:卷宗的 answer / alt / decoy,证言的 accept / specialReplies / wrongReply / 隐藏证言 / 追问台词,
     * 街道序列的 variants(图与答案)一个都不给。带来源站点的卡与证据也不给字(到手前是「?」卡)。
     */
    public static void copyPublic(ObjectNode target, JsonNode root) {
        JsonNode cb = root.path(CASEBOOK);
        if (enabled(cb)) {
            ObjectNode v = target.putObject(CASEBOOK).put("enabled", true);
            putText(v, "title", cb);
            ArrayNode chips = v.putArray("chips");
            for (JsonNode c : cb.path("chips")) chips.add(publicChip(c, !c.hasNonNull("fromNode")));
            ArrayNode panels = v.putArray("panels");
            for (JsonNode p : cb.path("panels")) panels.add(publicPanel(p));
            numbers(v, cb, "closeWithin", "confirmInSets", "maxTries", "mistakeCooldownSec", "xp");
        }
        JsonNode ts = root.path(TESTIMONY);
        if (enabled(ts)) {
            ObjectNode v = target.putObject(TESTIMONY).put("enabled", true);
            v.set("speaker", publicSpeaker(ts.path("speaker")));
            ArrayNode statements = v.putArray("statements");
            for (JsonNode s : ts.path("statements")) {
                if (s.path("hidden").asBoolean(false)) continue;
                statements.addObject().put("id", s.path("id").asText("")).put("text", s.path("text").asText(""));
            }
            ArrayNode evidence = v.putArray("evidence");
            for (JsonNode e : ts.path("evidence")) evidence.add(publicChip(e, !e.hasNonNull("fromNode")));
            v.put("credibility", credibilityMax(ts));
            numbers(v, ts, "mistakeCooldownSec", "xp");
        }
        JsonNode st = root.path(STREET);
        if (enabled(st)) {
            ObjectNode v = target.putObject(STREET).put("enabled", true);
            streetFrame(v, st);
            v.put("variantCount", st.path("variants").size());
            numbers(v, st, "maxTries", "mistakeCooldownSec", "xp");
        }
    }

    // ===================================================================== 运行期视图

    /** 卷宗本局视图:到手的卡给字,没到手的给「?」卡;锁住的句子带玩家当时填对的卡。 */
    public static Map<String, Object> casebookView(JsonNode cfg, JsonNode st, Set<Long> owned) {
        ObjectNode v = MAPPER.createObjectNode();
        putText(v, "title", cfg);
        ArrayNode chips = v.putArray("chips");
        for (JsonNode c : cfg.path("chips")) chips.add(publicChip(c, owns(c, owned)));
        ArrayNode panels = v.putArray("panels");
        for (JsonNode p : cfg.path("panels")) {
            ObjectNode row = publicPanel(p);
            JsonNode ps = st.path("panels").path(p.path("id").asText(""));
            boolean locked = ps.path("locked").asBoolean(false);
            row.put("locked", locked);
            if (locked && ps.path("fill").isObject()) row.set("fill", ps.path("fill").deepCopy());
            panels.add(row);
        }
        numbers(v, cfg, "closeWithin", "confirmInSets", "maxTries", "xp");
        verdict(v, cfg, st);
        v.put("lastClose", st.path("lastClose").asBoolean(false));
        ArrayNode last = v.putArray("lastPanelIds");
        for (JsonNode one : st.path("lastPanelIds")) last.add(one.asText(""));
        if (st.hasNonNull("lastFeedback")) v.put("lastFeedback", st.path("lastFeedback").asText(""));
        return MAPPER.convertValue(v, Map.class);
    }

    /** 证言本局视图:只给已可见的证言;追问台词只给本局追问过的那几句。 */
    public static Map<String, Object> testimonyView(JsonNode cfg, JsonNode st, Set<Long> owned) {
        ObjectNode v = MAPPER.createObjectNode();
        v.set("speaker", publicSpeaker(cfg.path("speaker")));
        Set<String> visible = visibleStatements(cfg, st);
        Set<String> pressed = strings(st.path("pressed"));
        ArrayNode statements = v.putArray("statements");
        for (JsonNode s : cfg.path("statements")) {
            String id = s.path("id").asText("");
            if (!visible.contains(id)) continue;
            ObjectNode row = statements.addObject().put("id", id).put("text", s.path("text").asText(""));
            row.put("pressed", pressed.contains(id));
            if (pressed.contains(id)) row.put("press", s.path("press").asText(""));
        }
        ArrayNode evidence = v.putArray("evidence");
        for (JsonNode e : cfg.path("evidence")) evidence.add(publicChip(e, owns(e, owned)));
        int max = credibilityMax(cfg);
        v.put("credibilityMax", max);
        v.put("credibility", st.path("credibility").asInt(max));
        v.put("restarts", st.path("restarts").asInt(0));
        v.put("lastRestart", st.path("lastRestart").asBoolean(false));
        v.put("attempts", st.path("attempts").asInt(0));
        v.put("finished", st.path("finished").asBoolean(false));
        v.put("passed", st.path("passed").asBoolean(false));
        v.put("withdrawn", st.path("withdrawn").asBoolean(false));
        v.put("lastCorrect", st.path("lastCorrect").asBoolean(false));
        v.put("lastStatementId", st.path("lastStatementId").asText(""));
        v.put("lastEvidenceId", st.path("lastEvidenceId").asText(""));
        v.put("xp", cfg.path("xp").asInt(0));
        if (st.hasNonNull("lastFeedback") && !st.path("passed").asBoolean(false))
            v.put("lastFeedback", st.path("lastFeedback").asText(""));
        return MAPPER.convertValue(v, Map.class);
    }

    /** 街道序列本局视图:只给开局抽到的那一版图与步数,答案一个不给。 */
    public static Map<String, Object> streetView(JsonNode cfg, JsonNode st) {
        ObjectNode v = MAPPER.createObjectNode();
        streetFrame(v, cfg);
        JsonNode variant = variant(cfg, st);
        v.put("pictogram", variant.path("pictogram").asText(""));
        v.put("length", variant.path("answer").size());
        numbers(v, cfg, "maxTries", "xp");
        verdict(v, cfg, st);
        v.put("lastClose", st.path("lastClose").asBoolean(false));
        return MAPPER.convertValue(v, Map.class);
    }

    /** 开局种子:多版题时服务端挑一版,存在会话 state 里,刷新 / 重登不变,分享答案对别的局无效。 */
    public static ObjectNode streetInitial(JsonNode cfg, AdvancedGameRandom random) {
        ObjectNode node = MAPPER.createObjectNode();
        int n = cfg.path("variants").size();
        node.put("variant", n > 1 ? random.nextInt(n) : 0);
        return node;
    }

    // ===================================================================== 判定

    /** {@code SUBMIT_CASEBOOK {panelId, fill:{blankId:chipId}}} 或 {@code {fills:{panelId:{blankId:chipId}}}}。返回答对加的 xp。 */
    public static int submitCasebook(JsonNode cfg, ObjectNode st, Map<String, Object> payload, Set<Long> owned) {
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启卷宗");
        if (st.path("finished").asBoolean(false)) throw new IllegalStateException("这一份卷宗已经合上了");
        Map<String, Object> fills = new LinkedHashMap<>();
        Object many = payload.get("fills");
        if (many instanceof Map) for (Map.Entry<?, ?> e : ((Map<?, ?>) many).entrySet()) fills.put(String.valueOf(e.getKey()), e.getValue());
        else if (payload.get("panelId") != null) fills.put(String.valueOf(payload.get("panelId")).trim(), payload.get("fill"));
        if (fills.isEmpty()) throw new IllegalArgumentException("请先把卡填进句子");
        Map<String, JsonNode> chips = byId(cfg.path("chips"));
        Map<String, JsonNode> panels = byId(cfg.path("panels"));
        ObjectNode panelState = st.with("panels");
        Map<String, Map<String, String>> checked = new LinkedHashMap<>();
        for (Map.Entry<String, Object> e : fills.entrySet()) {
            JsonNode panel = panels.get(e.getKey());
            if (panel == null) throw new IllegalArgumentException("没有这一句");
            if (panelState.path(e.getKey()).path("locked").asBoolean(false)) throw new IllegalStateException("这一句已经定稿了");
            if (!(e.getValue() instanceof Map)) throw new IllegalArgumentException("请把这一句的空都填上");
            Map<?, ?> raw = (Map<?, ?>) e.getValue();
            Map<String, String> fill = new LinkedHashMap<>();
            Set<String> used = new HashSet<>();
            for (JsonNode blank : panel.path("blanks")) {
                String bid = blank.path("id").asText("");
                Object v = raw.get(bid);
                String chipId = v == null ? "" : String.valueOf(v).trim();
                JsonNode chip = chips.get(chipId);
                if (chip == null) throw new IllegalArgumentException("请把这一句的空都填上");
                if (!owns(chip, owned)) throw new IllegalArgumentException("这张卡还没拿到");
                Set<String> accepts = strings(blank.path("accepts"));
                if (!accepts.isEmpty() && !accepts.contains(chip.path("kind").asText(""))) throw new IllegalArgumentException("这张卡放不进这个空");
                if (!used.add(chipId)) throw new IllegalArgumentException("同一句里一张卡只能用一次");
                fill.put(bid, chipId);
            }
            if (raw.size() != fill.size()) throw new IllegalArgumentException("这一句没有那个空");
            checked.put(e.getKey(), fill);
        }
        int attempts = st.path("attempts").asInt(0) + 1;
        st.put("attempts", attempts);
        List<String> correct = new ArrayList<>();
        int minWrong = Integer.MAX_VALUE;
        for (Map.Entry<String, Map<String, String>> e : checked.entrySet()) {
            int wrong = wrongCount(panels.get(e.getKey()), e.getValue());
            if (wrong == 0) correct.add(e.getKey());
            minWrong = Math.min(minWrong, wrong);
        }
        int sets = cfg.path("confirmInSets").asInt(0);
        int unlockedLeft = 0;
        for (String pid : panels.keySet()) if (!panelState.path(pid).path("locked").asBoolean(false)) unlockedLeft++;
        boolean lock = sets <= 0 ? !correct.isEmpty()
                : correct.size() >= sets || (correct.size() == checked.size() && checked.size() == unlockedLeft);
        if (lock) for (String pid : correct) {
            ObjectNode one = panelState.with(pid);
            one.put("locked", true);
            one.set("fill", MAPPER.valueToTree(checked.get(pid)));
        }
        boolean allRight = lock && correct.size() == checked.size();
        st.put("lastCorrect", allRight);
        ArrayNode last = st.putArray("lastPanelIds");
        checked.keySet().forEach(last::add);
        int within = cfg.has("closeWithin") ? cfg.path("closeWithin").asInt(2) : 2;
        boolean close = !allRight && sets <= 0 && checked.size() == 1 && within > 0 && minWrong <= within;
        st.put("lastClose", close);
        if (close) st.put("lastFeedback", String.format(CLOSE_REPLY, within)); else st.remove("lastFeedback");
        boolean all = true;
        for (String pid : panels.keySet()) all &= panelState.path(pid).path("locked").asBoolean(false);
        if (all) {
            st.put("finished", true);
            st.put("passed", true);
            return cfg.path("xp").asInt(0);
        }
        exhaust(cfg, st, attempts);
        return 0;
    }

    /** {@code PRESS_TESTIMONY {statementId}}:不判定、不计次;回追问台词并解锁隐藏证言。 */
    public static void pressTestimony(JsonNode cfg, ObjectNode st, Map<String, Object> payload) {
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启证言");
        if (st.path("passed").asBoolean(false)) throw new IllegalStateException("这段证言已经被戳穿了");
        String sid = text(payload.get("statementId"));
        if (!visibleStatements(cfg, st).contains(sid)) throw new IllegalArgumentException("没有这一句证言");
        Set<String> pressed = strings(st.path("pressed"));
        if (pressed.add(sid)) putStrings(st, "pressed", pressed);
        JsonNode statement = byId(cfg.path("statements")).get(sid);
        Set<String> unlocked = strings(st.path("unlocked"));
        for (JsonNode u : statement.path("unlocks")) unlocked.add(u.asText(""));
        putStrings(st, "unlocked", unlocked);
    }

    /** {@code SUBMIT_TESTIMONY {statementId, evidenceId}}。返回答对加的 xp。错了扣可信度,归零只重启证言。 */
    public static int submitTestimony(JsonNode cfg, ObjectNode st, Map<String, Object> payload, Set<Long> owned) {
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启证言");
        if (st.path("passed").asBoolean(false)) throw new IllegalStateException("这段证言已经被戳穿了");
        if (st.path("finished").asBoolean(false)) throw new IllegalStateException("证人已经不肯再开口了");
        String sid = text(payload.get("statementId"));
        String eid = text(payload.get("evidenceId"));
        if (!visibleStatements(cfg, st).contains(sid)) throw new IllegalArgumentException("没有这一句证言");
        JsonNode evidence = byId(cfg.path("evidence")).get(eid);
        if (evidence == null) throw new IllegalArgumentException("没有这件证据");
        if (!owns(evidence, owned)) throw new IllegalArgumentException("这件证据还没拿到");
        st.put("attempts", st.path("attempts").asInt(0) + 1);
        st.put("lastStatementId", sid);
        st.put("lastEvidenceId", eid);
        st.put("lastRestart", false);
        boolean correct = false;
        for (JsonNode pair : cfg.path("accept"))
            correct |= sid.equals(pair.path("statement").asText()) && eid.equals(pair.path("evidence").asText());
        st.put("lastCorrect", correct);
        if (correct) {
            st.remove("lastFeedback");
            st.put("finished", true);
            st.put("passed", true);
            return cfg.path("xp").asInt(0);
        }
        String reply = "";
        for (JsonNode row : cfg.path("specialReplies"))
            if (sid.equals(row.path("statement").asText()) && eid.equals(row.path("evidence").asText())) reply = row.path("reply").asText("");
        if (reply.isEmpty()) reply = cfg.path("wrongReply").asText("").trim();
        st.put("lastFeedback", reply.isEmpty() ? TESTIMONY_DEFAULT_REPLY : reply);
        int max = credibilityMax(cfg);
        int left = st.path("credibility").asInt(max) - 1;
        if (left <= 0) {
            left = max;
            int restarts = st.path("restarts").asInt(0) + 1;
            st.put("restarts", restarts);
            st.put("lastRestart", true);
            /* round-2 防卡死:能戳穿的组合全都要用还没到手的证据(来源站没走 / 走不到)时,
               可信度一次次归零也永远过不去。归零满 giveUpAfter 次且确实无解 → 证人退场:本段收摊(finished,不算 passed),
               打卡前置放行;不扣路线血量,结果规则按 SKIPPED 结算,同样不判这一站 FAIL。 */
            if (restarts >= giveUpAfter(cfg) && !anyAcceptReachable(cfg, st, owned)) {
                st.put("finished", true);
                st.put("passed", false);
                st.put("withdrawn", true);
                st.put("lastFeedback", TESTIMONY_WITHDRAW_REPLY);
            }
        }
        st.put("credibility", left);
        return 0;
    }

    /** {@code SUBMIT_STREET_SEQ {bearings:[度…]}}(方向模式)或 {@code {seq:[…]}}(点选 / 传感器兜底)。返回答对加的 xp。 */
    public static int submitStreet(JsonNode cfg, ObjectNode st, Map<String, Object> payload) {
        if (!enabled(cfg)) throw new IllegalArgumentException("该玩法未开启街道序列");
        if (st.path("finished").asBoolean(false)) throw new IllegalStateException("这一题已经结束了");
        JsonNode answer = variant(cfg, st).path("answer");
        boolean heading = !"tap".equals(cfg.path("mode").asText("heading"));
        Object rawBearings = payload.get("bearings");
        Object rawSeq = payload.get("seq");
        int wrong = 0;
        if (heading && rawBearings != null) {
            if (!(rawBearings instanceof List) || ((List<?>) rawBearings).size() != answer.size())
                throw new IllegalArgumentException("方向步数不对");
            int tolerance = cfg.path("tolerance").asInt(20);
            List<?> bearings = (List<?>) rawBearings;
            for (int i = 0; i < answer.size(); i++) {
                double b;
                try { b = Double.parseDouble(String.valueOf(bearings.get(i))); }
                catch (NumberFormatException bad) { throw new IllegalArgumentException("方向读数不正确"); }
                if (Double.isNaN(b) || Double.isInfinite(b)) throw new IllegalArgumentException("方向读数不正确");
                double diff = Math.abs(((b % 360) + 360) % 360 - HEADINGS.get(answer.get(i).asText()));
                if (Math.min(diff, 360 - diff) > tolerance) wrong++;
            }
        } else {
            if (heading && "none".equals(cfg.path("sensorFallback").asText("tap")))
                throw new IllegalArgumentException("这一题要转身对准方向");
            if (!(rawSeq instanceof List) || ((List<?>) rawSeq).size() != answer.size())
                throw new IllegalArgumentException("步数不对");
            Set<String> allowed = new HashSet<>();
            if (heading) allowed.addAll(cfg.path("directions").asInt(4) == 8 ? HEADINGS.keySet() : FOUR_WAY);
            else for (JsonNode icon : cfg.path("icons")) allowed.add(icon.path("id").asText(""));
            List<?> seq = (List<?>) rawSeq;
            for (int i = 0; i < answer.size(); i++) {
                String step = text(seq.get(i));
                if (!allowed.contains(step)) throw new IllegalArgumentException("序列里有不认识的一步");
                if (!step.equals(answer.get(i).asText())) wrong++;
            }
        }
        int attempts = st.path("attempts").asInt(0) + 1;
        st.put("attempts", attempts);
        boolean correct = wrong == 0;
        st.put("lastCorrect", correct);
        int within = cfg.path("closeWithin").asInt(0);
        boolean close = !correct && within > 0 && wrong <= within;
        st.put("lastClose", close);
        if (close) st.put("lastFeedback", String.format(CLOSE_REPLY, within)); else st.remove("lastFeedback");
        if (correct) {
            st.put("finished", true);
            st.put("passed", true);
            return cfg.path("xp").asInt(0);
        }
        exhaust(cfg, st, attempts);
        return 0;
    }

    private static int giveUpAfter(JsonNode cfg) {
        int n = cfg.path("giveUpAfter").asInt(TESTIMONY_GIVE_UP_AFTER);
        return n < 1 || n > 9 ? TESTIMONY_GIVE_UP_AFTER : n;
    }

    /** 还有没有一组能戳穿的组合是玩家现在就交得出来的:证据到手,且证言可见或能经追问解锁。 */
    static boolean anyAcceptReachable(JsonNode cfg, JsonNode st, Set<Long> owned) {
        Map<String, JsonNode> evidence = byId(cfg.path("evidence"));
        Set<String> reachable = new HashSet<>(visibleStatements(cfg, st));
        boolean grew = true;
        Map<String, JsonNode> statements = byId(cfg.path("statements"));
        while (grew) {
            grew = false;
            for (String sid : new ArrayList<>(reachable)) {
                JsonNode s = statements.get(sid);
                if (s != null) for (JsonNode u : s.path("unlocks")) grew |= reachable.add(u.asText(""));
            }
        }
        for (JsonNode pair : cfg.path("accept")) {
            JsonNode e = evidence.get(pair.path("evidence").asText(""));
            if (e != null && owns(e, owned) && reachable.contains(pair.path("statement").asText(""))) return true;
        }
        return false;
    }

    /** 打卡前置:卷宗 / 街道序列收摊(对或次数用尽)算走完;证言戳穿或「证人退场」(无解收摊)算走完。 */
    public static boolean mechanicsReady(JsonNode config, JsonNode state) {
        if (enabled(config.get(CASEBOOK)) && !state.path(CASEBOOK).path("finished").asBoolean(false)) return false;
        if (enabled(config.get(TESTIMONY)) && !state.path(TESTIMONY).path("passed").asBoolean(false)
                && !state.path(TESTIMONY).path("finished").asBoolean(false)) return false;
        if (enabled(config.get(STREET)) && !state.path(STREET).path("finished").asBoolean(false)) return false;
        return true;
    }

    // ===================================================================== 采用模板:按 id 逐字段补回

    /** 推理 kit 段是否是公开投影的样子(卷宗句子没 answer / 证言没 accept / 街道序列没 variants)。 */
    public static boolean projected(JsonNode root) {
        if (root == null) return false;
        JsonNode cb = root.path(CASEBOOK);
        if (enabled(cb)) for (JsonNode p : cb.path("panels")) if (!p.path("answer").isObject()) return true;
        if (enabled(root.path(TESTIMONY)) && !root.path(TESTIMONY).path("accept").isArray()) return true;
        return enabled(root.path(STREET)) && !root.path(STREET).path("variants").isArray();
    }

    /**
     * 采用公共库模板时,把投影剥掉的秘密从源配置按 id 逐字段补回(与其它 kit 的 copyRowTextField 同口径):
     * 采用者已改的题面、增删的行一律保留;只补缺的字段,源里没有同 id 的行不补;投影专用的 owned / variantCount 清掉。
     */
    public static void restoreProjected(ObjectNode root, JsonNode source) {
        if (root == null || source == null) return;
        JsonNode cb = root.get(CASEBOOK);
        if (enabled(cb) && cb.isObject() && enabled(source.path(CASEBOOK))) {
            JsonNode src = source.path(CASEBOOK);
            fillRows(cb.path("chips"), src.path("chips"), "label", "fromNode", "rumor", "decoy");
            fillRows(cb.path("panels"), src.path("panels"), "answer", "alt");
        }
        JsonNode ts = root.get(TESTIMONY);
        if (enabled(ts) && ts.isObject() && enabled(source.path(TESTIMONY))) {
            ObjectNode t = (ObjectNode) ts;
            JsonNode src = source.path(TESTIMONY);
            fillRows(t.path("statements"), src.path("statements"), "press", "unlocks", "hidden");
            if (!t.path("accept").isArray() && t.path("statements").isArray()) {
                // 隐藏证言整句不进投影:补回仍被本段追问解锁、本段又没有的隐藏句(按 id,不覆盖采用者的同 id 句)
                Set<String> have = byId(t.path("statements")).keySet();
                Set<String> wanted = new HashSet<>();
                for (JsonNode s : t.path("statements")) wanted.addAll(strings(s.path("unlocks")));
                for (JsonNode s : src.path("statements")) {
                    String id = s.path("id").asText("");
                    if (s.path("hidden").asBoolean(false) && wanted.contains(id) && !have.contains(id))
                        ((ArrayNode) t.get("statements")).add(s.deepCopy());
                }
            }
            fillRows(t.path("evidence"), src.path("evidence"), "label", "fromNode", "rumor");
            Set<String> sIds = byId(t.path("statements")).keySet();
            Set<String> eIds = byId(t.path("evidence")).keySet();
            for (String field : new String[] { "accept", "specialReplies" }) {
                if (t.path(field).isArray() || !src.path(field).isArray()) continue;
                ArrayNode rows = MAPPER.createArrayNode();
                for (JsonNode pair : src.path(field))
                    if (sIds.contains(pair.path("statement").asText("")) && eIds.contains(pair.path("evidence").asText("")))
                        rows.add(pair.deepCopy());
                t.set(field, rows);
            }
            if (t.path("wrongReply").asText("").trim().isEmpty() && src.hasNonNull("wrongReply"))
                t.set("wrongReply", src.get("wrongReply").deepCopy());
        }
        JsonNode sq = root.get(STREET);
        if (enabled(sq) && sq.isObject() && enabled(source.path(STREET))) {
            ObjectNode s = (ObjectNode) sq;
            if (!s.path("variants").isArray() && source.path(STREET).path("variants").isArray())
                s.set("variants", source.path(STREET).get("variants").deepCopy());
            s.remove("variantCount");
        }
    }

    /** 按 id 对行:目标行缺(或为空)的字段从源同 id 行补;顺手去掉投影专用的 owned。 */
    private static void fillRows(JsonNode target, JsonNode source, String... fields) {
        if (!target.isArray()) return;
        Map<String, JsonNode> src = byId(source);
        for (JsonNode row : target) {
            if (!row.isObject()) continue;
            ObjectNode r = (ObjectNode) row;
            r.remove("owned");
            JsonNode from = src.get(r.path("id").asText(""));
            if (from == null) continue;
            for (String f : fields) {
                JsonNode cur = r.get(f);
                boolean missing = cur == null || cur.isNull() || (cur.isTextual() && cur.asText().trim().isEmpty());
                if (missing && from.hasNonNull(f)) r.set(f, from.get(f).deepCopy());
            }
        }
    }

    // ===================================================================== 工具

    static boolean owns(JsonNode chip, Set<Long> owned) {
        if (!chip.hasNonNull("fromNode")) return true;
        long node = chip.path("fromNode").asLong(0);
        return owned != null && owned.contains(node);
    }

    private static int wrongCount(JsonNode panel, Map<String, String> fill) {
        int best = mismatches(panel.path("answer"), fill);
        for (JsonNode alt : panel.path("alt")) best = Math.min(best, mismatches(alt, fill));
        return best;
    }

    private static int mismatches(JsonNode answer, Map<String, String> fill) {
        int n = 0;
        for (Map.Entry<String, String> e : fill.entrySet()) if (!e.getValue().equals(answer.path(e.getKey()).asText())) n++;
        return n;
    }

    private static void exhaust(JsonNode cfg, ObjectNode st, int attempts) {
        int allowed = cfg.path("maxTries").asInt(0);
        if (allowed > 0 && attempts >= allowed) {
            st.put("finished", true);
            st.put("passed", false);
        }
    }

    private static void verdict(ObjectNode v, JsonNode cfg, JsonNode st) {
        int maxTries = cfg.path("maxTries").asInt(0);
        int attempts = st.path("attempts").asInt(0);
        v.put("attempts", attempts);
        if (maxTries > 0) v.put("remainingTries", Math.max(0, maxTries - attempts));
        v.put("finished", st.path("finished").asBoolean(false));
        v.put("passed", st.path("passed").asBoolean(false));
        v.put("lastCorrect", st.path("lastCorrect").asBoolean(false));
    }

    private static void streetFrame(ObjectNode v, JsonNode cfg) {
        String mode = "tap".equals(cfg.path("mode").asText("heading")) ? "tap" : "heading";
        v.put("mode", mode);
        putText(v, "prompt", cfg);
        if ("heading".equals(mode)) {
            v.put("directions", cfg.path("directions").asInt(4) == 8 ? 8 : 4);
            v.put("tolerance", cfg.path("tolerance").asInt(20));
            v.put("holdSeconds", cfg.has("holdSeconds") ? cfg.path("holdSeconds").asInt(1) : 1);
            v.put("sensorFallback", "none".equals(cfg.path("sensorFallback").asText("tap")) ? "none" : "tap");
        } else {
            ArrayNode icons = v.putArray("icons");
            for (JsonNode icon : cfg.path("icons")) {
                ObjectNode row = icons.addObject().put("id", icon.path("id").asText("")).put("label", icon.path("label").asText(""));
                putText(row, "img", icon);
            }
        }
        v.put("closeWithin", cfg.path("closeWithin").asInt(0));
    }

    private static JsonNode variant(JsonNode cfg, JsonNode st) {
        JsonNode variants = cfg.path("variants");
        int i = st.path("variant").asInt(0);
        if (i < 0 || i >= variants.size()) i = 0;
        return variants.path(i);
    }

    private static Set<String> visibleStatements(JsonNode cfg, JsonNode st) {
        Set<String> unlocked = strings(st.path("unlocked"));
        Set<String> out = new LinkedHashSet<>();
        for (JsonNode s : cfg.path("statements")) {
            String id = s.path("id").asText("");
            if (!s.path("hidden").asBoolean(false) || unlocked.contains(id)) out.add(id);
        }
        return out;
    }

    private static int credibilityMax(JsonNode cfg) {
        int n = cfg.path("credibility").asInt(3);
        return n < 1 || n > 5 ? 3 : n;
    }

    private static ObjectNode publicChip(JsonNode c, boolean owned) {
        ObjectNode row = MAPPER.createObjectNode().put("id", c.path("id").asText(""));
        if (c.has("kind")) row.put("kind", c.path("kind").asText(""));
        row.put("owned", owned);
        if (owned) row.put("label", c.path("label").asText(""));
        else putText(row, "rumor", c);
        return row;
    }

    private static ObjectNode publicPanel(JsonNode p) {
        ObjectNode row = MAPPER.createObjectNode().put("id", p.path("id").asText("")).put("text", p.path("text").asText(""));
        ArrayNode blanks = row.putArray("blanks");
        for (JsonNode b : p.path("blanks")) {
            ObjectNode one = blanks.addObject().put("id", b.path("id").asText(""));
            ArrayNode accepts = one.putArray("accepts");
            for (JsonNode k : b.path("accepts")) accepts.add(k.asText(""));
        }
        return row;
    }

    private static ObjectNode publicSpeaker(JsonNode s) {
        ObjectNode row = MAPPER.createObjectNode().put("name", s.path("name").asText(""));
        putText(row, "avatar", s);
        return row;
    }

    private static Map<String, JsonNode> byId(JsonNode rows) {
        Map<String, JsonNode> out = new LinkedHashMap<>();
        for (JsonNode row : rows) out.put(row.path("id").asText(""), row);
        return out;
    }

    private static Set<String> strings(JsonNode rows) {
        Set<String> out = new LinkedHashSet<>();
        for (JsonNode one : rows) out.add(one.asText(""));
        return out;
    }

    private static void putStrings(ObjectNode target, String field, Set<String> values) {
        ArrayNode rows = target.putArray(field);
        values.forEach(rows::add);
    }

    private static String text(Object raw) {
        return raw == null ? "" : String.valueOf(raw).trim();
    }

    private static void putText(ObjectNode target, String field, JsonNode source) {
        String value = source.path(field).asText("").trim();
        if (!value.isEmpty()) target.put(field, value);
    }

    private static void numbers(ObjectNode target, JsonNode source, String... fields) {
        for (String f : fields) if (source.has(f)) target.put(f, source.path(f).asInt(0));
    }

    private static String id(JsonNode node, String message) {
        if (node == null || !node.isObject()) throw new IllegalArgumentException(message);
        String id = node.path("id").asText("");
        if (!ID.matcher(id).matches()) throw new IllegalArgumentException(message);
        return id;
    }

    private static void requiredText(JsonNode node, String field, int max, String blank, String tooLong) {
        String value = node.path(field).isTextual() ? node.path(field).asText().trim() : "";
        if (value.isEmpty()) throw new IllegalArgumentException(blank);
        if (value.codePointCount(0, value.length()) > max) throw new IllegalArgumentException(tooLong);
    }

    private static void optionalText(JsonNode node, String field, int max, String tooLong) {
        JsonNode v = node.get(field);
        if (v == null || v.isNull()) return;
        if (!v.isTextual()) throw new IllegalArgumentException(tooLong);
        String s = v.asText().trim();
        if (s.codePointCount(0, s.length()) > max) throw new IllegalArgumentException(tooLong);
    }

    private static void optionalMedia(JsonNode node, String field, String invalid) {
        JsonNode v = node.get(field);
        if (v == null || v.isNull() || (v.isTextual() && v.asText().trim().isEmpty())) return;
        String s = v.isTextual() ? v.asText().trim() : "";
        boolean local = s.startsWith("/") && !s.startsWith("//") && s.indexOf('\\') < 0;
        if (s.length() > 512 || (!local && !s.startsWith("https://") && !s.matches("media-asset:[1-9][0-9]{0,18}")))
            throw new IllegalArgumentException(invalid);
    }

    private static void fromNode(JsonNode node, String message) {
        JsonNode v = node.get("fromNode");
        if (v == null || v.isNull()) return;
        if (!v.isIntegralNumber() || v.asLong() <= 0)
            throw new IllegalArgumentException(message);
    }

    private static void intRange(JsonNode node, String field, int min, int max, String message) {
        JsonNode v = node.get(field);
        if (v == null || v.isNull()) return;
        if (!v.isIntegralNumber() || v.asInt() < min || v.asInt() > max) throw new IllegalArgumentException(message);
    }
}
