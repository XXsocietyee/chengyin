package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.ThemeStateKey;
import com.chengyinhub.business.util.StateKeyRefs;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.IntSupplier;

/**
 * 掷骰一局里旧 d20 那几样:加值、念头、封顶、优势劣势、掷出 1、掷输另一条路(合同第 10 节)。不可变,不查库,不产生随机数。
 *
 * <p>条件一律交给 {@link TopicRouteEngine#conditionsPass},看的是整份本局状态,这里不另写求值。
 * 六样配置一样都没写时 {@link DiceRunRules#odds} 是 null,除了加值照 {@link #MAX_CAP} 封顶,掷骰和下发跟没有这个类时一字不差。
 */
public final class DiceRunOdds {
    private static final String CAP = "bonusCap";
    private static final String THOUGHT = "thoughtBonus";
    private static final String MODS = "mods";
    private static final String GOOD = "advantageIf";
    private static final String BAD = "disadvantageIf";
    private static final String TAGS = "outcomeTags";
    private static final List<String> KEYS = Arrays.asList(CAP, THOUGHT, MODS, GOOD, BAD, TAGS);
    private static final List<String> DICE = Arrays.asList("mid", "end");
    /** 超过封顶时先减哪一样。 */
    private static final List<String> CUT = Arrays.asList("hp", "deed", "side", "clue", "thought", "mod");
    private static final int MAX_LABEL = 12;
    /** 和旧检定的 mods、advantageIf 同一个上限。 */
    private static final int MAX_ROWS = 16;
    private static final int MAX_VALUE = 3;
    /** 作者最多能写到这里,没写也照这个封。 */
    private static final int MAX_CAP = 6;
    private static final JsonNodeFactory NODES = JsonNodeFactory.instance;
    private static final TopicRouteEngine CONDITIONS = new TopicRouteEngine();

    private final JsonNode config;
    /** 念头的 key 和名字,照作者排的先后。 */
    private final Map<String, String> thoughts = new LinkedHashMap<String, String>();

    private DiceRunOdds(JsonNode config, JsonNode thoughts) {
        this.config = config;
        for (JsonNode one : thoughts) this.thoughts.put(one.path("key").asText(), one.path("name").asText());
    }

    /** 六样一样都没写是 null。thoughts 是同一份规则里的念头清单。 */
    static DiceRunOdds read(JsonNode dice, JsonNode thoughts) {
        for (String key : KEYS) if (dice.hasNonNull(key)) return new DiceRunOdds(dice, thoughts);
        return null;
    }

    // ---- 掷 ----

    /** 这一刻掷 at 那一颗:加成、掷几颗、为什么。真掷和掷之前给看的是同一份。 */
    public static final class Plan {
        private static final Plan PLAIN = new Plan(null, "", "", "");

        private final DiceRunOdds odds;
        private final String at;
        private final String mode;
        private final String why;
        private TopicRouteEngine.State story;
        private String pet;
        private int[] rolls;

        private Plan(DiceRunOdds odds, String at, String mode, String why) {
            this.odds = odds;
            this.at = at;
            this.mode = mode;
            this.why = why;
        }

        /** 原来那几条后面接念头、作者写的加值,再照封顶裁。 */
        ArrayNode bonus(ArrayNode base) { return odds == null ? cap(base, MAX_CAP) : odds.bonus(at, base, story, pet); }

        /** 有优劣势就真的掷两颗,优势留大的,劣势留小的。 */
        int roll(IntSupplier d20) {
            int first = DiceRunEngine.roll(d20);
            if (mode.isEmpty()) return first;
            int second = DiceRunEngine.roll(d20);
            rolls = new int[]{first, second};
            return GOOD.equals(mode) ? Math.max(first, second) : Math.min(first, second);
        }

