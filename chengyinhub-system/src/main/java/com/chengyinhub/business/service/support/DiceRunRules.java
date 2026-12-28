package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.util.ChapterBlockReadSupport;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * 掷骰一局的配置(journeyRules.diceRun,合同 contract/dice-run 第 6 节)。不可变,不查库。
 *
 * <p>一局开了以后只能走 {@link #frozen}:快照里没有就是不掷,绝不回退去读主题现在的配置。
 */
public final class DiceRunRules {
    public static final String KEY = "diceRun";
    public static final int VERSION = 1;

    /** 一栏文字最多多少字;分段写的,几段合起来算。和发布者那张表(run-rules/form.js)同一个数。 */
    static final int MAX_TEXT = 600;
    static final int MAX_TITLE = 40;
    static final int MAX_WORD = 6;
    static final int MAX_LINES = 40;
    static final int MAX_STOP = 999;
    static final int MAX_BYTES = 40 * 1024;

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final List<String> THINGS = Arrays.asList(("gramo telegraph clock rail portico camera frame mailbox sign gate tree safe "
            + "well meter radio boat seal crate").split(" "));
    private static final List<String> PARTS = Arrays.asList("crank knob hand rope wing film lens stamp key ring leaf bulb bucket brush coin".split(" "));
    /** 零件叫什么,和 PARTS 一个对一个。 */
    private static final List<String> PART_NAMES = Arrays.asList("摇把 电键帽 指针 麻绳 铜翅膀 胶卷 镜头 邮票 铜钥匙 门环 梧桐叶 灯泡 水桶 毛笔 旧硬币".split(" "));
    private static final List<String> PLAYS = Arrays.asList("turn code strike catch hide pose fit toss hop light watch dice d20 ask".split(" "));
    private static final List<String> PAPERS = Arrays.asList("card letter poster sketch notice note ticket".split(" "));
    /** 躲猫猫躲在什么后面。 */
    public static final List<String> COVERS = Collections.unmodifiableList(Arrays.asList("column", "tree"));
    private static final String DEFAULT_PET = "peng";
    private static final Map<String, String> PETS = new HashMap<String, String>();
    static {
        PETS.put("peng", "阿蓬");
        PETS.put("douya", "豆芽");
        PETS.put("gudu", "咕嘟");
        PETS.put("mashu", "麻薯");
        PETS.put("mian", "绵绵");
    }
    /** 支线的题:题型 → 现有的哪几种玩法。 */
    private static final Map<String, List<String>> KITS = new LinkedHashMap<String, List<String>>();
    static {
        KITS.put("choice", Arrays.asList("qa"));
        KITS.put("image", Arrays.asList("qa"));
        KITS.put("spell", Arrays.asList("hangman", "qa"));
        KITS.put("order", Arrays.asList("sort"));
        KITS.put("match", Arrays.asList("match"));
        KITS.put("sorting", Arrays.asList("classify"));
        KITS.put("story", Arrays.asList("branch"));
    }

    private static final String KINDS = "题型只能选：选择、选图、选字、排序、连线、分类、剧情选择";
    private static final String MISMATCH = "题型和题目内容对不上，请重新选一次题型";

    public final int startNeed;
    public final int midNeed;
    public final int endNeed;
    public final int afterStop;
    public final int afterLine;
    public final String afterChapter;
    public final String afterKey;
    /** 那一块正文里的第几段,从 1 数;0 = 没写,放在最后一段后面。 */
    public final int afterPara;
    public final int healHp;
    public final int healSta;
    public final int healHits;
    /** 台词:作者没写的已经填成默认那句,还带着 {pet}。只有结尾那句没有默认,没写就是空串。 */
    public final String lead;
    public final String sayStart;
    public final String sayMid;
    public final String sayEnd;
    /** 路上那颗定了以后,结尾掷之前改说这一句:ok 掷过、no 没掷过;没写是空串。 */
    private final JsonNode sayEndIf;
    public final String miss;
    final List<String> lostLines;
    /** 没写就是空串。 */
    public final String clue;
    public final boolean hasClue;
    public final boolean hasSide;
    public final boolean hasSideQuestion;
    /** 没有支线:标题和礼物是空串,段落是空的。 */
    public final String sideTitle;
    public final List<String> sideLines;
    public final String sideGift;
    /** 支线的提示,按先后给,最多两条;没有是空的。 */
    public final List<String> sideHints;
    /** 每一站的宠物模式,站号 → 配置;整条线没配过是 null。 */
    public final Map<Integer, ObjectNode> petStops;
    /** 整条线用的那张纸;没选是空串。 */
    public final String petPaper;
    /** 圆满、遗憾各接哪几段;没写是空的。 */
    public final List<String> win;
    public final List<String> lose;
    /** 结局代码 → 这个结局的遗憾版,整段换掉。 */
    public final Map<String, List<String>> bad;
    /** 掷输给的东西,mid、end → {id, name, img};没配是空的。 */
    final JsonNode loseGive;
    /** null = 每一站;空 = 哪站都不。 */
    public final List<Integer> staStops;
    public final List<Integer> luckStops;
    public final List<Integer> itemStops;
    public final List<Integer> safeStops;
    public final List<Integer> quietStops;
    public final List<Integer> noBallStops;
    private final JsonNode sideQuestion;
    /** 旧 d20 那几样;一样都没写是 null。 */
    public final DiceRunOdds odds;

    private DiceRunRules(JsonNode c, JsonNode thoughts) {
        odds = DiceRunOdds.read(c, thoughts);
        startNeed = c.path("startNeed").asInt(11);
        midNeed = c.path("midNeed").asInt(16);
        endNeed = c.path("endNeed").asInt(22);
        afterStop = c.path("afterStop").asInt(3);
        afterLine = c.path("afterLine").asInt(1);
        afterChapter = c.path("afterChapter").asText("");
        afterKey = c.path("afterKey").asText("");
        afterPara = c.path("afterPara").asInt(0);
        healHp = c.path("heal").path("hp").asInt(2);
        healSta = c.path("heal").path("sta").asInt(3);
        healHits = c.path("heal").path("hits").asInt(3);
        lead = said(c, "lead", "跟我摇骰子\n决定你的点数");
        sayStart = said(c, "sayStart", "掷到 " + startNeed + "，我给你看样东西。");
        sayMid = said(c, "sayMid", "那边好像有东西，要不要看看？");
        sayEnd = c.path("sayEnd").asText("").trim();
        sayEndIf = c.path("sayEndIf");
        miss = said(c, "miss", "{pet}绕了一圈回来，什么也没找着。");
        lostLines = texts(c.path("lostLines"));
        clue = c.path("clue").asText("").trim();
        hasClue = !clue.isEmpty();
        JsonNode side = c.path("side");
        hasSide = side.isObject();
        sideTitle = side.path("title").asText("");
        sideLines = texts(side.path("lines"));
        sideGift = side.path("gift").asText("");
        sideQuestion = side.path("question").isObject() ? side.path("question").deepCopy() : null;
        hasSideQuestion = sideQuestion != null;
        sideHints = texts(side.path("question").path("hints"));
        petPaper = c.path("petPaper").asText("");
        petStops = c.path("petStops").isObject() ? new LinkedHashMap<Integer, ObjectNode>() : null;
        if (petStops != null) {
            c.path("petStops").fields().forEachRemaining(row -> petStops.put(Integer.valueOf(row.getKey()), row.getValue().deepCopy()));
        }
        win = texts(c.path("win"));
        lose = texts(c.path("lose"));
        Map<String, List<String>> regrets = new LinkedHashMap<String, List<String>>();
        for (JsonNode row : c.path("bad")) regrets.put(row.path("endingId").asText(), texts(row.path("lines")));
        bad = Collections.unmodifiableMap(regrets);
        loseGive = c.path("loseGive");
        staStops = stopList(c.path("staStops"), null);
        luckStops = stopList(c.path("luckStops"), null);
        itemStops = stopList(c.path("itemStops"), null);
        safeStops = stopList(c.path("safeStops"), Collections.<Integer>emptyList());
        quietStops = stopList(c.path("quietStops"), Collections.<Integer>emptyList());
        noBallStops = stopList(c.path("noBallStops"), Collections.<Integer>emptyList());
    }

    /** 这一局开局时冻住的那一份。快照里没有、没开、快照读不出来,都是 null = 不掷。 */
    public static DiceRunRules frozen(String configSnapshotJson) {
        return published(NodeJourneySnapshot.journeyRules(configSnapshotJson));
    }

    /** 同上,快照已经解析过的用这个。 */
    public static DiceRunRules frozen(JsonNode snapshot) {
        JsonNode rules = snapshot.path(NodeJourneySnapshot.JOURNEY_RULES_KEY);
        JsonNode dice = rules.path(KEY);
        return dice.path("enabled").asBoolean(false) ? new DiceRunRules(dice, rules.path("thoughts")) : null;
    }

    /** 还没开局时看主题已发布的那一份。没有、没开回 null。 */
    public static DiceRunRules published(String journeyRulesJson) {
        // 绝大多数主题没有掷骰:先看有没有这个字,不为它们多解析一次
        if (journeyRulesJson == null || !journeyRulesJson.contains("\"" + KEY + "\"")) return null;
        try {
            JsonNode rules = JSON.readTree(journeyRulesJson);
            JsonNode dice = rules == null ? null : rules.get(KEY);
            return dice != null && dice.path("enabled").asBoolean(false) ? new DiceRunRules(dice, rules.path("thoughts")) : null;
        } catch (JsonProcessingException unreadable) {
            throw new IllegalArgumentException("掷骰配置读不出来", unreadable);
        }
    }

    /** 支线那道题 {kind, kit, config, q, ok, no},带着答案,后三样没写就没有;没有题是 null。每次给一份新的,改了不影响配置。 */
    public JsonNode sideQuestion() {
        return sideQuestion == null ? null : sideQuestion.deepCopy();
    }

    /** 结尾掷之前说的话。路上那颗还没定、这一边没写,都用原来那句。 */
    String sayEnd(JsonNode mid) {
        String line = mid.path("final").asBoolean() ? sayEndIf.path(mid.path("ok").asBoolean() ? "ok" : "no").asText("") : "";
        return line.isEmpty() ? sayEnd : line;
    }

    /** 把 {pet} 换成这一局那只宠物的名字;不认识的当阿蓬。 */
    public static String text(String raw, String pet) {
        if (raw == null) return null;
        return raw.replace("{pet}", petName(pet));
    }

    /** 零件的名字,不认识的代号是空的。 */
    static String partName(String part) {
        int at = PARTS.indexOf(part);
        return at < 0 ? "" : PART_NAMES.get(at);
    }

    public static String petName(String pet) {
        String name = PETS.get(pet);
        return name == null ? PETS.get(DEFAULT_PET) : name;
    }

    /**
     * 作者写的那一份 → 稳定的一份:去空白、去不认识的字段、补上数字的默认值,再规范化一次不变。
     * 没写回 null,主题里就没有这个字段。写过又关掉的内容照留,enabled 是 false:运行、冻结、下发都当没有。写错了抛 {@link IllegalArgumentException},话是给发布者看的。
     * 只是没填完的不算写错:原样留着,草稿存得上,发布时由 {@link #unfinished} 一项一项指出来。
     */
    public static ObjectNode normalize(JsonNode raw) {
        return normalize(raw, new ArrayList<String>());
    }

    /** 还差哪几项没填完。没有掷骰、关着、都填好了是空的。 */
    static List<String> unfinished(String journeyRulesJson) {
        List<String> todo = new ArrayList<String>();
        if (published(journeyRulesJson) != null) normalize(tree(journeyRulesJson).get(KEY), todo);
        return todo;
    }

    private static ObjectNode normalize(JsonNode raw, List<String> todo) {
        if (raw == null || raw.isNull() || raw.isMissingNode()) return null;
        if (!raw.isObject()) throw bad("掷骰", "内容不对，请重新填一次");
        JsonNode enabled = raw.get("enabled");
        if (enabled != null && !enabled.isNull() && !enabled.isBoolean()) throw bad("掷骰", "开关只能是开或关");
        boolean on = enabled != null && enabled.asBoolean(false);
        if (!on && raw.size() == (enabled == null ? 0 : 1)) return null;

        ObjectNode out = JSON.createObjectNode();
        out.put("enabled", on);
        number(raw, out, "startNeed", "开局要掷到", 5, 20, 11);
        number(raw, out, "midNeed", "路上要凑到", 8, 26, 16);
        number(raw, out, "endNeed", "结尾要凑到", 8, 30, 22);
        number(raw, out, "afterStop", "骰子放在第几站之后", 1, MAX_STOP, 3);
        number(raw, out, "afterLine", "骰子放在第几段之后", 1, MAX_STOP, 1);
        String chapter = id(raw, "afterChapter", "骰子放在哪一章");
        String key = id(raw, "afterKey", "骰子放在哪一段");
        if (!chapter.isEmpty() && key.isEmpty()) todo.add(problem("骰子放在哪一段", "选了章，还要选这一章里的一段"));
        if (!chapter.isEmpty()) out.put("afterChapter", chapter);
        if (!key.isEmpty()) out.put("afterKey", key);
        para(raw.get("afterPara"), key, out);
        text(raw, out, "lead", "开场那句话", MAX_TEXT);
        text(raw, out, "sayStart", "开局前说的话", MAX_TEXT);
        text(raw, out, "sayMid", "路上掷之前说的话", MAX_TEXT);
        text(raw, out, "sayEnd", "结尾掷之前说的话", MAX_TEXT);
        sayEndIf(raw.get("sayEndIf"), out);
        text(raw, out, "clue", "线索", MAX_TEXT);
        text(raw, out, "miss", "路上没掷过接的那句", MAX_TEXT);
        lines(raw, out, "lostLines", "路上掷输后的故事");
        side(raw.get("side"), out, todo);
        lines(raw, out, "win", "圆满的收尾");
        lines(raw, out, "lose", "遗憾的收尾");
        regrets(raw.get("bad"), out, todo);
        JsonNode heal = raw.get("heal");
        if (heal != null && !heal.isNull() && !heal.isObject()) throw bad("归零以后", "内容不对，请重新填一次");
        ObjectNode healOut = out.putObject("heal");
        number(heal, healOut, "hp", "没心了撞回几颗", 1, 5, 2);
        number(heal, healOut, "sta", "没体力了撞回几格", 1, 5, 3);
        number(heal, healOut, "hits", "每一格撞几下", 1, 6, 3);
        stops(raw, out, "staStops", "扣体力的站", true);
        stops(raw, out, "luckStops", "给幸运的站", true);
        stops(raw, out, "itemStops", "送道具的站", true);
        stops(raw, out, "safeStops", "答错不扣生命的站", false);
        stops(raw, out, "quietStops", "宠物安静的站", false);
        stops(raw, out, "noBallStops", "路上不弹撞球的站", false);
        petStops(raw, out, todo);
        loseGive(raw.get("loseGive"), out, todo);
        DiceRunOdds.normalize(raw, out, todo);
        if (out.toString().getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw bad("掷骰", "写的字太多了，支线的题或收尾删短一些");
        }
        return out;
    }

    /**
     * 发布前才查的:没填完的项,还有站号、终点站、绕回、骰子放的那一段、结局代码。没有掷骰或都对是空的。
     * nodes 要是在架的站,已按 {@link RoutePlayOrder} 排好,站号就是在里面的位置,从 1 数。
     */
    static List<String> publishProblems(CmsTopic topic, List<CmsTopicNode> nodes, List<CmsTopicChapter> chapters) {
        List<String> out = new ArrayList<String>();
        DiceRunRules c = published(topic.getJourneyRulesJson());
        if (c == null) return out;
        out.addAll(unfinished(topic.getJourneyRulesJson()));
        JsonNode graph = "BRANCH_GRAPH".equalsIgnoreCase(topic.getRouteMode())
                ? tree(topic.getRouteGraphJson()) : JSON.createObjectNode();
        Set<Long> ends = new HashSet<Long>();
        for (JsonNode end : graph.path("terminalNodeIds")) ends.add(end.asLong());
        if (ends.isEmpty() && !nodes.isEmpty()) ends.add(nodes.get(nodes.size() - 1).getId());
        for (JsonNode edge : graph.path("edges")) {
            if (!edge.path("allowLoop").asBoolean(false)) continue;
            String problem = "有掷骰的路线不能绕回走过的站，请去掉「" + stopName(nodes, edge.path("fromNodeId").asLong())
                    + "」回到「" + stopName(nodes, edge.path("toNodeId").asLong()) + "」的路";
            if (!out.contains(problem)) out.add(problem);
        }

        if (c.afterStop > nodes.size()) {
            out.add("骰子放在第 " + c.afterStop + " 站之后，可路线只有 " + nodes.size() + " 站，请重新选一站");
        } else if (ends.contains(nodes.get(c.afterStop - 1).getId())) {
            out.add("骰子不能放在终点站「" + nodes.get(c.afterStop - 1).getName() + "」之后，请换一站");
        } else {
            String place = placeProblem(c, nodes, chapters);
            if (place != null) out.add(place);
        }
        tooFar(out, "扣体力的站", c.staStops, nodes.size());
        tooFar(out, "给幸运的站", c.luckStops, nodes.size());
        tooFar(out, "送道具的站", c.itemStops, nodes.size());
        tooFar(out, "答错不扣生命的站", c.safeStops, nodes.size());
        tooFar(out, "宠物安静的站", c.quietStops, nodes.size());
        tooFar(out, "路上不弹撞球的站", c.noBallStops, nodes.size());
        if (c.petStops != null) tooFar(out, "每一站的宠物模式", new ArrayList<Integer>(c.petStops.keySet()), nodes.size());

        out.addAll(DiceRunOdds.publishProblems(c, topic, nodes));

        if (!c.bad.isEmpty()) {
            Set<String> endings = new HashSet<String>();
            endingCodes(tree(topic.getJourneyStoryJson()), endings);
            for (JsonNode scene : tree(topic.getThemeRuntimeConfigJson()).path("scenes")) endingCodes(scene.path("journeyStory"), endings);
            for (String ending : c.bad.keySet()) {
                if (!ending.isEmpty() && !endings.contains(ending)) out.add("有一份遗憾版对应的结局已经没有了（" + ending + "），请删掉或重新选结局");
            }
        }
        return out;
    }

    /** 骰子放的那一段在不在。只认这一站到下一站之间的正文和一章的结语,跨到下一章开头也算;写了章的,还得是那一章里的。 */
    private static String placeProblem(DiceRunRules c, List<CmsTopicNode> nodes, List<CmsTopicChapter> chapters) {
        long stop = nodes.get(c.afterStop - 1).getId();
        Set<Long> live = new HashSet<Long>();
        for (CmsTopicNode node : nodes) live.add(node.getId());
        List<CmsTopicChapter> ordered = new ArrayList<CmsTopicChapter>(chapters);
        ordered.sort(Comparator.comparing(CmsTopicChapter::getSortId, Comparator.nullsLast(Long::compareTo))
                .thenComparing(CmsTopicChapter::getId, Comparator.nullsLast(Long::compareTo)));
        boolean between = false;
        boolean elsewhere = false;
        int lines = 0;
        for (CmsTopicChapter chapter : ordered) {
            boolean here = c.afterChapter.isEmpty() || c.afterChapter.equals(String.valueOf(chapter.getId()));
            for (JsonNode block : tree(chapter.getBlocksJson())) {
                long node = "node".equals(block.path("type").asText()) ? block.path("nodeId").asLong() : 0L;
                if (live.contains(node)) between = node == stop;
                boolean text = "text".equals(block.path("type").asText());
                if (!text && !("cap".equals(block.path("type").asText()) && "end".equals(block.path("cap").asText()))) continue;
                if (between && text) lines++;
                if (c.afterKey.isEmpty() || !here || !c.afterKey.equals(block.path("key").asText())) continue;
                if (between) {
                    int paras = ChapterBlockReadSupport.paragraphs(block.path("content").asText("")).size();
                    return c.afterPara <= paras ? null : "骰子放在" + stopTitle(c, nodes) + "后面那一块的第 " + c.afterPara
                            + " 段，可那一块只有 " + paras + " 段，请重新选一段";
                }
                elsewhere = true;
            }
        }
        String name = stopTitle(c, nodes);
        if (elsewhere) return "骰子放的那一段不在" + name + "和下一站之间，请重新选一段";
        if (!c.afterKey.isEmpty()) return "骰子放的那一段已经没有了，请在" + name + "后面重新选一段";
        return c.afterLine <= lines ? null : name + "后面没有第 " + c.afterLine + " 段正文，请重新选骰子放在哪一段";
    }

    private static String stopTitle(DiceRunRules c, List<CmsTopicNode> nodes) {
        return "第 " + c.afterStop + " 站「" + nodes.get(c.afterStop - 1).getName() + "」";
    }

    private static void tooFar(List<String> out, String field, List<Integer> stops, int count) {
        if (stops == null) return;
        for (Integer stop : stops) {
            if (stop <= count) continue;
            out.add("「" + field + "」里有第 " + stop + " 站，可路线只有 " + count + " 站，请重新选");
            return;
        }
    }

    private static String stopName(List<CmsTopicNode> nodes, long id) {
        for (CmsTopicNode node : nodes) if (node.getId() == id) return node.getName();
        return "已删除的站";
    }

    private static void endingCodes(JsonNode story, Set<String> out) {
        for (JsonNode ending : story.path("ending").path("endings")) out.add(ending.path("code").asText());
    }

    /** 别的配置坏了由它自己那一道检查去报,这里当没有。 */
    static JsonNode tree(String raw) {
        try {
            JsonNode parsed = raw == null || raw.trim().isEmpty() ? null : JSON.readTree(raw);
            return parsed == null ? JSON.createObjectNode() : parsed;
        } catch (JsonProcessingException unreadable) {
            return JSON.createObjectNode();
        }
    }

    /**
     * 复制主题、重开一期以后章 id 会变,骰子放的那一章跟着换。段落 key、站号、结局代码复制后不变,不用动。
     * 没有掷骰、没写章、那一章已经删了:原样返回同一份字,不悄悄挪骰子,由发布校验拦下。
     */
    public static String remapChapters(String journeyRulesJson, Map<Long, Long> chapterIds) {
        if (journeyRulesJson == null || !journeyRulesJson.contains("\"" + KEY + "\"")) return journeyRulesJson;
        String chapter = tree(journeyRulesJson).path(KEY).path("afterChapter").asText("");
        if (chapter.isEmpty()) return journeyRulesJson;
        Long mapped = null;
        for (Map.Entry<Long, Long> row : chapterIds.entrySet()) {
            if (chapter.equals(String.valueOf(row.getKey()))) mapped = row.getValue();
        }
        if (mapped == null) return journeyRulesJson;
        ObjectNode root = (ObjectNode) tree(journeyRulesJson);
        ((ObjectNode) root.get(KEY)).put("afterChapter", String.valueOf(mapped));
        return root.toString();
    }

    /** 排序题拼出来的大词:没填返回 null;支线和站点上的排序题用同一条规则。 */
    public static String word(JsonNode sort) {
        JsonNode word = sort == null ? null : sort.get("word");
        if (word == null || word.isNull()) return null;
        if (!word.isTextual()) throw new IllegalArgumentException("排序题拼出来的词要填文字");
        String value = word.asText().trim();
        if (value.codePointCount(0, value.length()) > MAX_WORD) throw new IllegalArgumentException("排序题拼出来的词最多 " + MAX_WORD + " 个字");
        return value.isEmpty() ? null : value;
    }

    /** 配没配大词。老内容里太长的当没配,不拦着打开。 */
    public static boolean hasWord(JsonNode sort) {
        String word = sort.path("word").asText("").trim();
        return !word.isEmpty() && word.codePointCount(0, word.length()) <= MAX_WORD;
    }

    private static void side(JsonNode raw, ObjectNode out, List<String> todo) {
        if (raw == null || raw.isNull()) return;
        if (!raw.isObject()) throw bad("支线", "内容不对，请重新填一次");
        ObjectNode side = JSON.createObjectNode();
        text(raw, side, "title", "支线的名字", MAX_TITLE);
        lines(raw, side, "lines", "支线的故事");
        text(raw, side, "gift", "做完支线多的那段", MAX_TEXT);
        ObjectNode question = question(raw.get("question"), todo);
        if (question != null) side.set("question", question);
        if (side.isEmpty()) return;
        if (!side.has("title")) todo.add(problem("支线的名字", "还没填"));
        if (!side.has("lines")) todo.add(problem("支线的故事", "至少写一段"));
        out.set("side", side);
    }

    private static ObjectNode question(JsonNode raw, List<String> todo) {
        if (raw == null || raw.isNull()) return null;
        String field = "支线的题";
        if (!raw.isObject()) throw bad(field, "内容不对，请重新填一次");
        String kind = raw.path("kind").asText("");
        String kit = raw.path("kit").asText("");
        List<String> kits = KITS.get(kind);
        if (kits == null && !kind.isEmpty()) throw bad(field, KINDS);
        if (kits != null && !kit.isEmpty() && !kits.contains(kit)) throw bad(field, MISMATCH);
        JsonNode config = raw.path("config");
        if (!config.isObject() && !config.isNull() && !config.isMissingNode()) throw bad(field, "内容不对，请重新填一次");
        ObjectNode out = JSON.createObjectNode();
        if (!kind.isEmpty()) out.put("kind", kind);
        if (!kit.isEmpty()) out.put("kit", kit);
        if (kits == null) todo.add(problem(field, KINDS));
        else if (kit.isEmpty()) todo.add(problem(field, MISMATCH));
        else if (!config.isObject()) todo.add(problem(field, "题目还没填"));
        if (config.isObject()) out.set("config", kits == null || kit.isEmpty() ? config.deepCopy() : config(kind, kit, config, todo));
        text(raw, out, "q", "支线的题目", 60);
        text(raw, out, "ok", "支线答对以后说的", 300);
        text(raw, out, "no", "支线答错以后说的", 300);
        hints(raw.get("hints"), out);
        return out;
    }

    /** 题目的内容。现有那套检查过了就存它规范化的那份;没过是还没填完,作者写的原样留着,把它的话记下来。 */
    private static ObjectNode config(String kind, String kit, JsonNode raw, List<String> todo) {
        String field = "支线的题";
        ObjectNode safe = raw.deepCopy();
        safe.put("enabled", true);
        if ("order".equals(kind)) {
            try {
                word(safe);
            } catch (IllegalArgumentException invalid) {
                throw bad(field, invalid.getMessage());
            }
        }
        ObjectNode block = JSON.createObjectNode();
        block.put("schemaVersion", AdvancedGameConfigValidator.SCHEMA_VERSION);
        block.set(kit, safe);
        try {
            safe = (ObjectNode) JSON.readTree(new AdvancedGameConfigValidator().validateAndNormalize(block.toString())).get(kit);
        } catch (IllegalArgumentException invalid) {
            todo.add(problem(field, invalid.getMessage()));
            return safe;
        } catch (JsonProcessingException impossible) {
            throw new IllegalStateException(impossible);
        }
        String mode = safe.path("mode").asText("");
        if (("choice".equals(kind) || "image".equals(kind)) && !"PICK".equals(mode)) todo.add(problem(field, "选择题要填选项"));
        if ("spell".equals(kind) && "qa".equals(kit) && !"TYPE".equals(mode)) todo.add(problem(field, "选字题要填答案"));
        for (JsonNode option : safe.path("options")) {
            boolean image = !option.path(QaOptionMediaSupport.FIELD_IMAGE).asText("").trim().isEmpty();
            String wrong = "image".equals(kind) && !image ? "选图题的每个选项都要有图"
                    : "choice".equals(kind) && image ? "选择题的选项不带图，要带图请改成选图" : null;
            if (wrong == null) continue;
            todo.add(problem(field, wrong));
            break;
        }
        if ("order".equals(kind)) {
            String word = word(safe);
            if (word == null) safe.remove("word");
            else safe.put("word", word);
        }
        return safe;
    }

    private static void hints(JsonNode raw, ObjectNode out) {
        if (raw == null || raw.isNull()) return;
        String field = "支线的提示";
        if (!raw.isArray()) throw bad(field, "内容不对，请重新填一次");
        ArrayNode rows = JSON.createArrayNode();
        for (JsonNode one : raw) {
            String hint = clean(one, field);
            if (hint.length() > 120) throw bad(field, "每条最多 120 字，现在 " + hint.length() + " 字");
            if (!hint.isEmpty()) rows.add(hint);
        }
        if (rows.size() > 2) throw bad(field, "最多两条");
        if (!rows.isEmpty()) out.set("hints", rows);
    }

    /** 每一站的宠物模式:立着什么、刨出什么、玩哪个。代号不认识、字段用错地方都当场说是哪一站。 */
    private static void petStops(JsonNode raw, ObjectNode out, List<String> todo) {
        String paper = code(raw, "petPaper", "宠物模式的纸", PAPERS);
        if (!paper.isEmpty()) out.put("petPaper", paper);
        JsonNode all = raw.get("petStops");
        if (all == null || all.isNull()) return;
        if (!all.isObject()) throw bad("每一站的宠物模式", "内容不对，请重新填一次");
        Map<Integer, ObjectNode> rows = new java.util.TreeMap<Integer, ObjectNode>();
        java.util.Iterator<Map.Entry<String, JsonNode>> fields = all.fields();
        while (fields.hasNext()) {
            Map.Entry<String, JsonNode> row = fields.next();
            if (!row.getKey().matches("[1-9][0-9]{0,2}")) throw bad("每一站的宠物模式", "请重新选站");
            if (row.getValue().isNull()) continue;
            ObjectNode stop = petStop(row.getValue(), "第 " + row.getKey() + " 站的宠物模式", todo);
            if (!stop.isEmpty()) rows.put(Integer.valueOf(row.getKey()), stop);
        }
        if (rows.isEmpty()) return;
        ObjectNode clean = out.putObject("petStops");
        for (Map.Entry<Integer, ObjectNode> row : rows.entrySet()) clean.set(String.valueOf(row.getKey()), row.getValue());
    }

    private static ObjectNode petStop(JsonNode raw, String field, List<String> todo) {
        if (!raw.isObject()) throw bad(field, "内容不对，请重新填一次");
        ObjectNode out = JSON.createObjectNode();
        String thing = code(raw, "thing", field, THINGS);
        if (!thing.isEmpty()) out.put("thing", thing);
        text(raw, out, "word", field, 4);
        if (out.size() > 1) throw bad(field, "立着的东西和大字只能选一样");
        String part = code(raw, "part", field, PARTS);
        if (!part.isEmpty()) out.put("part", part);
        String play = code(raw, "play", field, PLAYS);
        if (!play.isEmpty()) out.put("play", play);
        boolean many = "catch".equals(play) || "toss".equals(play);
        only(raw, "count", many, field, "接几个、投几次");
        only(raw, "item", many, field, "接的东西");
        only(raw, "cover", "hide".equals(play), field, "躲在哪儿");
        only(raw, "dc", "d20".equals(play), field, "要掷到几");
        only(raw, "ask", "ask".equals(play), field, "问话");
        if (raw.hasNonNull("count")) number(raw, out, "count", field, 3, 20, 3);
        List<String> items = new ArrayList<String>(PARTS);
        items.addAll(PAPERS);
        String item = code(raw, "item", field, items);
        if (!item.isEmpty()) out.put("item", item);
        String cover = code(raw, "cover", field, COVERS);
        if (!cover.isEmpty()) out.put("cover", cover);
        if (raw.hasNonNull("dc")) number(raw, out, "dc", field, 2, 20, 10);
        if ("ask".equals(play) && !raw.hasNonNull("ask")) todo.add(problem(field + "问话", "还没填"));
        else if ("ask".equals(play)) out.set("ask", ask(raw.get("ask"), field + "问话", todo));
        return out;
    }

    private static ObjectNode ask(JsonNode raw, String field, List<String> todo) {
        if (!raw.isObject()) throw bad(field, "内容不对，请重新填一次");
        ObjectNode out = JSON.createObjectNode();
        text(raw, out, "open", field, 120);
        text(raw, out, "more", field, 120);
        JsonNode items = raw.path("items");
        if (raw.hasNonNull("items") && !items.isArray() || items.size() > 10) throw bad(field, "要有 1 到 10 句");
        if (items.isEmpty()) todo.add(problem(field, "要有 1 到 10 句"));
        ArrayNode rows = out.putArray("items");
        int gifts = 0;
        for (JsonNode one : items) {
            if (!one.isObject()) throw bad(field, "内容不对，请重新填一次");
            ObjectNode row = rows.addObject();
            text(one, row, "q", field, 30);
            text(one, row, "say", field, 120);
            if (!row.has("q") || !row.has("say")) todo.add(problem(field, "每一句都要写问的话和回的话"));
            JsonNode back = one.get("back");
            if (back != null && !back.isNull()) {
                if (!back.isArray() || back.size() > 3) throw bad(field, "一句最多接 3 个回应");
                ArrayNode backs = JSON.createArrayNode();
                for (JsonNode reply : back) {
                    if (!reply.isObject()) throw bad(field, "内容不对，请重新填一次");
                    ObjectNode clean = backs.addObject();
                    text(reply, clean, "t", field, 30);
                    text(reply, clean, "say", field, 120);
                    if (clean.size() < 2) todo.add(problem(field, "每个回应都要写选的话和回的话"));
                }
                if (!backs.isEmpty()) row.set("back", backs);
            }
            if (!one.hasNonNull("give")) continue;
            if (++gifts > 1) throw bad(field, "一站最多送一样东西");
            row.set("give", give(one.get("give"), field + "送的东西", todo));
        }
        return out;
    }

    private static ObjectNode give(JsonNode raw, String field, List<String> todo) {
        if (!raw.isObject()) throw bad(field, "内容不对，请重新填一次");
        ObjectNode out = JSON.createObjectNode();
        String id = id(raw, "id", field);
        if (id.isEmpty()) todo.add(problem(field, "内容不对，请重新选一次"));
        else out.put("id", id);
        text(raw, out, "name", field, 12);
        if (!out.has("name")) todo.add(problem(field, "还没填名字"));
        text(raw, out, "img", field, 1024);
        if (out.has("img") && !QaOptionMediaSupport.isAllowedReference(out.path("img").asText())) throw bad(field, "图片要重新上传一次");
        String stat = code(raw, "stat", field, Arrays.asList("hp", "sta", "luck"));
        if (stat.isEmpty()) return out;
        out.put("stat", stat);
        number(raw, out, "d", field, 1, 3, 1);
        return out;
    }

    private static void sayEndIf(JsonNode raw, ObjectNode out) {
        if (raw == null || raw.isNull()) return;
        if (!raw.isObject()) throw bad("结尾掷之前说的话", "内容不对，请重新填一次");
        ObjectNode clean = JSON.createObjectNode();
        text(raw, clean, "ok", "路上掷过了，结尾掷之前说的话", MAX_TEXT);
        text(raw, clean, "no", "路上没掷过，结尾掷之前说的话", MAX_TEXT);
        if (!clean.isEmpty()) out.set("sayEndIf", clean);
    }

    /** 只检查规范化后的掉落图，保留媒体归属校验返回的引用。 */
    public static String checkGiftMedia(String rules, java.util.function.UnaryOperator<String> check) {
        JsonNode root;
        try { root = JSON.readTree(rules); }
        catch (JsonProcessingException e) { throw bad("掷输给的东西", "配置读不出来"); }
        for (JsonNode gift : root.path(KEY).path("loseGive")) {
            if (gift.hasNonNull("img")) ((ObjectNode) gift).put("img", check.apply(gift.get("img").asText()));
        }
        return root.toString();
    }

    /** 编号不许和别的东西撞:背包和战报按编号认东西。 */
    private static void loseGive(JsonNode raw, ObjectNode out, List<String> todo) {
        if (raw == null || raw.isNull()) return;
        if (!raw.isObject()) throw bad("掷输给的东西", "内容不对，请重新填一次");
        Set<String> taken = new HashSet<String>(PARTS);
        for (JsonNode pet : out.path("petStops")) {
            for (JsonNode one : pet.path("ask").path("items")) taken.add(one.path("give").path("id").asText(""));
        }
        ObjectNode clean = JSON.createObjectNode();
        for (String at : Arrays.asList("mid", "end")) {
            if (!raw.hasNonNull(at)) continue;
            String field = ("mid".equals(at) ? "路上" : "结尾") + "掷输给的东西";
            ObjectNode one = give(raw.get(at), field, todo);
            if (one.has("stat")) throw bad(field, "是留着的，不能加状态");
            String id = one.path("id").asText("");
            if (!id.isEmpty() && (DiceRunExtras.known(id) || !taken.add(id))) throw bad(field, "编号和别的东西重了（" + id + "），换一个");
            clean.set(at, one);
        }
        if (!clean.isEmpty()) out.set("loseGive", clean);
    }

    private static String code(JsonNode raw, String key, String field, List<String> known) {
        String value = clean(raw.get(key), field);
        if (!value.isEmpty() && !known.contains(value)) throw bad(field, "有一样东西认不出来（" + value + "），请重新选");
        return value;
    }

    private static void only(JsonNode raw, String key, boolean here, String field, String name) {
        if (!here && raw.hasNonNull(key)) throw bad(field, "这种玩法用不到「" + name + "」，请去掉");
    }

    private static void regrets(JsonNode raw, ObjectNode out, List<String> todo) {
        if (raw == null || raw.isNull()) return;
        if (!raw.isArray()) throw bad("结局的遗憾版", "内容不对，请重新填一次");
        ArrayNode rows = JSON.createArrayNode();
        TreeSet<String> seen = new TreeSet<String>();
        for (JsonNode row : raw) {
            if (!row.isObject()) throw bad("结局的遗憾版", "内容不对，请重新填一次");
            ObjectNode clean = JSON.createObjectNode();
            String ending = id(row, "endingId", "结局的遗憾版");
            if (!ending.isEmpty()) clean.put("endingId", ending);
            lines(row, clean, "lines", "结局的遗憾版");
            if (!clean.has("lines")) continue;
            if (ending.isEmpty()) todo.add(problem("结局的遗憾版", "没选是哪个结局"));
            else if (!seen.add(ending)) throw bad("结局的遗憾版", "同一个结局写了两份，留一份");
            rows.add(clean);
        }
        if (rows.size() > JourneyStoryValidator.MAX_ENDINGS) throw bad("结局的遗憾版", "最多 " + JourneyStoryValidator.MAX_ENDINGS + " 个");
        if (!rows.isEmpty()) out.set("bad", rows);
    }

    /** 那一块正文里的第几段。没写就不写出来:老配置再存一次一字不变。 */
    private static void para(JsonNode value, String key, ObjectNode out) {
        if (value == null || value.isNull()) return;
        if (key.isEmpty()) throw bad("骰子放在第几段", "要先选一块正文");
        if (!value.isIntegralNumber() || !value.canConvertToInt() || value.intValue() < 1) throw bad("骰子放在第几段", "填大于 0 的整数");
        out.put("afterPara", value.intValue());
    }

    private static void number(JsonNode raw, ObjectNode out, String key, String field, int min, int max, int fallback) {
        JsonNode value = raw == null ? null : raw.get(key);
        if (value == null || value.isNull()) {
            out.put(key, fallback);
            return;
        }
        if (!value.isIntegralNumber() || !value.canConvertToInt() || value.intValue() < min || value.intValue() > max) {
            throw bad(field, "填 " + min + " 到 " + max + " 的整数");
        }
        out.put(key, value.intValue());
    }

    static String clean(JsonNode value, String field) {
        if (value == null || value.isNull()) return "";
        if (!value.isTextual()) throw bad(field, "要填文字");
        return value.asText().replace("\r\n", "\n").replace('\r', '\n').trim();
    }

    private static void text(JsonNode raw, ObjectNode out, String key, String field, int max) {
        String value = clean(raw.get(key), field);
        if (value.length() > max) throw bad(field, "最多 " + max + " 字，现在 " + value.length() + " 字");
        if (!value.isEmpty()) out.put(key, value);
    }

    /** 章 id、段落 key、结局代码:小程序可能传数字,统一存成文字。 */
    private static String id(JsonNode raw, String key, String field) {
        JsonNode value = raw.get(key);
        if (value != null && value.isIntegralNumber()) return value.asText();
        String text = clean(value, field);
        if (text.length() > 64) throw bad(field, "内容不对，请重新选一次");
        return text;
    }

    private static void lines(JsonNode raw, ObjectNode out, String key, String field) {
        JsonNode value = raw.get(key);
        if (value == null || value.isNull()) return;
        if (!value.isArray()) throw bad(field, "内容不对，请重新填一次");
        ArrayNode rows = JSON.createArrayNode();
        int total = 0;
        for (JsonNode one : value) {
            String line = clean(one, field);
            if (line.isEmpty()) continue;
            total += line.length() + (rows.isEmpty() ? 0 : 1);
            rows.add(line);
        }
        if (total > MAX_TEXT) throw bad(field, "最多 " + MAX_TEXT + " 字，现在 " + total + " 字");
        if (rows.size() > MAX_LINES) throw bad(field, "最多 " + MAX_LINES + " 段");
        if (!rows.isEmpty()) out.set(key, rows);
    }

    /** 不写、null、[] 各是各的,原样留着:keepNull 的三栏里 null 和不写都是「每一站」,[] 是「哪站都不」。 */
    private static void stops(JsonNode raw, ObjectNode out, String key, String field, boolean keepNull) {
        JsonNode value = raw.get(key);
        if (value == null) return;
        if (value.isNull()) {
            if (keepNull) out.putNull(key);
            return;
        }
        if (!value.isArray()) throw bad(field, "请重新选站");
        TreeSet<Integer> numbers = new TreeSet<Integer>();
        for (JsonNode one : value) {
            if (!one.isIntegralNumber() || !one.canConvertToInt() || one.intValue() < 1 || one.intValue() > MAX_STOP) {
                throw bad(field, "请重新选站");
            }
            numbers.add(one.intValue());
        }
        ArrayNode rows = out.putArray(key);
        for (Integer number : numbers) rows.add(number.intValue());
    }

    static IllegalArgumentException bad(String field, String what) {
        return new IllegalArgumentException(problem(field, what));
    }

    static String problem(String field, String what) {
        return "掷骰设置「" + field + "」：" + what;
    }

    private static String said(JsonNode c, String key, String fallback) {
        String value = c.path(key).asText("").trim();
        return value.isEmpty() ? fallback : value;
    }

    private static List<String> texts(JsonNode list) {
        List<String> out = new ArrayList<String>();
        for (JsonNode one : list) out.add(one.asText());
        return Collections.unmodifiableList(out);
    }

    private static List<Integer> stopList(JsonNode list, List<Integer> absent) {
        if (!list.isArray()) return absent;
        List<Integer> out = new ArrayList<Integer>();
        for (JsonNode stop : list) out.add(stop.asInt());
        return Collections.unmodifiableList(out);
    }
}
