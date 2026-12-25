package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.JourneyRules;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** 掷骰一局的配置:字段、规范化、冻结读取、发布前检查。例子用《最后一件失物》。 */
class DiceRunRulesTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final JourneyRulesValidator validator = new JourneyRulesValidator();

    // ---- 规范化 ----

    @Test
    void theShortestConfigGetsEveryNumberAndNothingElse() throws Exception {
        assertEquals("{\"enabled\":true,\"startNeed\":11,\"midNeed\":16,\"endNeed\":22,\"afterStop\":3,\"afterLine\":1,"
                + "\"heal\":{\"hp\":2,\"sta\":3,\"hits\":3}}", clean("{\"enabled\":true}").toString());
    }

    @Test
    void offOrMissingLeavesNoFieldAtAll() throws Exception {
        String plain = validator.validateAndNormalize("{\"schemaVersion\":1,\"checkEnabled\":true}");
        for (String dice : new String[] {"null", "{}", "{\"enabled\":false}", "{\"enabled\":null}"}) {
            assertEquals(plain, validator.validateAndNormalize("{\"schemaVersion\":1,\"checkEnabled\":true,\"diceRun\":" + dice + "}"), dice);
        }
    }

    @Test
    void turningItOffKeepsWhatWasWrittenButPlaysAsIfItWereNotThere() throws Exception {
        String on = validator.validateAndNormalize(rules("{\"enabled\":true,\"clue\":\"票根\",\"afterStop\":9,\"afterChapter\":\"12\",\"afterKey\":\"p1\"}"));
        String off = validator.validateAndNormalize(on.replace("\"diceRun\":{\"enabled\":true", "\"diceRun\":{\"enabled\":false"));
        assertEquals(on, off.replace("\"diceRun\":{\"enabled\":false", "\"diceRun\":{\"enabled\":true"), "只差开关");
        assertEquals(off, validator.validateAndNormalize(off));
        // 关着的时候可以开老检定;打开就只能留一个
        assertTrue(validator.validateAndNormalize(off.replace("\"checkEnabled\":false", "\"checkEnabled\":true")).contains("票根"));

        assertNull(DiceRunRules.published(off));
        String plain = validator.validateAndNormalize("{\"schemaVersion\":1}");
        assertEquals(JSON.valueToTree(JourneyRules.parse(plain)).toString(), JSON.valueToTree(JourneyRules.parse(off)).toString(), "冻结进局的和没写过一样");
        assertEquals(JourneyInitialState.publicRules(plain), JourneyInitialState.publicRules(off), "主题详情和没写过一样");
        CmsTopic topic = new CmsTopic();
        topic.setJourneyRulesJson(off);
        assertEquals(Collections.emptyList(), DiceRunRules.publishProblems(topic, stops(), chapters()), "关着不查站号");
        Map<Long, Long> map = Collections.singletonMap(12L, 912L);
        assertEquals(off.replace("\"afterChapter\":\"12\"", "\"afterChapter\":\"912\""), DiceRunRules.remapChapters(off, map), "复制主题时章照样跟着换");
    }

    @Test
    void trimsDropsUnknownAndEmptyAndIsStable() throws Exception {
        String raw = "{\"enabled\":true,\"clue\":\"  伞柄上刻着名字\\r\\n第二行 \",\"lead\":\"   \",\"secret\":\"不认识\","
                + "\"win\":[\" 伞还回去了 \",\"\",\"  \"],\"lose\":[],\"bad\":[{\"endingId\":\" E1 \",\"lines\":[\" 雨停了 \"],\"x\":1},"
                + "{\"endingId\":\"\",\"lines\":[]}],\"side\":{\"title\":\"\",\"lines\":[],\"gift\":\"\"},"
                + "\"afterChapter\":12,\"afterKey\":\" p2 \",\"luckStops\":[3,1,3]}";
        ObjectNode once = clean(raw);
        assertEquals("伞柄上刻着名字\n第二行", once.path("clue").asText());
        assertEquals("[\"伞还回去了\"]", once.path("win").toString());
        assertEquals("[{\"endingId\":\"E1\",\"lines\":[\"雨停了\"]}]", once.path("bad").toString());
        assertEquals("12", once.path("afterChapter").textValue());
        assertEquals("p2", once.path("afterKey").asText());
        assertEquals("[1,3]", once.path("luckStops").toString());
        for (String gone : new String[] {"lead", "secret", "lose", "side"}) assertFalse(once.has(gone), gone);
        assertEquals(once.toString(), clean(raw).toString());
        assertEquals(once.toString(), clean(once.toString()).toString());

        String stored = validator.validateAndNormalize(rules(raw));
        assertEquals(stored, validator.validateAndNormalize(stored));
        // 冻结时整份从对象再写成字,读回来还是同一份
        JsonNode frozen = JSON.valueToTree(JourneyRules.parse(stored));
        assertEquals(once, frozen.get("diceRun"));
        assertEquals(once, JSON.valueToTree(JourneyRules.parse(frozen.toString())).get("diceRun"));
    }

    @Test
    void everyNumberHasItsRange() throws Exception {
        Object[][] fields = {{"startNeed", 5, 20, "开局要掷到"}, {"midNeed", 8, 26, "路上要凑到"}, {"endNeed", 8, 30, "结尾要凑到"},
                {"afterStop", 1, 999, "第几站之后"}, {"afterLine", 1, 999, "第几段之后"}};
        for (Object[] f : fields) {
            String key = (String) f[0];
            int min = (Integer) f[1];
            int max = (Integer) f[2];
            assertEquals(min, clean("{\"enabled\":true,\"" + key + "\":" + min + "}").path(key).asInt());
            assertEquals(max, clean("{\"enabled\":true,\"" + key + "\":" + max + "}").path(key).asInt());
            for (String wrong : new String[] {"" + (min - 1), "" + (max + 1), "7.5", "\"11\"", "true", "4294967307"}) {
                refused((String) f[3], "{\"enabled\":true,\"" + key + "\":" + wrong + "}");
            }
        }
        Object[][] heals = {{"hp", 5, "撞回几颗"}, {"sta", 5, "撞回几格"}, {"hits", 6, "撞几下"}};
        for (Object[] f : heals) {
            assertEquals(1, clean("{\"enabled\":true,\"heal\":{\"" + f[0] + "\":1}}").path("heal").path((String) f[0]).asInt());
            assertEquals(f[1], clean("{\"enabled\":true,\"heal\":{\"" + f[0] + "\":" + f[1] + "}}").path("heal").path((String) f[0]).asInt());
            refused((String) f[2], "{\"enabled\":true,\"heal\":{\"" + f[0] + "\":0}}");
            refused((String) f[2], "{\"enabled\":true,\"heal\":{\"" + f[0] + "\":" + ((Integer) f[1] + 1) + "}}");
        }
    }

    @Test
    void textLengthsAndShapesAreExplainedByFieldName() throws Exception {
        for (String key : new String[] {"lead", "sayStart", "sayMid", "sayEnd", "clue", "miss"}) {
            assertEquals(600, clean("{\"enabled\":true,\"" + key + "\":\"" + zi(600) + "\"}").path(key).asText().length());
            refused("最多 600 字，现在 601 字", "{\"enabled\":true,\"" + key + "\":\"" + zi(601) + "\"}");
            refused("要填文字", "{\"enabled\":true,\"" + key + "\":5}");
        }
        for (String key : new String[] {"win", "lose"}) {
            clean("{\"enabled\":true,\"" + key + "\":[\"" + zi(300) + "\",\"" + zi(299) + "\"]}");
            refused("最多 600 字", "{\"enabled\":true,\"" + key + "\":[\"" + zi(300) + "\",\"" + zi(300) + "\"]}");
            refused("重新填", "{\"enabled\":true,\"" + key + "\":\"不是数组\"}");
        }
        unfinished("还没填", "{\"enabled\":true,\"side\":{\"lines\":[\"有故事没名字\"]}}");
        unfinished("至少写一段", "{\"enabled\":true,\"side\":{\"title\":\"旧票根\"}}");
        refused("最多 40 字", "{\"enabled\":true,\"side\":{\"title\":\"" + zi(41) + "\",\"lines\":[\"一段\"]}}");
        unfinished("没选是哪个结局", "{\"enabled\":true,\"bad\":[{\"lines\":[\"一段\"]}]}");
        refused("写了两份", "{\"enabled\":true,\"bad\":[{\"endingId\":\"E1\",\"lines\":[\"一\"]},{\"endingId\":\"E1\",\"lines\":[\"二\"]}]}");
        unfinished("还要选这一章里的一段", "{\"enabled\":true,\"afterChapter\":\"12\"}");
        refused("开关", "{\"enabled\":\"yes\"}");
    }

    @Test
    void missingNullAndEmptyStopsStayThreeDifferentThings() throws Exception {
        for (String key : new String[] {"staStops", "luckStops", "itemStops"}) {
            assertFalse(clean("{\"enabled\":true}").has(key));
            ObjectNode every = clean("{\"enabled\":true,\"" + key + "\":null}");
            assertTrue(every.has(key) && every.get(key).isNull());
            assertEquals("[]", clean("{\"enabled\":true,\"" + key + "\":[]}").get(key).toString());
            for (String value : new String[] {"null", "[]", "[2]"}) {
                String stored = validator.validateAndNormalize(rules("{\"enabled\":true,\"" + key + "\":" + value + "}"));
                JsonNode frozen = JSON.valueToTree(JourneyRules.parse(stored)).get("diceRun");
                assertEquals(value, frozen.get(key).toString());
            }
            refused("重新选站", "{\"enabled\":true,\"" + key + "\":[0]}");
            refused("重新选站", "{\"enabled\":true,\"" + key + "\":[\"2\"]}");
        }
        assertNull(read("{\"enabled\":true}").staStops);
        assertNull(read("{\"enabled\":true,\"staStops\":null}").staStops);
        assertEquals(Collections.emptyList(), read("{\"enabled\":true,\"staStops\":[]}").staStops);
        assertEquals(Collections.emptyList(), read("{\"enabled\":true}").safeStops);
        assertFalse(clean("{\"enabled\":true,\"safeStops\":null}").has("safeStops"));
    }

    @Test
    void theOldCheckAndTheDiceCannotBothBeOn() {
        IllegalArgumentException both = assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(
                "{\"schemaVersion\":1,\"checkEnabled\":true,\"diceRun\":{\"enabled\":true}}"));
        assertEquals("掷骰和原来的 d20 检定只能开一个，请关掉其中一个", both.getMessage());
    }

    @Test
    void theLongestConfigFitsAndOthersKeepTheOldCap() throws Exception {
        String full = zi(600);
        StringBuilder bad = new StringBuilder();
        for (int i = 0; i < 6; i++) bad.append(i == 0 ? "" : ",").append("{\"endingId\":\"E" + i + "\",\"lines\":[\"" + full + "\"]}");
        String dice = "{\"enabled\":true,\"lead\":\"" + full + "\",\"sayStart\":\"" + full + "\",\"sayMid\":\"" + full + "\",\"sayEnd\":\"" + full
                + "\",\"clue\":\"" + full + "\",\"miss\":\"" + full + "\",\"side\":{\"title\":\"" + zi(40) + "\",\"lines\":[\"" + full + "\"],\"gift\":\"" + full
                + "\",\"question\":" + question("order") + "},\"win\":[\"" + full + "\"],\"lose\":[\"" + full + "\"],\"bad\":[" + bad + "]}";
        String stored = validator.validateAndNormalize(rules(dice));
        assertTrue(stored.getBytes(StandardCharsets.UTF_8).length > 16 * 1024);
        assertEquals(stored, validator.validateAndNormalize(stored));
        String padding = "\"note\":\"" + zi(6000) + "\"";
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize("{\"schemaVersion\":1," + padding + "}"));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(
                "{\"schemaVersion\":1," + padding + ",\"diceRun\":{\"enabled\":false}}"));
    }

    // ---- 支线的题 ----

    @Test
    void allSevenKindsPassTheExistingCheckAndKeepTheirAnswers() throws Exception {
        for (String kind : new String[] {"choice", "image", "spell", "spellPool", "order", "match", "sorting", "story"}) {
            String raw = side(question(kind));
            ObjectNode once = clean(raw);
            JsonNode q = once.path("side").path("question");
            assertEquals(JSON.readTree(question(kind)).path("kind"), q.path("kind"), kind);
            assertTrue(q.path("config").path("enabled").asBoolean(), kind);
            assertEquals(once.toString(), clean(once.toString()).toString(), kind);
            assertEquals(q, read(raw).sideQuestion(), kind);
        }
        assertEquals("[\"a\",\"b\"]", read(side(question("order"))).sideQuestion().path("config").path("answerOrder").toString());
    }

    @Test
    void aWrongQuestionSaysWhatToFix() throws Exception {
        refused("题型只能选", side("{\"kind\":\"shake\",\"kit\":\"shake\",\"config\":{}}"));
        refused("对不上", side("{\"kind\":\"order\",\"kit\":\"match\",\"config\":{}}"));
        unfinished("题目还没填", side("{\"kind\":\"order\",\"kit\":\"sort\"}"));
        unfinished("排序题题干不能为空", side("{\"kind\":\"order\",\"kit\":\"sort\",\"config\":{}}"));
        unfinished("每个选项都要有图", side(question("choice").replace("\"choice\"", "\"image\"")));
        unfinished("选择题的选项不带图", side(question("image").replace("\"kind\":\"image\"", "\"kind\":\"choice\"")));
        unfinished("选择题要填选项", side("{\"kind\":\"choice\",\"kit\":\"qa\",\"config\":{\"mode\":\"TYPE\",\"title\":\"伞是谁的\",\"answerText\":\"他\"}}"));
    }

    @Test
    void theOrderWordIsOneToSixCharacters() throws Exception {
        String order = question("order");
        assertEquals("等她来", clean(side(order.replace("\"prompt\"", "\"word\":\" 等她来 \",\"prompt\""))).at("/side/question/config/word").asText());
        assertFalse(clean(side(order.replace("\"prompt\"", "\"word\":\" \",\"prompt\""))).at("/side/question/config").has("word"));
        refused("最多 6 个字", side(order.replace("\"prompt\"", "\"word\":\"一二三四五六七\",\"prompt\"")));
        assertEquals("一二三四五六", DiceRunRules.word(JSON.readTree("{\"word\":\"一二三四五六\"}")));
        assertNull(DiceRunRules.word(JSON.readTree("{}")));
        // 站点上的排序题走同一条规则
        String station = "{\"schemaVersion\":1,\"sort\":" + JSON.readTree(order).get("config").toString().replace("{\"prompt\"", "{\"enabled\":true,\"word\":\"等她来\",\"prompt\"") + "}";
        assertTrue(new AdvancedGameConfigValidator().validateAndNormalize(station).contains("\"word\":\"等她来\""));
        assertTrue(assertThrows(IllegalArgumentException.class, () -> new AdvancedGameConfigValidator()
                .validateAndNormalize(station.replace("等她来", "一二三四五六七"))).getMessage().contains("最多 6 个字"));
    }

    @Test
    void theQuestionKeepsItsTitleAndReplies() throws Exception {
        String spell = question("spellPool").replace("\"kit\"", "\"q\":\" 票根上写着什么 \",\"ok\":\"她在等你。\",\"no\":\"再想想。\",\"kit\"");
        JsonNode q = clean(side(spell)).at("/side/question");
        assertEquals("票根上写着什么", q.path("q").asText());
        assertEquals("她在等你。", q.path("ok").asText());
        assertEquals("再想想。", q.path("no").asText());
        assertEquals(clean(side(spell)).toString(), clean(clean(side(spell)).toString()).toString());
        JsonNode bare = clean(side(question("order").replace("\"kit\"", "\"ok\":\" \",\"no\":null,\"kit\""))).at("/side/question");
        assertFalse(bare.has("q") || bare.has("ok") || bare.has("no"));
        refused("最多 60 字", side(spell.replace("票根上写着什么", zi(61))));
        refused("最多 300 字", side(spell.replace("她在等你。", zi(301))));
        refused("最多 300 字", side(spell.replace("再想想。", zi(301))));
    }

    @Test
    void theQuestionHandedOutIsACopy() {
        DiceRunRules c = read(side(question("order")));
        ((ObjectNode) c.sideQuestion()).removeAll();
        assertEquals("order", c.sideQuestion().path("kind").asText());
        assertThrows(UnsupportedOperationException.class, () -> c.sideLines.add("加一段"));
    }

    // ---- 读取 ----

    @Test
    void frozenNeverLooksAnywhereButTheSnapshot() throws Exception {
        ObjectNode snapshot = JSON.createObjectNode();
        snapshot.set("journeyRules", JSON.readTree(rules("{\"enabled\":true,\"startNeed\":9,\"clue\":\"票根\"}")));
        assertEquals(9, DiceRunRules.frozen(snapshot.toString()).startNeed);
        for (String none : new String[] {null, "", "{}", "坏的", "{\"journeyRules\":{\"schemaVersion\":1}}",
                "{\"journeyRules\":{\"schemaVersion\":1,\"diceRun\":{\"enabled\":false}}}"}) {
            assertNull(DiceRunRules.frozen(none), none);
        }
        assertNull(DiceRunRules.published(null));
        assertNull(DiceRunRules.published("{\"schemaVersion\":1}"));
    }

    @Test
    void emptyWordsFallBackToTheContractDefaults() {
        DiceRunRules c = read("{\"enabled\":true,\"startNeed\":13}");
        assertEquals("跟我摇骰子\n决定你的点数", c.lead);
        assertEquals("掷到 13，我给你看样东西。", c.sayStart);
        assertEquals("那边好像有东西，要不要看看？", c.sayMid);
        assertEquals("", c.sayEnd, "结尾那句没有默认");
        assertEquals("阿蓬绕了一圈回来，什么也没找着。", DiceRunRules.text(c.miss, "peng"));
        assertEquals("豆芽绕了一圈回来，什么也没找着。", DiceRunRules.text(c.miss, "douya"));
        assertEquals("阿蓬", DiceRunRules.petName("没见过"));
        assertNull(DiceRunRules.text(null, "peng"));
        assertFalse(c.hasClue || c.hasSide || c.hasSideQuestion);
        assertEquals("", c.clue);
        assertTrue(c.win.isEmpty() && c.lose.isEmpty() && c.bad.isEmpty() && c.sideLines.isEmpty());
        DiceRunRules own = read("{\"enabled\":true,\"sayMid\":\"听，铃响了。\",\"bad\":[{\"endingId\":\"E1\",\"lines\":[\"伞留在了站台\"]}]}");
        assertEquals("听，铃响了。", own.sayMid);
        assertEquals(Arrays.asList("伞留在了站台"), own.bad.get("E1"));
    }

    // ---- 支线的提示、每一站的宠物模式 ----

    @Test
    void theSideQuestionKeepsTwoHints() throws Exception {
        String asked = question("order").replaceFirst("\\{", "{\"hints\":[\" 先看票根 \",\"\",\"再看钟\"],");
        assertEquals("[\"先看票根\",\"再看钟\"]", clean(side(asked)).path("side").path("question").path("hints").toString());
        assertEquals(Arrays.asList("先看票根", "再看钟"), read(side(asked)).sideHints);
        assertTrue(read(side(question("order"))).sideHints.isEmpty());
        assertFalse(clean(side(question("order"))).toString().contains("hints"));
        refused("最多两条", side(asked.replace("\"\"", "\"多一条\"")));
        refused("120", side(asked.replace("再看钟", zi(121))));
    }

    @Test
    void everyPetStopIsKeptAsWritten() throws Exception {
        String stops = "{\"2\":{\"thing\":\"rail\",\"part\":\"rope\",\"play\":\"catch\",\"count\":7,\"item\":\"note\"},"
                + "\"4\":{\"word\":\"旧站台\",\"play\":\"ask\",\"ask\":{\"open\":\"问吧。\",\"items\":[{\"q\":\"伞呢？\",\"say\":\"在那边。\","
                + "\"back\":[{\"t\":\"谢谢\",\"say\":\"不谢。\"}],\"give\":{\"id\":\"cake\",\"name\":\"桂花糕\",\"stat\":\"sta\",\"d\":2}}]}},"
                + "\"11\":{\"play\":\"d20\",\"dc\":12}}";
        ObjectNode once = clean("{\"enabled\":true,\"petPaper\":\"card\",\"petStops\":" + stops + "}");
        assertEquals(JSON.readTree(stops), once.path("petStops"));
        assertEquals(once.toString(), clean(once.toString()).toString());
        DiceRunRules c = read(once.toString());
        assertEquals("card", c.petPaper);
        assertEquals(Arrays.asList(2, 4, 11), new ArrayList<Integer>(c.petStops.keySet()));
        assertEquals("rail", c.petStops.get(2).path("thing").asText());
        assertNull(read("{\"enabled\":true}").petStops);
        assertFalse(clean("{\"enabled\":true,\"petStops\":{\"3\":{}}}").has("petStops"));
        assertTrue(only(problems("\"afterStop\":1,\"petStops\":" + stops)).contains("第 11 站"));
    }

    @Test
    void aWrongPetStopSaysWhichStop() throws Exception {
        for (String wrong : new String[] {"{\"thing\":\"没这样东西\"}", "{\"thing\":\"rail\",\"word\":\"站\"}", "{\"word\":\"五个字太长\"}",
                "{\"play\":\"turn\",\"count\":5}", "{\"play\":\"catch\",\"count\":21}", "{\"play\":\"catch\",\"dc\":9}", "{\"play\":\"d20\",\"dc\":21}",
                "{\"play\":\"catch\",\"cover\":\"tree\"}", "{\"play\":\"hide\",\"cover\":\"rail\"}", "{\"play\":\"ask\",\"ask\":\"问\"}",
                "{\"play\":\"ask\",\"ask\":{\"items\":\"问\"}}",
                "{\"play\":\"ask\",\"ask\":{\"items\":[{\"q\":\"一\",\"say\":\"二\",\"give\":{\"id\":\"a\",\"name\":\"糕\",\"img\":\"http://example.com/a.png\"}}]}}"}) {
            refused("第 4 站的宠物模式", "{\"enabled\":true,\"petStops\":{\"4\":" + wrong + "}}");
        }
        for (String half : new String[] {"{\"play\":\"ask\"}", "{\"play\":\"ask\",\"ask\":{\"open\":\"问吧。\"}}", "{\"play\":\"ask\",\"ask\":{\"items\":[]}}",
                "{\"play\":\"ask\",\"ask\":{\"items\":[{\"q\":\"只问不答\"}]}}", "{\"play\":\"ask\",\"ask\":{\"items\":[{\"q\":\"一\",\"say\":\"二\",\"back\":[{\"t\":\"谢谢\"}]}]}}",
                "{\"play\":\"ask\",\"ask\":{\"items\":[{\"q\":\"一\",\"say\":\"二\",\"give\":{\"id\":\"a\"}}]}}"}) {
            unfinished("第 4 站的宠物模式问话", "{\"enabled\":true,\"petStops\":{\"4\":" + half + "}}");
        }
        refused("每一站的宠物模式", "{\"enabled\":true,\"petStops\":{\"0\":{}}}");
        refused("宠物模式的纸", "{\"enabled\":true,\"petPaper\":\"wood\"}");
    }

    // ---- 加值、念头、优劣势、掷完打标签 ----

    private static final String LETTER = "{\"op\":\"HAS_TAG\",\"value\":\"tag.kept_letter\"}";

    private static String mod(String fields) { return "{\"enabled\":true,\"mods\":[{\"label\":\"收着那封信\",\"value\":1,\"when\":" + LETTER + "}," + fields + "]}"; }

    @Test
    void whatALostRollGivesIsKeptAsWritten() throws Exception {
        String raw = "{\"enabled\":true,\"loseGive\":{\"mid\":{\"id\":\"umbrella\",\"name\":\" 还回来的伞 \",\"x\":1},\"end\":{\"id\":\"postcard\",\"name\":\"对岸寄来的明信片\"}},"
                + "\"sayEndIf\":{\"ok\":\" 那张纸条，我看了三遍呢。 \",\"no\":\"那把伞是我拖出来的，你记得吧。\"}}";
        ObjectNode once = clean(raw);
        assertEquals("{\"mid\":{\"id\":\"umbrella\",\"name\":\"还回来的伞\"},\"end\":{\"id\":\"postcard\",\"name\":\"对岸寄来的明信片\"}}", once.get("loseGive").toString());
        assertEquals("{\"ok\":\"那张纸条，我看了三遍呢。\",\"no\":\"那把伞是我拖出来的，你记得吧。\"}", once.get("sayEndIf").toString());
        assertEquals(once.toString(), clean(once.toString()).toString());
        for (String empty : new String[] {"null", "{}", "{\"mid\":null}"}) assertFalse(clean("{\"enabled\":true,\"loseGive\":" + empty + "}").has("loseGive"), empty);
        for (String empty : new String[] {"null", "{}", "{\"ok\":\"  \"}"}) assertFalse(clean("{\"enabled\":true,\"sayEndIf\":" + empty + "}").has("sayEndIf"), empty);
    }

    @Test
    void aWrongLostRollGiftIsRefused() throws Exception {
        String ask = "\"petStops\":{\"4\":{\"play\":\"ask\",\"ask\":{\"items\":[{\"q\":\"一\",\"say\":\"二\",\"give\":{\"id\":\"letter9\",\"name\":\"信\"}}]}}},";
        for (String id : new String[] {"cake", "ticket", "stamp", "letter9"}) {
            refused("「路上掷输给的东西」：编号和别的东西重了（" + id + "）", "{\"enabled\":true," + ask + "\"loseGive\":{\"mid\":{\"id\":\"" + id + "\",\"name\":\"伞\"}}}");
        }
        refused("「结尾掷输给的东西」：编号和别的东西重了", "{\"enabled\":true,\"loseGive\":{\"mid\":{\"id\":\"a\",\"name\":\"伞\"},\"end\":{\"id\":\"a\",\"name\":\"信\"}}}");
        refused("是留着的", "{\"enabled\":true,\"loseGive\":{\"mid\":{\"id\":\"a\",\"name\":\"伞\",\"stat\":\"hp\",\"d\":1}}}");
        refused("最多 12 字", "{\"enabled\":true,\"loseGive\":{\"mid\":{\"id\":\"a\",\"name\":\"" + zi(13) + "\"}}}");
        for (String key : new String[] {"loseGive", "sayEndIf"}) refused("内容不对", "{\"enabled\":true,\"" + key + "\":[]}");
        refused("最多 600 字", "{\"enabled\":true,\"sayEndIf\":{\"no\":\"" + zi(601) + "\"}}");
        assertTrue(String.join("", DiceRunRules.unfinished(rules("{\"enabled\":true,\"loseGive\":{\"mid\":{\"id\":\"a\"}}}"))).contains("还没填名字"));
    }

    @Test
    void theOldD20PiecesAreKeptAndStable() throws Exception {
        String raw = "{\"enabled\":true,\"bonusCap\":6,\"thoughtBonus\":1,\"mods\":[{\"label\":\" 店主不信你 \",\"value\":-1,\"at\":[\"end\",\"mid\"],\"x\":1,"
                + "\"when\":{\"op\":\"AND\",\"conditions\":[" + LETTER + ",{\"op\":\"NODE_COMPLETED\",\"nodeId\":\"30\"}]}}],"
                + "\"advantageIf\":{\"mid\":[{\"op\":\"NOT\",\"condition\":" + LETTER + ",\"label\":\"门没锁\"}],\"end\":[]},\"disadvantageIf\":{\"mid\":[]},"
                + "\"outcomeTags\":{\"mid\":{\"ok\":\"tag.lost_item_found\",\"no\":\"\"},\"end\":{}}}";
        ObjectNode once = clean(raw);
        assertEquals("[{\"label\":\"店主不信你\",\"value\":-1,\"at\":[\"mid\",\"end\"],\"when\":{\"op\":\"AND\",\"conditions\":[" + LETTER + ",{\"op\":\"NODE_COMPLETED\",\"nodeId\":30}]}}]", once.get("mods").toString());
        assertEquals("{\"mid\":[{\"op\":\"NOT\",\"condition\":" + LETTER + ",\"label\":\"门没锁\"}]}", once.get("advantageIf").toString());
        assertFalse(once.has("disadvantageIf"));
        assertEquals("{\"mid\":{\"ok\":\"tag.lost_item_found\"}}", once.get("outcomeTags").toString());
        assertEquals(once.toString(), clean(once.toString()).toString());
        assertEquals(once.toString(), JSON.valueToTree(JourneyRules.parse(validator.validateAndNormalize(rules(raw)))).get("diceRun").toString(), "冻进快照的是同一份");
        assertNotNull(read(once.toString()).odds);
        // 空的、没写的一样都不出来,读出来也当没有
        String empty = "{\"enabled\":true,\"mods\":[],\"bonusCap\":null,\"advantageIf\":{},\"outcomeTags\":{\"mid\":{}}}";
        assertEquals(clean("{\"enabled\":true}").toString(), clean(empty).toString());
        assertNull(read("{\"enabled\":true}").odds);
    }

    @Test
    void aWrongD20PieceSaysWhichOne() throws Exception {
        for (String wrong : new String[] {"0", "7", "1.5", "\"6\""}) refused("「加值封顶」：填 1 到 6", "{\"enabled\":true,\"bonusCap\":" + wrong + "}");
        for (String wrong : new String[] {"0", "4", "-1"}) refused("「每个想通的念头加」：填 1 到 3", "{\"enabled\":true,\"thoughtBonus\":" + wrong + "}");
        for (String wrong : new String[] {"0", "4", "-4", "1.5", "\"1\""}) {
            refused("「加值第 2 条「店主不信你」」：填 -3 到 3 的整数，不能是 0", mod("{\"label\":\"店主不信你\",\"value\":" + wrong + ",\"when\":" + LETTER + "}"));
        }
        refused("「加值第 2 条」：和第 1 条都叫「收着那封信」", mod("{\"label\":\"收着那封信\",\"value\":2,\"when\":" + LETTER + "}"));
        refused("「加值第 2 条」：名字", mod("{\"label\":\"" + zi(13) + "\",\"value\":2,\"when\":" + LETTER + "}"));
        clean(mod("{\"label\":\"" + zi(12) + "\",\"value\":2,\"when\":" + LETTER + "}"));
        refused("「加值第 2 条「甲」」：只能加在", mod("{\"label\":\"甲\",\"value\":2,\"at\":[\"start\"],\"when\":" + LETTER + "}"));
        refused("「加值第 2 条「甲」」：条件 的 tag 值", mod("{\"label\":\"甲\",\"value\":2,\"when\":{\"op\":\"HAS_TAG\",\"value\":\"letter\"}}"));
        refused("「加值第 2 条「甲」」：条件 的 var", mod("{\"label\":\"甲\",\"value\":2,\"when\":{\"op\":\"GTE\",\"var\":\"trust.keeper\",\"value\":1}}"));
        refused("「结尾劣势第 2 条」：条件 的 op", "{\"enabled\":true,\"disadvantageIf\":{\"end\":[" + LETTER + ",{\"op\":\"MAYBE\"}]}}");
        refused("「路上优势第 1 条」：名字", "{\"enabled\":true,\"advantageIf\":{\"mid\":[" + LETTER.replace("}", ",\"label\":\"" + zi(13) + "\"}") + "]}}");
        refused("「结尾没掷过打的标签」", "{\"enabled\":true,\"outcomeTags\":{\"end\":{\"no\":\"tag.Light\"}}}");
        unfinished("「加值第 2 条」：还没写名字", mod("{\"value\":2,\"when\":" + LETTER + "}"));
        unfinished("「加值第 2 条「甲」」：还没填加几", mod("{\"label\":\"甲\",\"when\":" + LETTER + "}"));
        unfinished("「加值第 2 条「甲」」：还没选什么时候加", mod("{\"label\":\"甲\",\"value\":2}"));
    }

    @Test
    void conditionsMustPointAtThingsTheTopicHas() throws Exception {
        String at = "\"afterStop\":1,\"advantageIf\":{\"mid\":[%s]}";
        assertEquals(Collections.emptyList(), problems(String.format(at, "{\"op\":\"NODE_COMPLETED\",\"nodeId\":30}")));
        assertTrue(only(problems(String.format(at, "{\"op\":\"NOT\",\"condition\":{\"op\":\"NODE_COMPLETED\",\"nodeId\":31}}"))).contains("「路上优势第 1 条」：用到的站已经不在路线里"));
        assertTrue(only(problems(String.format(at, "{\"op\":\"GTE\",\"var\":\"sys.outcome.31\",\"value\":1}"))).contains("不在路线里"));
        assertTrue(only(problems(String.format(at, "{\"op\":\"ITEM_HELD\",\"itemId\":\"umbrella\",\"quantity\":1}"))).contains("「路上优势第 1 条」：条件引用的背包内容不存在"));
    }

    // ---- 没填完的草稿 ----

    /** 存得上、再读还在、再存一次不变;直接发布当场拒绝,从草稿发布时指出来。关着的不拦。 */
    private void unfinished(String part, String dice) throws Exception {
        String stored = validator.validateAndNormalize(rules(dice), false);
        assertEquals(stored, validator.validateAndNormalize(stored, false), dice);
        List<String> todo = DiceRunRules.unfinished(stored);
        assertTrue(todo.size() == 1 && todo.get(0).startsWith("掷骰设置「") && todo.get(0).contains(part), dice + " → " + todo);
        assertEquals(todo.get(0), assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(rules(dice), true), dice).getMessage());
        CmsTopic topic = new CmsTopic();
        topic.setJourneyRulesJson(stored);
        assertTrue(DiceRunRules.publishProblems(topic, stops(), chapters()).contains(todo.get(0)), dice);
        String off = stored.replaceFirst("\"diceRun\":\\{\"enabled\":true", "\"diceRun\":{\"enabled\":false");
        assertNotEquals(stored, off);
        assertEquals(off, validator.validateAndNormalize(off, true));
    }

    @Test
    void aHalfWrittenDraftKeepsEveryWordUntilItIsPublished() throws Exception {
        String half = "{\"enabled\":true,\"afterChapter\":\"12\",\"side\":{\"title\":\"旧票根\",\"question\":{\"kind\":\"order\",\"kit\":\"sort\",\"config\":"
                + "{\"prompt\":\"排一排\",\"items\":[{\"id\":\"a\",\"label\":\"买票\"}]},\"ok\":\"对了。\"}},\"bad\":[{\"lines\":[\"伞留在了站台\"]}]}";
        String stored = validator.validateAndNormalize(rules(half), false);
        JsonNode kept = JSON.readTree(stored).path("diceRun");
        assertEquals("旧票根", kept.at("/side/title").asText());
        assertEquals("排一排", kept.at("/side/question/config/prompt").asText());
        assertEquals("买票", kept.at("/side/question/config/items/0/label").asText());
        assertEquals("对了。", kept.at("/side/question/ok").asText());
        assertEquals("伞留在了站台", kept.at("/bad/0/lines/0").asText());
        CmsTopic topic = new CmsTopic();
        topic.setJourneyRulesJson(stored);
        String all = DiceRunRules.publishProblems(topic, stops(), chapters()).toString();
        for (String part : new String[] {"「骰子放在哪一段」", "「支线的故事」", "「支线的题」", "「结局的遗憾版」"}) assertTrue(all.contains(part), all);
        assertFalse(all.contains("已经没有了"), all);
    }

    @Test
    void aQuestionWithoutItsKindIsKeptButATooLongWordIsNot() throws Exception {
        unfinished("题型只能选", side("{\"config\":{\"prompt\":\"排一排\"}}"));
        unfinished("题型和题目内容对不上", side("{\"kind\":\"spell\",\"config\":{\"prompt\":\"票根\"}}"));
        refused("最多 6 个字", side("{\"kind\":\"order\",\"kit\":\"sort\",\"config\":{\"word\":\"一二三四五六七\"}}"));
        assertEquals(Collections.emptyList(), DiceRunRules.unfinished(validator.validateAndNormalize(rules(side(question("order"))), true)));
        assertNull(validator.validateAndNormalize(null, true));
    }

    // ---- 发布前 ----

    /** 站 id 的大小和作者排的顺序相反:30(第1站)、20(第2站)、10(第3站)、5(第4站,终点)。 */
    private static List<CmsTopicNode> stops() {
        return new ArrayList<CmsTopicNode>(Arrays.asList(stop(30, "失物招领处"), stop(20, "旧站台"), stop(10, "钟楼"), stop(5, "雨棚")));
    }

    /** 两章都有叫 p1 的段落。 */
    private static List<CmsTopicChapter> chapters() {
        return Arrays.asList(
                chapter(12, 2, "[" + node(10) + "," + text("p1") + "," + text("p2") + "," + node(5) + "," + text("p9") + "]"),
                chapter(11, 1, "[" + text("p0") + "," + node(30) + "," + text("p1") + "," + node(20) + "," + text("p3") + "]"));
    }

    @Test
    void aGoodRoutePublishes() throws Exception {
        assertEquals(Collections.emptyList(), problems("\"afterStop\":2,\"afterLine\":1,\"staStops\":[1,4],\"itemStops\":[]"));
        assertEquals(Collections.emptyList(), DiceRunRules.publishProblems(new CmsTopic(), stops(), chapters()));
    }

    /** 骰子可以放在一章的结语后面,也可以跨到下一章开头;结语不算第几段正文。 */
    @Test
    void theDiceCanSitAfterAChapterEndingOrAtTheNextOpening() throws Exception {
        List<CmsTopicChapter> two = Arrays.asList(
                chapter(11, 1, "[" + node(30) + "," + text("p1") + "," + node(20) + "," + text("p3") + ",{\"type\":\"cap\",\"cap\":\"end\",\"key\":\"c1\"}]"),
                chapter(12, 2, "[{\"type\":\"cap\",\"cap\":\"start\",\"key\":\"c0\"}," + text("p1") + "," + node(10) + "," + text("p2") + "," + node(5) + "]"));
        String at = "\"afterStop\":2,\"afterChapter\":\"%s\",\"afterKey\":\"%s\"";
        for (String[] good : new String[][] {{"11", "p3"}, {"11", "c1"}, {"12", "p1"}}) {
            assertEquals(Collections.emptyList(), DiceRunRules.publishProblems(topic(String.format(at, good[0], good[1]), null, null), stops(), two), good[1]);
        }
        assertTrue(only(DiceRunRules.publishProblems(topic(String.format(at, "12", "c0"), null, null), stops(), two)).contains("已经没有了"));
        assertEquals(Collections.emptyList(), DiceRunRules.publishProblems(topic("\"afterStop\":2,\"afterLine\":2", null, null), stops(), two));
        assertTrue(only(DiceRunRules.publishProblems(topic("\"afterStop\":2,\"afterLine\":3", null, null), stops(), two)).contains("没有第 3 段"));
    }

    /** 一块正文里第几段:一个换行就是一段,空行不算,和故事页拆段一样。 */
    @Test
    void theDiceCanSitAfterOneParagraphOfABlock() throws Exception {
        String at = "\"afterStop\":2,\"afterKey\":\"p3\"";
        assertFalse(clean("{\"enabled\":true," + at + "}").has("afterPara"), "没写就不写出来");
        assertFalse(clean("{\"enabled\":true," + at + ",\"afterPara\":null}").has("afterPara"));
        ObjectNode once = clean("{\"enabled\":true," + at + ",\"afterPara\":2}");
        assertEquals(2, once.path("afterPara").intValue());
        assertEquals(once.toString(), clean(once.toString()).toString());
        assertEquals(2, read(once.toString()).afterPara);
        for (String wrong : new String[] {"0", "-1", "1.5", "\"2\"", "true"}) refused("大于 0 的整数", "{\"enabled\":true," + at + ",\"afterPara\":" + wrong + "}");
        refused("先选一块正文", "{\"enabled\":true,\"afterStop\":2,\"afterPara\":1}");

        List<CmsTopicChapter> one = Arrays.asList(chapter(11, 1, "[" + node(30) + "," + node(20)
                + ",{\"type\":\"text\",\"key\":\"p3\",\"content\":\"第一段\\n\\n 第二段 \\n \\n第三段\\n\"},"
                + node(10) + "," + node(5) + "]"));
        for (String good : new String[] {"", ",\"afterPara\":1", ",\"afterPara\":3"}) {
            assertEquals(Collections.emptyList(), DiceRunRules.publishProblems(topic(at + good, null, null), stops(), one), good);
        }
        assertEquals("骰子放在第 2 站「旧站台」后面那一块的第 4 段，可那一块只有 3 段，请重新选一段",
                only(DiceRunRules.publishProblems(topic(at + ",\"afterPara\":4", null, null), stops(), one)));
    }

    @Test
    void stopNumbersFollowTheAuthorsOrderNotTheIds() throws Exception {
        // 第 3 站是钟楼(id 10),后面有两段;照 id 排的话第 3 站会是旧站台,只有一段
        assertEquals(Collections.emptyList(), problems("\"afterStop\":3,\"afterLine\":2"));
        assertEquals("第 2 站「旧站台」后面没有第 2 段正文，请重新选骰子放在哪一段", only(problems("\"afterStop\":2,\"afterLine\":2")));
    }

    @Test
    void stopsBeyondTheRouteAreRefusedInEveryList() throws Exception {
        assertEquals("骰子放在第 5 站之后，可路线只有 4 站，请重新选一站", only(problems("\"afterStop\":5")));
        for (String key : new String[] {"staStops", "luckStops", "itemStops", "safeStops", "quietStops", "noBallStops"}) {
            String said = only(problems("\"afterStop\":1,\"" + key + "\":[4,5,6]"));
            assertTrue(said.contains("第 5 站") && said.contains("只有 4 站"), said);
        }
    }

    @Test
    void theDiceCannotSitAfterAnyTerminal() throws Exception {
        assertEquals("骰子不能放在终点站「雨棚」之后，请换一站", only(problems("\"afterStop\":4")));
        CmsTopic branch = topic("\"afterStop\":2", "BRANCH_GRAPH", "{\"terminalNodeIds\":[20,5],\"edges\":[]}");
        assertEquals("骰子不能放在终点站「旧站台」之后，请换一站", only(DiceRunRules.publishProblems(branch, stops(), chapters())));
    }

    @Test
    void aLoopBackIsRefusedWithBothStopNames() throws Exception {
        CmsTopic branch = topic("\"afterStop\":1", "BRANCH_GRAPH", "{\"terminalNodeIds\":[5],\"edges\":["
                + "{\"fromNodeId\":30,\"toNodeId\":20},{\"fromNodeId\":10,\"toNodeId\":\"30\",\"allowLoop\":true}]}");
        assertEquals("有掷骰的路线不能绕回走过的站，请去掉「钟楼」回到「失物招领处」的路",
                only(DiceRunRules.publishProblems(branch, stops(), chapters())));
    }

    @Test
    void theSameKeyInTwoChaptersIsToldApart() throws Exception {
        assertEquals(Collections.emptyList(), problems("\"afterStop\":1,\"afterChapter\":\"11\",\"afterKey\":\"p1\""));
        assertEquals(Collections.emptyList(), problems("\"afterStop\":3,\"afterChapter\":\"12\",\"afterKey\":\"p1\""));
        assertTrue(only(problems("\"afterStop\":3,\"afterChapter\":\"11\",\"afterKey\":\"p1\"")).contains("不在第 3 站「钟楼」和下一站之间"));
        // 没写章:只在这一站到下一站之间找
        assertEquals(Collections.emptyList(), problems("\"afterStop\":1,\"afterKey\":\"p1\""));
        assertEquals(Collections.emptyList(), problems("\"afterStop\":3,\"afterKey\":\"p1\""));
        assertTrue(only(problems("\"afterStop\":2,\"afterKey\":\"p1\"")).contains("不在第 2 站「旧站台」和下一站之间"));
        assertTrue(only(problems("\"afterStop\":1,\"afterKey\":\"gone\"")).contains("已经没有了"));
        assertTrue(only(problems("\"afterStop\":1,\"afterChapter\":\"99\",\"afterKey\":\"p1\"")).contains("已经没有了"));
    }

    @Test
    void everyRegretNeedsARealEnding() throws Exception {
        CmsTopic topic = topic("\"afterStop\":1,\"bad\":[{\"endingId\":\"E1\",\"lines\":[\"一\"]},{\"endingId\":\"E9\",\"lines\":[\"二\"]}]", null, null);
        topic.setJourneyStoryJson("{\"schemaVersion\":1,\"ending\":{\"endings\":[{\"code\":\"E1\"}]}}");
        assertTrue(only(DiceRunRules.publishProblems(topic, stops(), chapters())).contains("E9"));
        topic.setThemeRuntimeConfigJson("{\"scenes\":[{\"journeyStory\":{\"ending\":{\"endings\":[{\"code\":\"E9\"}]}}}]}");
        assertEquals(Collections.emptyList(), DiceRunRules.publishProblems(topic, stops(), chapters()));
    }

    @Test
    void everythingWrongIsListedAtOnce() throws Exception {
        assertEquals(3, problems("\"afterStop\":9,\"staStops\":[7],\"bad\":[{\"endingId\":\"E1\",\"lines\":[\"一\"]}]").size());
    }

    // ---- 复制、重开、保存重建以后章换了 id ----

    @Test
    void theChapterFollowsItsNewIdAndNothingElseMoves() throws Exception {
        Map<Long, Long> map = new LinkedHashMap<Long, Long>();
        map.put(12L, 912L);
        String stored = validator.validateAndNormalize(rules("{\"enabled\":true,\"afterStop\":3,\"afterChapter\":\"12\",\"afterKey\":\"p1\","
                + "\"staStops\":null,\"luckStops\":[],\"bad\":[{\"endingId\":\"E1\",\"lines\":[\"一\"]}]}"));
        assertEquals(stored.replace("\"afterChapter\":\"12\"", "\"afterChapter\":\"912\""), DiceRunRules.remapChapters(stored, map));
        for (String same : new String[] {null, "", "{\"schemaVersion\":1}", rules("{\"enabled\":true}"),
                rules("{\"enabled\":true,\"afterChapter\":\"77\",\"afterKey\":\"p1\"}")}) {
            assertSame(same, DiceRunRules.remapChapters(same, map));
        }
    }

    // ---- 没有掷骰的一切照旧 ----

    @Test
    void configsWithoutDiceNormalizeToTheSameBytes() {
        // 期望值是照加掷骰之前的输出顺序和默认值手写死的,整份比
        assertNull(validator.validateAndNormalize(null));
        String rest = "\"hp\":{\"enabled\":true,\"max\":10,\"init\":10},\"luck\":{\"enabled\":true,\"max\":3,\"init\":3},"
                + "\"tiers\":{\"easy\":{\"dc\":10,\"damage\":1},\"medium\":{\"dc\":13,\"damage\":2},\"hard\":{\"dc\":16,\"damage\":3}},"
                + "\"recovery\":{\"stationEndIfHurt\":2,\"stageRestHpFloor\":6,\"stageRestLuckFloor\":1,\"exhaustRestHp\":5},"
                + "\"fumbleExtraDamage\":1,\"modCap\":6}";
        String[][] rows = {
                {"{\"schemaVersion\":1}", "{\"schemaVersion\":1,\"checkEnabled\":false," + rest},
                {"{\"schemaVersion\":1,\"checkEnabled\":true}", "{\"schemaVersion\":1,\"checkEnabled\":true," + rest},
                {"{\"schemaVersion\":1,\"stateEnabled\":true,\"attributes\":[{\"key\":\"counter.focus\",\"label\":\"专注\",\"initial\":2,\"min\":0,\"max\":8}]}",
                        "{\"schemaVersion\":1,\"checkEnabled\":false,\"stateEnabled\":true,\"attributes\":[{\"key\":\"counter.focus\",\"label\":\"专注\",\"initial\":2,\"min\":0,\"max\":8,\"visible\":true}]," + rest}};
        for (String[] row : rows) {
            String raw = row[0];
            String now = validator.validateAndNormalize(raw);
            assertEquals(row[1], now);
            assertEquals(now, validator.validateAndNormalize(raw.substring(0, raw.length() - 1) + ",\"diceRun\":null}"));
            assertFalse(JSON.valueToTree(JourneyRules.parse(now)).has("diceRun"));
        }
    }

    // ---- 工具 ----

    private ObjectNode clean(String dice) throws Exception {
        return DiceRunRules.normalize(JSON.readTree(dice));
    }

    private static DiceRunRules read(String dice) {
        return DiceRunRules.published(new JourneyRulesValidator().validateAndNormalize(rules(dice)));
    }

    private void refused(String part, String dice) {
        IllegalArgumentException error = assertThrows(IllegalArgumentException.class, () -> clean(dice), dice);
        assertTrue(error.getMessage().startsWith("掷骰设置「") && error.getMessage().contains(part), error.getMessage());
    }

    private static String rules(String dice) {
        return "{\"schemaVersion\":1,\"diceRun\":" + dice + "}";
    }

    private static String zi(int n) {
        return String.join("", Collections.nCopies(n, "字"));
    }

    private static String side(String question) {
        return "{\"enabled\":true,\"side\":{\"title\":\"旧票根\",\"lines\":[\"票根背面有半句话\"],\"gift\":\"半句话补全了\",\"question\":" + question + "}}";
    }

    private static String question(String kind) {
        String two = "[{\"id\":\"a\",\"label\":\"买票\"},{\"id\":\"b\",\"label\":\"上车\"}]";
        switch (kind) {
            case "choice":
                return "{\"kind\":\"choice\",\"kit\":\"qa\",\"config\":{\"mode\":\"PICK\",\"title\":\"伞是谁的\",\"options\":["
                        + "{\"id\":\"a\",\"label\":\"站长\"},{\"id\":\"b\",\"label\":\"卖报的人\",\"correct\":true}]}}";
            case "image":
                return "{\"kind\":\"image\",\"kit\":\"qa\",\"config\":{\"mode\":\"PICK\",\"title\":\"哪一把是她的\",\"options\":["
                        + "{\"id\":\"a\",\"label\":\"红伞\",\"img\":\"https://example.com/a.png\",\"alt\":\"一把红伞\"},{\"id\":\"b\",\"label\":\"蓝伞\",\"img\":\"https://example.com/b.png\",\"alt\":\"一把蓝伞\",\"correct\":true}]}}";
            case "spell":
                return "{\"kind\":\"spell\",\"kit\":\"qa\",\"config\":{\"mode\":\"TYPE\",\"title\":\"票根上写着\",\"answerText\":\"等她来\"}}";
            case "spellPool":
                return "{\"kind\":\"spell\",\"kit\":\"hangman\",\"config\":{\"answer\":\"等她来\",\"inputMode\":\"pool\",\"pool\":[\"等\",\"她\",\"来\",\"走\"]}}";
            case "order":
                return "{\"kind\":\"order\",\"kit\":\"sort\",\"config\":{\"prompt\":\"那天的先后\",\"items\":" + two + ",\"answerOrder\":[\"a\",\"b\"]}}";
            case "match":
                return "{\"kind\":\"match\",\"kit\":\"match\",\"config\":{\"prompt\":\"谁丢了什么\",\"left\":" + two
                        + ",\"right\":[{\"id\":\"1\",\"label\":\"伞\"},{\"id\":\"2\",\"label\":\"表\"}],\"pairs\":[[\"a\",\"1\"],[\"b\",\"2\"]]}}";
            case "sorting":
                return "{\"kind\":\"sorting\",\"kit\":\"classify\",\"config\":{\"prompt\":\"哪些是失物\",\"items\":" + two
                        + ",\"bins\":[{\"id\":\"x\",\"label\":\"有人认领\"},{\"id\":\"y\",\"label\":\"没人认领\"}],\"answer\":{\"a\":\"x\",\"b\":\"y\"}}}";
            default:
                return "{\"kind\":\"story\",\"kit\":\"branch\",\"config\":{\"startStepId\":\"s1\",\"steps\":["
                        + "{\"id\":\"s1\",\"body\":\"伞还湿着\",\"options\":[{\"id\":\"o1\",\"label\":\"撑开它\",\"nextStepId\":\"s2\"},{\"id\":\"o2\",\"label\":\"放回去\",\"nextStepId\":\"s3\"}]},"
                        + "{\"id\":\"s2\",\"body\":\"里面掉出一张票\",\"terminal\":true,\"options\":[]},{\"id\":\"s3\",\"body\":\"雨停了\",\"terminal\":true,\"options\":[]}]}}";
        }
    }

    private static CmsTopic topic(String fields, String mode, String graph) {
        CmsTopic topic = new CmsTopic();
        topic.setId(1L);
        topic.setJourneyRulesJson(rules("{\"enabled\":true," + fields + "}"));
        topic.setRouteMode(mode);
        topic.setRouteGraphJson(graph);
        return topic;
    }

    private static List<String> problems(String fields) {
        return DiceRunRules.publishProblems(topic(fields, null, null), stops(), chapters());
    }

    private static String only(List<String> problems) {
        assertEquals(1, problems.size(), problems.toString());
        return problems.get(0);
    }

    private static CmsTopicNode stop(long id, String name) {
        CmsTopicNode node = new CmsTopicNode();
        node.setId(id);
        node.setName(name);
        return node;
    }

    private static CmsTopicChapter chapter(long id, long sort, String blocks) {
        CmsTopicChapter chapter = new CmsTopicChapter();
        chapter.setId(id);
        chapter.setSortId(sort);
        chapter.setBlocksJson(blocks);
        return chapter;
    }

    private static String node(long id) { return "{\"type\":\"node\",\"key\":\"n" + id + "\",\"nodeId\":" + id + "}"; }

    private static String text(String key) { return "{\"type\":\"text\",\"key\":\"" + key + "\",\"content\":\"一段\"}"; }
}