        /** 掷完以后在骰子上多写的几样。平常掷一颗、没掷出 1 时什么都不写。 */
        ObjectNode mark(ObjectNode die) {
            if (odds == null) return die;
            if (rolls != null) {
                die.putArray("rolls").add(rolls[0]).add(rolls[1]);
                say(die);
            }
            return fumble(die);
        }

        private void say(ObjectNode out) {
            if (mode.isEmpty()) return;
            out.put("mode", GOOD.equals(mode) ? "advantage" : "disadvantage");
            if (!why.isEmpty()) out.put("why", DiceRunRules.text(why, pet));
        }
    }

    /** story 是整份本局状态;不传当什么都还没发生。 */
    static Plan plan(DiceRunRules c, ObjectNode run, String at, TopicRouteEngine.State story) {
        if (c.odds == null) return Plan.PLAIN;
        TopicRouteEngine.State now = story == null ? new TopicRouteEngine.State() : story;
        JsonNode good = first(c.odds.config.path(GOOD).path(at), now);
        JsonNode bad = first(c.odds.config.path(BAD).path(at), now);
        // 两边都有就抵消,照常掷一颗
        boolean one = (good == null) != (bad == null);
        Plan plan = new Plan(c.odds, at, !one ? "" : good != null ? GOOD : BAD,
                !one ? "" : (good != null ? good : bad).path("label").asText(""));
        plan.story = now;
        plan.pet = run.path("pet").asText();
        return plan;
    }

    /** 掷出 1:只加一个记号,不改输赢。幸运面盖住了就不算。 */
    static ObjectNode fumble(ObjectNode die) {
        return die.path("n").asInt() == 1 && !die.path("lucky").asBoolean() ? die.put("fumble", true) : die;
    }

    private ArrayNode bonus(String at, ArrayNode base, TopicRouteEngine.State story, String pet) {
        int each = config.path(THOUGHT).asInt();
        if (each > 0) for (Map.Entry<String, String> one : thoughts.entrySet()) {
            // 没想通的不出,也不说还有
            if (!story.getTags().contains("thought." + one.getKey() + ".done")) continue;
            base.addObject().put("k", "thought").put("n", each).put("key", one.getKey()).put("label", DiceRunRules.text(one.getValue(), pet));
        }
        for (JsonNode mod : config.path(MODS)) {
            if (!has(mod.path("at"), at) || !passes(mod.path("when"), story)) continue;
            base.addObject().put("k", "mod").put("n", mod.path("value").asInt()).put("label", DiceRunRules.text(mod.path("label").asText(), pet));
        }
        return cap(base, config.path(CAP).asInt(MAX_CAP));
    }

    /** 超过封顶就照 CUT 的先后减;同一种从最后一条减起,减到 0 的不出,负数不动。合计永远等于各条相加。 */
    static ArrayNode cap(ArrayNode list, int max) {
        int over = -max;
        for (JsonNode one : list) over += one.path("n").asInt();
        for (String kind : CUT) {
            for (int i = list.size() - 1; i >= 0 && over > 0; i--) {
                int n = list.get(i).path("n").asInt();
                if (n <= 0 || !kind.equals(list.get(i).path("k").asText())) continue;
                int less = Math.min(over, n);
                over -= less;
                if (less == n) list.remove(i);
                else ((ObjectNode) list.get(i)).put("n", n - less);
            }
        }
        return list;
    }

    /** 掷之前就看得见:只给现在能掷的那一颗。view 是 DiceRunEngine.view 出来的,这里往上添 ahead。 */
    public static void ahead(DiceRunRules c, ObjectNode run, TopicRouteEngine.State story, ObjectNode view) {
        String at = view.path("canRoll").asText();
        if (c.odds == null || at.isEmpty()) return;
        Plan plan = plan(c, run, at, story);
        ObjectNode out = view.putObject("ahead");
        out.set("bonus", DiceRunEngine.bonus(run, at, plan));
        plan.say(out);
    }

