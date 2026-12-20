package com.chengyinhub.business.collectible;

import com.chengyinhub.business.domain.CollectibleItem;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** bet ② 扫码收藏品纯规则:隐藏款固定条件(不靠抽奖)、限时窗口、到店判定、店码、促销字样、时间口径。 */
class CollectiblePolicyTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");

    @Test
    void hiddenTimeOfDayRuleUsesShopLocalTimeAndWrapsMidnight() throws Exception {
        String after8 = CollectiblePolicy.normalizeHiddenRule(JSON.readTree("{\"type\":\"time_of_day\",\"fromMinute\":1200,\"toMinute\":1440}"));
        assertEquals("{\"type\":\"TIME_OF_DAY\",\"fromMinute\":1200,\"toMinute\":1440}", after8);
        // 2026-12-18T12:30Z = 上海 20:30
        assertTrue(CollectiblePolicy.hiddenConditionMet(after8, false, Instant.parse("2026-12-18T12:30:00Z"), SHANGHAI));
        assertFalse(CollectiblePolicy.hiddenConditionMet(after8, false, Instant.parse("2026-12-18T11:59:00Z"), SHANGHAI));
        // 同一时刻在洛杉矶是早上 4:30 —— 按门店时区算,不按服务器
        assertFalse(CollectiblePolicy.hiddenConditionMet(after8, false, Instant.parse("2026-12-18T12:30:00Z"),
                ZoneId.of("America/Los_Angeles")));
        String night = CollectiblePolicy.normalizeHiddenRule(JSON.readTree("{\"type\":\"TIME_OF_DAY\",\"fromMinute\":1320,\"toMinute\":120}"));
        assertTrue(CollectiblePolicy.hiddenConditionMet(night, false, Instant.parse("2026-12-18T17:30:00Z"), SHANGHAI), "01:30 跨午夜");
        assertFalse(CollectiblePolicy.hiddenConditionMet(night, false, Instant.parse("2026-12-18T19:00:00Z"), SHANGHAI), "03:00 已过");
    }

    @Test
    void hiddenWeekdayAndMerchantSwitchRules() throws Exception {
        String friday = CollectiblePolicy.normalizeHiddenRule(JSON.readTree("{\"type\":\"WEEKDAY\",\"days\":[5,5]}"));
        assertEquals("{\"type\":\"WEEKDAY\",\"days\":[5]}", friday);
        assertTrue(CollectiblePolicy.hiddenConditionMet(friday, false, Instant.parse("2026-12-18T04:00:00Z"), SHANGHAI));
        assertFalse(CollectiblePolicy.hiddenConditionMet(friday, false, Instant.parse("2026-12-19T04:00:00Z"), SHANGHAI));
        String sw = CollectiblePolicy.normalizeHiddenRule(JSON.readTree("{\"type\":\"MERCHANT_SWITCH\"}"));
        assertTrue(CollectiblePolicy.hiddenConditionMet(sw, true, Instant.now(), SHANGHAI));
        assertFalse(CollectiblePolicy.hiddenConditionMet(sw, false, Instant.now(), SHANGHAI));
    }

    @Test
    void hiddenRulesRejectRandomnessAndGarbage() throws Exception {
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.normalizeHiddenRule(JSON.readTree("{\"type\":\"CHANCE\",\"p\":0.1}")),
                "不做随机,哪怕免费");
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.normalizeHiddenRule(JSON.readTree("{\"type\":\"WEEKDAY\",\"days\":[8]}")));
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.normalizeHiddenRule(JSON.readTree("{\"type\":\"WEEKDAY\",\"days\":[1,2,3,4,5,6,7]}")),
                "七天都出现就不是隐藏款");
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.normalizeHiddenRule(JSON.readTree("{\"type\":\"TIME_OF_DAY\",\"fromMinute\":60,\"toMinute\":60}")));
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.normalizeHiddenRule(null));
        assertFalse(CollectiblePolicy.hiddenConditionMet("not json", true, Instant.now(), SHANGHAI), "读不懂按不出现");
    }

    @Test
    void availabilityHonoursStatusWindowAndHiddenCondition() {
        CollectibleItem item = new CollectibleItem();
        item.setStatus(CollectiblePolicy.LIVE);
        item.setRarity(CollectiblePolicy.COMMON);
        Instant now = Instant.parse("2026-12-18T12:00:00Z");
        assertEquals(CollectiblePolicy.AVAILABLE, CollectiblePolicy.availability(item, now));
        item.setStatus(CollectiblePolicy.PAUSED);
        assertEquals(CollectiblePolicy.NOT_FINDABLE, CollectiblePolicy.availability(item, now));
        item.setStatus(CollectiblePolicy.LIVE);
        item.setRarity(CollectiblePolicy.LIMITED);
        item.setWindowStartUtc(LocalDateTime.parse("2026-12-19T00:00:00"));
        item.setWindowEndUtc(LocalDateTime.parse("2026-12-25T00:00:00"));
        assertEquals(CollectiblePolicy.NOT_STARTED, CollectiblePolicy.availability(item, now));
        assertEquals(CollectiblePolicy.AVAILABLE, CollectiblePolicy.availability(item, Instant.parse("2026-12-20T00:00:00Z")));
        assertEquals(CollectiblePolicy.ENDED, CollectiblePolicy.availability(item, Instant.parse("2026-12-25T00:00:00Z")), "结束时刻不含");
        item.setRarity(CollectiblePolicy.HIDDEN);
        item.setTimeZone("Asia/Shanghai");
        item.setHiddenRuleJson("{\"type\":\"MERCHANT_SWITCH\"}");
        item.setHiddenSwitchOn(0);
        assertEquals(CollectiblePolicy.HIDDEN_NOT_NOW, CollectiblePolicy.availability(item, now));
        item.setHiddenSwitchOn(1);
        assertEquals(CollectiblePolicy.AVAILABLE, CollectiblePolicy.availability(item, now));
    }

    @Test
    void presenceNeedsAccurateFixInsideRadius() {
        double lat = 31.2400, lng = 121.4700;
        assertEquals(CollectiblePolicy.IN_RANGE, CollectiblePolicy.presence(lat, lng, 100, 31.2405, 121.4700, 20d), "约 55 米");
        assertEquals(CollectiblePolicy.OUT_OF_RANGE, CollectiblePolicy.presence(lat, lng, 100, 31.2500, 121.4700, 20d), "约 1.1 公里");
        assertEquals(CollectiblePolicy.LOCATION_UNKNOWN, CollectiblePolicy.presence(lat, lng, 100, 31.2405, 121.4700, 500d), "精度太粗不下结论");
        assertEquals(CollectiblePolicy.LOCATION_UNKNOWN, CollectiblePolicy.presence(lat, lng, 100, null, 121.47, 10d));
        double d = CollectiblePolicy.distanceMeters(lat, lng, 31.2405, 121.4700);
        assertTrue(d > 50 && d < 60, "haversine 约 55.6 米: " + d);
    }

    @Test
    void shopCodeIsShortUnambiguousAndComparedNormalised() {
        String code = CollectiblePolicy.newShopCode();
        assertEquals(6, code.length());
        assertTrue(code.matches("[A-HJ-NP-Z2-9]{6}"), "不含 0/O/1/I 这类易混字符: " + code);
        assertNotEquals(code, CollectiblePolicy.newShopCode().concat("x"));
        assertTrue(CollectiblePolicy.shopCodeMatches("AB3C9D", " ab3-c9d "));
        assertFalse(CollectiblePolicy.shopCodeMatches("AB3C9D", "AB3C9E"));
        assertFalse(CollectiblePolicy.shopCodeMatches("AB3C9D", null));
        assertFalse(CollectiblePolicy.shopCodeMatches(null, "AB3C9D"));
    }

    @Test
    void storyRejectsPricesAndPromotionsButKeepsHistory() {
        assertTrue(CollectiblePolicy.looksPromotional("每天第一壶,今日 8 折"));
        assertTrue(CollectiblePolicy.looksPromotional("凭此收藏品享优惠"));
        assertTrue(CollectiblePolicy.looksPromotional("only $5 today"));
        assertTrue(CollectiblePolicy.looksPromotional("Show this for 10% off"));
        assertFalse(CollectiblePolicy.looksPromotional("1928 年刻的梨木模子,中秋前后才拿出来。"));
        assertFalse(CollectiblePolicy.looksPromotional("老板从苏州河边的旧货摊淘来的手冲壶,每天第一壶都用它。"));
        assertFalse(CollectiblePolicy.looksPromotional("Hand-carved in 1928, it only comes out for the Mid-Autumn Festival."));
    }

    @Test
    void textZoneRadiusAndWindowValidation() {
        assertEquals("河畔 铜壶", CollectiblePolicy.requireText("  河畔   铜壶 ", 20, "名字", true));
        assertNull(CollectiblePolicy.requireText(" ", 20, "区", false));
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.requireText("一二三四五六七八九十一二三四五六七八九十一", 20, "名字", true));
        assertEquals("America/Los_Angeles", CollectiblePolicy.zone("America/Los_Angeles").getId());
        assertEquals("Asia/Shanghai", CollectiblePolicy.zone(null).getId());
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.zone("+08:00"), "只收 IANA 名称");
        assertEquals(100, CollectiblePolicy.radius(null));
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.radius(10));
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.radius(1000));
        Instant s = Instant.parse("2026-12-01T00:00:00Z");
        CollectiblePolicy.validateWindow(s, Instant.parse("2026-12-15T00:00:00Z"));
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.validateWindow(s, s));
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.validateWindow(s, Instant.parse("2027-06-01T00:00:00Z")));
        assertEquals(Instant.parse("2026-12-20T04:00:00Z"), CollectiblePolicy.parseInstant("2026-12-20T12:00:00+08:00", "开始"));
        assertThrows(CollectibleException.class, () -> CollectiblePolicy.parseInstant("2026-12-20 12:00", "开始"), "必须带时区");
        assertEquals("USDZ", CollectiblePolicy.modelFormat("upload/0123456789abcdef0123456789abcdef.usdz"));
        assertEquals("GLB", CollectiblePolicy.modelFormat("upload/0123456789abcdef0123456789abcdef.glb"));
        assertNull(CollectiblePolicy.modelFormat("upload/0123456789abcdef0123456789abcdef.png"));
    }

    @Test
    void weekStartIsShopLocalMondayInUtc() {
        // 上海 2026-12-18(周五)→ 本周一 2026-12-14 00:00 +08 = 12-13 16:00Z
        assertEquals(LocalDateTime.parse("2026-12-13T16:00:00"),
                CollectiblePolicy.weekStartUtc(Instant.parse("2026-12-18T04:00:00Z"), SHANGHAI));
        assertEquals("2026-12-13T16:00:00Z", CollectiblePolicy.iso(LocalDateTime.parse("2026-12-13T16:00:00")));
    }
}
