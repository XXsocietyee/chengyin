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

    static final String DOOR_OPEN = "open";
    static final String LEGACY_DOOR_PASS = "pass";

    private XmasCarolItems() {}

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