    /** 走完一步以后调:这一步里定了的那一颗,往本局打作者写的标签。一颗只定一次,所以只打一次。返回打了没有。 */
    public static boolean tag(DiceRunRules c, ObjectNode before, ObjectNode run, TopicRouteEngine.State story) {
        boolean changed = false;
        if (c.odds != null) for (String at : DICE) {
            JsonNode die = run.path(at);
            if (!die.path("final").asBoolean() || before.path(at).path("final").asBoolean()) continue;
            String tag = c.odds.config.path(TAGS).path(at).path(die.path("ok").asBoolean() ? "ok" : "no").asText("");
            if (!tag.isEmpty()) changed |= story.getTags().add(tag);
        }
        return changed;
    }

    /** 条件里用没用到这种:环境、角色要服务层先查好放进状态。 */
    public boolean uses(String op) {
        for (String key : new String[]{MODS, GOOD, BAD}) if (config.path(key).toString().contains("\"op\":\"" + op + "\"")) return true;
        return false;
    }

    private static JsonNode first(JsonNode conditions, TopicRouteEngine.State story) {
        for (JsonNode one : conditions) if (passes(one, story)) return one;
        return null;
    }

    private static boolean passes(JsonNode condition, TopicRouteEngine.State story) {
        return CONDITIONS.conditionsPass(NODES.arrayNode().add(condition), story);
    }

    private static boolean has(JsonNode list, String value) {
        for (JsonNode one : list) if (value.equals(one.asText())) return true;
        return false;
    }

    // ---- 作者填的 ----

    /** 没写的不出来,老配置再存一次一字不变。写错了当场说是哪一条;没填完的记进 todo,留到发布。 */
    static void normalize(JsonNode raw, ObjectNode out, List<String> todo) {
        whole(raw, out, CAP, "加值封顶", MAX_CAP);
        whole(raw, out, THOUGHT, "每个想通的念头加", MAX_VALUE);
        mods(raw.get(MODS), out, todo);
        conditions(raw.get(GOOD), out, GOOD, "优势");
        conditions(raw.get(BAD), out, BAD, "劣势");
        tags(raw.get(TAGS), out);
    }

    private static void whole(JsonNode raw, ObjectNode out, String key, String field, int max) {
        JsonNode value = raw.get(key);
        if (value == null || value.isNull()) return;
        if (!value.isIntegralNumber() || !value.canConvertToInt() || value.intValue() < 1 || value.intValue() > max) {
            throw DiceRunRules.bad(field, "填 1 到 " + max + " 的整数");
        }
        out.put(key, value.intValue());
    }

    private static void mods(JsonNode raw, ObjectNode out, List<String> todo) {
        if (raw == null || raw.isNull()) return;
        if (!raw.isArray()) throw DiceRunRules.bad("加值", "内容不对，请重新填一次");
        if (raw.size() > MAX_ROWS) throw DiceRunRules.bad("加值", "最多 " + MAX_ROWS + " 条");
        ArrayNode rows = NODES.arrayNode();
        Map<String, Integer> seen = new LinkedHashMap<String, Integer>();
        for (int i = 0; i < raw.size(); i++) {
            JsonNode row = raw.get(i);
            String field = "加值第 " + (i + 1) + " 条";
            if (!row.isObject()) throw DiceRunRules.bad(field, "内容不对，请重新填一次");
            ObjectNode one = rows.addObject();
            String label = label(row, field);
            if (label.isEmpty()) {
                todo.add(DiceRunRules.problem(field, "还没写名字"));
            } else {
                Integer same = seen.putIfAbsent(label, i + 1);
                if (same != null) throw DiceRunRules.bad(field, "和第 " + same + " 条都叫「" + label + "」，换一个名字");
                one.put("label", label);
                field += "「" + label + "」";
            }
            JsonNode value = row.get("value");
            if (value == null || value.isNull()) {
                todo.add(DiceRunRules.problem(field, "还没填加几"));
            } else if (!value.isIntegralNumber() || !value.canConvertToInt() || value.intValue() == 0 || Math.abs(value.intValue()) > MAX_VALUE) {
                throw DiceRunRules.bad(field, "填 -" + MAX_VALUE + " 到 " + MAX_VALUE + " 的整数，不能是 0");
            } else {
                one.put("value", value.intValue());
            }
            one.set("at", dice(row.get("at"), field));
            JsonNode when = row.get("when");
            if (when == null || when.isNull()) todo.add(DiceRunRules.problem(field, "还没选什么时候加"));
            else one.set("when", condition(when, field));
        }
        if (!rows.isEmpty()) out.set(MODS, rows);
    }

