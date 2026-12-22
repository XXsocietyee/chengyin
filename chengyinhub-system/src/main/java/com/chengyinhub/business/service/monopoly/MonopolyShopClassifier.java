package com.chengyinhub.business.service.monopoly;

import java.util.Locale;

/**
 * 把既有商家 / POI 归到九种店型(纯函数)。按名称与标签关键词匹配,命中不了归「小店」;
 * 运营可以导入后在库里改 category(导入是 INSERT IGNORE,不会覆盖人工修正)。
 */
public final class MonopolyShopClassifier
{
    private MonopolyShopClassifier()
    {
    }

    private static final String[][] RULES = {
            {"LANDMARK", "地标", "纪念馆", "博物馆", "大厦", "塔", "教堂", "故居", "landmark", "museum"},
            {"PARK", "公园", "绿地", "花园", "park", "garden"},
            {"LANE", "里弄", "弄堂", "新村", "lane"},
            {"CAFE", "咖啡", "coffee", "cafe", "café"},
            {"BAKERY", "烘焙", "面包", "蛋糕", "甜品", "bakery", "bread"},
            {"BAR", "酒吧", "酒馆", "精酿", "bar", "pub", "wine"},
            {"BOOKSTORE", "书店", "书局", "书房", "book"},
            {"RESTAURANT", "餐厅", "饭店", "面馆", "小吃", "火锅", "菜", "食堂", "restaurant", "bistro", "kitchen"},
    };

    /**
     * @param poiType roam_poi.type(1 地标/公园,2 商户招牌);商家来源传 null
     */
    public static String classify(String name, String tags, Integer poiType)
    {
        String text = ((name == null ? "" : name) + " " + (tags == null ? "" : tags)).toLowerCase(Locale.ROOT);
        for (String[] rule : RULES) {
            for (int i = 1; i < rule.length; i++) {
                if (text.contains(rule[i])) return rule[0];
            }
        }
        if (poiType != null && poiType == 1) return "LANDMARK";
        return "STORE";
    }
}
