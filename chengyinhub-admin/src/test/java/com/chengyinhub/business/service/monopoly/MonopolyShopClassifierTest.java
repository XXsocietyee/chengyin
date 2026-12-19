package com.chengyinhub.business.service.monopoly;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class MonopolyShopClassifierTest
{
    @Test
    void namesAndTagsMapToNineTypes()
    {
        assertEquals("CAFE", MonopolyShopClassifier.classify("转角咖啡", null, null));
        assertEquals("BAKERY", MonopolyShopClassifier.classify("老街面包房", null, null));
        assertEquals("BAR", MonopolyShopClassifier.classify("Corner Pub", null, null));
        assertEquals("BOOKSTORE", MonopolyShopClassifier.classify("梧桐书局", null, null));
        assertEquals("RESTAURANT", MonopolyShopClassifier.classify("阿婆面馆", null, null));
        assertEquals("PARK", MonopolyShopClassifier.classify("襄阳公园", null, 1));
        assertEquals("LANE", MonopolyShopClassifier.classify("步高里", "里弄,老建筑", 1));
        assertEquals("LANDMARK", MonopolyShopClassifier.classify("某某故居", null, null));
        assertEquals("LANDMARK", MonopolyShopClassifier.classify("无名打卡点", null, 1), "POI 地标类兜底");
        assertEquals("STORE", MonopolyShopClassifier.classify("小卖部", null, 2), "命中不了归小店");
        assertEquals("CAFE", MonopolyShopClassifier.classify("某某", "Coffee", null), "标签也参与匹配,大小写无关");
    }
}