    /** 没写就是两颗都加。 */
    private static ArrayNode dice(JsonNode raw, String field) {
        ArrayNode out = NODES.arrayNode();
        boolean both = raw == null || raw.isNull();
        if (!both) {
            if (!raw.isArray() || raw.isEmpty()) throw DiceRunRules.bad(field, "要选加在路上那一掷还是结尾那一掷");
            for (JsonNode one : raw) if (!one.isTextual() || !DICE.contains(one.asText())) {
                throw DiceRunRules.bad(field, "只能加在路上那一掷（mid）或结尾那一掷（end）");
            }
        }
        for (String at : DICE) if (both || has(raw, at)) out.add(at);
        return out;
    }

    private static void conditions(JsonNode raw, ObjectNode out, String key, String name) {
        if (raw == null || raw.isNull()) return;
        if (!raw.isObject()) throw DiceRunRules.bad(name, "内容不对，请重新填一次");
        ObjectNode clean = NODES.objectNode();
        for (String at : DICE) {
            JsonNode list = raw.get(at);
            String place = ("mid".equals(at) ? "路上" : "结尾") + name;
            if (list == null || list.isNull()) continue;
            if (!list.isArray()) throw DiceRunRules.bad(place, "内容不对，请重新填一次");
            if (list.size() > MAX_ROWS) throw DiceRunRules.bad(place, "最多 " + MAX_ROWS + " 条");
            ArrayNode rows = NODES.arrayNode();
            for (int i = 0; i < list.size(); i++) {
                String field = place + "第 " + (i + 1) + " 条";
                if (!list.get(i).isObject()) throw DiceRunRules.bad(field, "内容不对，请重新填一次");
                String label = label(list.get(i), field);
                ObjectNode bare = list.get(i).deepCopy();
                bare.remove("label");
                ObjectNode one = condition(bare, field);
                if (!label.isEmpty()) one.put("label", label);
                rows.add(one);
            }
            if (!rows.isEmpty()) clean.set(at, rows);
        }
        if (!clean.isEmpty()) out.set(key, clean);
    }

    private static void tags(JsonNode raw, ObjectNode out) {
        if (raw == null || raw.isNull()) return;
        if (!raw.isObject()) throw DiceRunRules.bad("掷完打的标签", "内容不对，请重新填一次");
        ObjectNode clean = NODES.objectNode();
        for (String at : DICE) {
            JsonNode pair = raw.path(at);
            String place = "mid".equals(at) ? "路上" : "结尾";
            if (pair.isMissingNode() || pair.isNull()) continue;
            if (!pair.isObject()) throw DiceRunRules.bad(place + "掷完打的标签", "内容不对，请重新填一次");
            ObjectNode own = NODES.objectNode();
            for (String key : new String[]{"ok", "no"}) {
                String field = place + ("ok".equals(key) ? "掷过" : "没掷过") + "打的标签";
                String tag = DiceRunRules.clean(pair.get(key), field);
                if (tag.isEmpty()) continue;
                if (!tag.startsWith("tag.") || !ThemeStateKey.KEY_NAME.matcher(tag).matches()) {
                    throw DiceRunRules.bad(field, "要写成 tag. 开头、后面小写字母开头的名字，现在是「" + tag + "」");
                }
                own.put(key, tag);
            }
            if (!own.isEmpty()) clean.set(at, own);
        }
        if (!clean.isEmpty()) out.set(TAGS, clean);
    }

