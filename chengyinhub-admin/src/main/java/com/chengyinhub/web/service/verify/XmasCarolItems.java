package com.chengyinhub.web.service.verify;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.SplittableRandom;

/**
 * 圣诞颂歌 · 边走边拾的六件东西(业主 2026-12-14 第五版原型)。只是目录与排程算法,不落库、不碰 Spring。
 *
 * <ul>
 *   <li>六件:名字与「故事里的一句」摘自圣诞颂歌朗读稿(assets/xfer-20261207/xmas/data/story.json,16 条路线共用同一份稿子)。</li>
 *   <li>库房钥匙固定:走满 {@link #KEY_WALK_M} 米拾到,不能丢,带着它才有最后的开门选项。</li>
 *   <li>另外五件随机:种子 = 局号 + 玩家;把进度(走过的路 + 读过的段落,0–1)平均分成 5 段,每段一件,
 *       落在段内 10%–90% 的随机一点,哪件先来也随机;每个点再随机定「走路时 / 读段落时」。
 *       同一局重进算出同一张表(排程另存进这一局,算法以后改了也不影响已开局的人)。</li>
 * </ul>
 */
final class XmasCarolItems {
    static final String KEY = "key";
    static final int KEY_WALK_M = 1500;
    static final int PLAN_VERSION = 1;

    static final class Item {
        final String id;
        final String name;
        final String kind;
        final int chapter;
        final String line;
        final String hint;
        Item(String id, String name, String kind, int chapter, String line, String hint) {
            this.id = id; this.name = name; this.kind = kind; this.chapter = chapter; this.line = line; this.hint = hint;
        }
        Map<String, Object> view() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", id);
            m.put("name", name);
            m.put("kind", kind);
            m.put("ch", chapter);
            m.put("line", line);
            if (hint != null) m.put("hint", hint);
            return m;
        }
    }

    /** 顺序 = 收尾页格子顺序(原型 ITEMS)。 */
    static final List<Item> ITEMS = Collections.unmodifiableList(Arrays.asList(
            new Item("tile", "马利脸的瓷砖", "keep", 1, "每一块光滑的瓷砖上，都会有一幅老马利的脑袋。", null),
            new Item("scarf", "书记员的白围巾", "keep", 1, "书记员没有大衣，那条白围巾的两头一直垂到腰下。", null),
            new Item("candle", "万斯的小蜡烛", "keep", 1, "万斯手里那根小蜡烛照着，四下里该有多黑。", null),
            new Item("shilling", "一枚先令", "keep", 1, "「我的书记员，一星期挣十五个先令，还在那儿说圣诞快乐。」", null),
            new Item(KEY, "库房钥匙", "key", 1, "转眼间，库房就锁上了。", "也许能打开什么"),
            new Item("crutch", "小丁姆的拐杖", "keep", 3, "已经听得见小丁姆那活跃的拐杖在地板上笃笃地响着回来了。", null)));

    /* 库房钥匙的开门选择(业主已通过的原型 end-key):结局章开头一句 + 问题 + 两个选项;选 1 读「库房里的圣诞」,选 2 照常读所选幽灵的结局。
       lead / q / 两个选项 / 第一段照原型原句;后四段按朗读稿口吻续写(结尾同两个幽灵结局,落在最后一棵树)。 */
    static final String DOOR_OPEN = "open";
    static final String DOOR_PASS = "pass";
    static final String KEY_ENDING = "库房里的圣诞";
    private static final Map<String, Object> KEY_END;
    static {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("title", KEY_ENDING);
        m.put("lead", "雪停了。万斯又站在自己的库房门口。门锁着，窗里黑着，书记员的高凳上落了一层灰。");
        m.put("q", "库房的门锁着。");
        m.put("opts", Collections.unmodifiableList(Arrays.asList("用库房钥匙打开库房的门", "不进去，往书记员家走")));
        m.put("lines", Collections.unmodifiableList(Arrays.asList(
                "门开了。火炉是冷的，账本摊在桌上，马利的名字还在。万斯拿起笔把它划掉，在下面写了一行：给书记员加薪。",
                "他回过头，这才看清开门的不是他自己。“这把钥匙，我还以为昨天晚上弄丢了，”他说，“原来是你一路替我带着。”他往冷炉子里添了满满一铲煤——书记员讨了一整个冬天也没讨到的那一铲。火苗蹿起来，照亮了一屋子的账本。",
                "万斯从抽屉里抽出一张空白的账页，推到你面前：“记一笔吧。不记钱，记这一晚。”你想了想，写下今晚走过的那几棵树。万斯看了很久，在下面签上自己的名字，就像当年在马利的下葬登记簿上签字一样。只是这一回，他的手是暖的。",
                "他把钥匙放回你手里：“库房的门，以后不锁了。明年圣诞你再来，炉子是热的。”",
                "好啦，我们也走到了故事的最后一棵圣诞树。从第一棵树走到这里，你走了一整晚，口袋里那把钥匙，替万斯打开了一扇门。抬头看看这棵树吧，陌生人！圣诞快乐。")));
        KEY_END = Collections.unmodifiableMap(m);
    }

    private XmasCarolItems() {}

    /** 带着钥匙的人才拿到的开门选择与「库房里的圣诞」正文。 */
    static Map<String, Object> keyEnding() { return KEY_END; }

    static Item find(String id) {
        if (id == null) return null;
        for (Item it : ITEMS) if (it.id.equals(id)) return it;
        return null;
    }

    static List<Map<String, Object>> catalog() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Item it : ITEMS) out.add(it.view());
        return out;
    }

    /** 这一局的排程。同样的 (局号, 玩家) 永远得到同一张表。 */
    static Map<String, Object> plan(long runId, long memberId) {
        long seed = runId * 0x9E3779B97F4A7C15L ^ (memberId * 0xC2B2AE3D27D4EB4FL);
        SplittableRandom r = new SplittableRandom(seed);
        List<String> order = new ArrayList<>();
        for (Item it : ITEMS) if (!KEY.equals(it.id)) order.add(it.id);
        for (int i = order.size() - 1; i > 0; i--) Collections.swap(order, i, r.nextInt(i + 1));
        int windows = order.size();
        List<Map<String, Object>> picks = new ArrayList<>();
        for (int w = 0; w < windows; w++) {
            double p = (w + 0.1 + 0.8 * r.nextDouble()) / windows;
            Map<String, Object> pick = new LinkedHashMap<>();
            pick.put("id", order.get(w));
            pick.put("p", Math.round(p * 1000) / 1000.0);
            pick.put("mode", r.nextBoolean() ? "walk" : "read");
            picks.add(pick);
        }
        picks.sort(Comparator.comparingDouble(m -> ((Number) m.get("p")).doubleValue()));
        Map<String, Object> plan = new LinkedHashMap<>();
        plan.put("v", PLAN_VERSION);
        plan.put("seed", Long.toUnsignedString(seed, 36));
        plan.put("keyWalkM", KEY_WALK_M);
        plan.put("picks", picks);
        return plan;
    }
}