    private static String label(JsonNode row, String field) {
        String label = DiceRunRules.clean(row.get("label"), field + "的名字");
        if (label.codePointCount(0, label.length()) > MAX_LABEL) {
            throw DiceRunRules.bad(field, "名字「" + label + "」最多 " + MAX_LABEL + " 个字");
        }
        return label;
    }

    /** 形状和旧检定的条件同一套检查。站点 id 小程序会传成文字,统一存成数字。 */
    private static ObjectNode condition(JsonNode raw, String field) {
        if (!raw.isObject()) throw DiceRunRules.bad(field, "条件不对，请重新选一次");
        ObjectNode out = raw.deepCopy();
        numbers(out);
        try {
            AdvancedGameConfigValidator.validateWhenCondition(out, "条件");
        } catch (IllegalArgumentException invalid) {
            throw DiceRunRules.bad(field, invalid.getMessage());
        }
        return out;
    }

    private static void numbers(JsonNode node) {
        if (node.path("nodeId").isTextual() && node.get("nodeId").asText().matches("[1-9][0-9]{0,17}")) {
            ((ObjectNode) node).put("nodeId", Long.parseLong(node.get("nodeId").asText()));
        }
        for (JsonNode child : node) if (child.isContainerNode()) numbers(child);
    }

    // ---- 发布前 ----

    /** 每一条条件,前面带着它叫什么。 */
    private Map<String, JsonNode> rows() {
        Map<String, JsonNode> out = new LinkedHashMap<String, JsonNode>();
        for (int i = 0; i < config.path(MODS).size(); i++) {
            JsonNode mod = config.path(MODS).get(i);
            String label = mod.path("label").asText("");
            if (mod.has("when")) out.put("加值第 " + (i + 1) + " 条" + (label.isEmpty() ? "" : "「" + label + "」"), mod.get("when"));
        }
        for (String key : new String[]{GOOD, BAD}) for (String at : DICE) {
            JsonNode list = config.path(key).path(at);
            for (int i = 0; i < list.size(); i++) {
                out.put(("mid".equals(at) ? "路上" : "结尾") + (GOOD.equals(key) ? "优势" : "劣势") + "第 " + (i + 1) + " 条", list.get(i));
            }
        }
        return out;
    }

    /** 条件里提到的站、背包里的东西,支线选项送的东西,主题里要真有。 */
    static List<String> publishProblems(DiceRunRules c, CmsTopic topic, List<CmsTopicNode> nodes) {
        List<String> out = new ArrayList<String>();
        ObjectNode theme;
        try {
            theme = ThemeRuntimeConfig.parse(topic.getThemeRuntimeConfigJson());
        } catch (IllegalArgumentException broken) {
            return out; // 背包配置坏了由它自己那一道检查去报
        }
        for (JsonNode effect : sideEffects(c)) {
            if ("ADD_ITEM".equals(effect.path("op").asText()) && (theme == null || !hasItem(theme, effect.path("itemId").asText()))) {
                out.add(DiceRunRules.problem("支线的题", "选项送的「" + effect.path("itemId").asText() + "」背包里没有这样东西"));
            }
        }
        if (c.odds == null) return out;
        Set<Long> stops = new HashSet<Long>();
        for (CmsTopicNode node : nodes) stops.add(node.getId());
        for (Map.Entry<String, JsonNode> row : c.odds.rows().entrySet()) {
            Set<Long> used = new LinkedHashSet<Long>();
            stops(row.getValue(), used);
            used.removeAll(stops);
            if (!used.isEmpty()) out.add(DiceRunRules.problem(row.getKey(), "用到的站已经不在路线里，请重新选站"));
            try {
                ThemeRuntimeConfig.assertItemReferences(row.getValue(), theme);
            } catch (IllegalArgumentException missing) {
                out.add(DiceRunRules.problem(row.getKey(), missing.getMessage()));
            }
        }
        return out;
    }

    private static boolean hasItem(JsonNode theme, String id) {
        for (JsonNode item : theme.path("items")) if (id.equals(item.path("id").asText())) return true;
        return false;
    }

    /** 支线剧情选择的选项带的效果。别的题型不结。 */
    private static List<JsonNode> sideEffects(DiceRunRules c) {
        List<JsonNode> out = new ArrayList<JsonNode>();
        JsonNode question = c.hasSideQuestion ? c.sideQuestion() : NODES.objectNode();
        if (!DiceRunSide.STORY_KIT.equals(question.path("kit").asText())) return out;
        for (JsonNode step : question.path("config").path("steps")) {
            for (JsonNode option : step.path("options")) for (JsonNode effect : option.path("effects")) out.add(effect);
        }
        return out;
    }

    private static void stops(JsonNode node, Set<Long> out) {
        if (node.path("nodeId").isIntegralNumber()) out.add(node.get("nodeId").asLong());
        String[] parts = node.path("var").asText("").split("\\.");
        if (parts.length > 2 && "sys".equals(parts[0]) && parts[2].matches("[1-9][0-9]{0,17}")) out.add(Long.valueOf(parts[2]));
        for (JsonNode child : node) if (child.isContainerNode()) stops(child, out);
    }

    /**
     * 条件里用到、支线选项要写、主题里却没有的标签和变量。known 是登记过的键、别处会打的标签;
     * 自己掷完打的、支线选项打的、主题属性里的,这里自己认。
     */
    static List<String> unknownKeys(String journeyRulesJson, Set<String> known) {
        List<String> out = new ArrayList<String>();
        JsonNode rules = DiceRunRules.tree(journeyRulesJson);
        DiceRunRules c = DiceRunRules.published(journeyRulesJson);
        if (c == null) return out;
        Set<String> all = new HashSet<String>(known);
        for (JsonNode one : rules.path("attributes")) all.add(one.path("key").asText());
        for (JsonNode effect : sideEffects(c)) {
            if ("ADD_TAG".equals(effect.path("op").asText())) all.add(effect.path("value").asText());
        }
        for (JsonNode effect : sideEffects(c)) {
            String key = effect.path("var").asText("");
            if (!key.isEmpty() && !key.startsWith("sys.") && !all.contains(key)) out.add(DiceRunRules.problem("支线的题", "选项要写的「" + key + "」主题里没有登记"));
        }
        if (c.odds == null) return out;
        for (JsonNode pair : c.odds.config.path(TAGS)) for (JsonNode tag : pair) all.add(tag.asText());
        for (Map.Entry<String, JsonNode> row : c.odds.rows().entrySet()) {
            for (String key : StateKeyRefs.collectWhen(row.getValue())) {
                if (!all.contains(key)) out.add(DiceRunRules.problem(row.getKey(), "用到的「" + key + "」主题里没有，玩家永远得不到"));
            }
        }
        return out;
    }

    /** 有没有条件要拿去和登记过的键对。没有就不用查库。 */
    static boolean asksKeys(DiceRunRules c) {
        if (c == null) return false;
        for (JsonNode effect : sideEffects(c)) if (effect.has("var")) return true;
        if (c.odds == null) return false;
        for (JsonNode when : c.odds.rows().values()) if (!StateKeyRefs.collectWhen(when).isEmpty()) return true;
        return false;
    }

    /** 支线剧情选择里,从 step 这一步选的那一项。没有是空的。 */
    public static JsonNode option(JsonNode question, String step, String option) {
        for (JsonNode one : question.path("config").path("steps")) {
            if (!step.equals(one.path("id").asText())) continue;
            for (JsonNode own : one.path("options")) if (option.equals(own.path("id").asText())) return own;
        }
        return NODES.objectNode();
    }
}
