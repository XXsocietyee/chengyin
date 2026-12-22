package com.chengyinhub.business.service.support;

import com.chengyinhub.business.service.support.StopPositionRule.Verdict;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** 站点位置国家规则表：中国边界原样保留；美国各区域放行；填反、0/0、默认点、未选国家各有去处。坐标都是公开地标。 */
class StopPositionRuleTest {

    private static Verdict check(String country, String lat, String lng) {
        return StopPositionRule.check(country.isEmpty() ? null : country, lat, lng);
    }

    @ParameterizedTest(name = "[{0}] {1},{2} -> {3}")
    @CsvSource(nullValues = "NULL", value = {
            // 未选国家 / CN：原中国外框，边界值逐一保留
            "'', 39.9087, 116.3975, OK",                 // 天安门
            "CN, 39.9087, 116.3975, OK",
            "'', 0.8293, 72.004, OK",                    // 外框左下角，含边界
            "'', 55.8271, 137.8347, OK",                 // 外框右上角，含边界
            "'', 0.8292, 100.0, COUNTRY_REQUIRED",
            "'', 55.8272, 100.0, COUNTRY_REQUIRED",
            "'', 30.0, 72.0039, COUNTRY_REQUIRED",
            "'', 30.0, 137.8348, COUNTRY_REQUIRED",
            "CN, 30.0, 137.8348, OUTSIDE_COUNTRY",
            "CN, 40.6892, -74.0445, OUTSIDE_COUNTRY",     // 自由女神像，却选了 CN
            "'', 22.2783, 114.1747, OK",                 // 香港会展中心：在原外框内，未选国家也照旧通过
            "'', 31.230416, 121.473701, EDITOR_DEFAULT",
            "CN, 31.230416, 121.473701, EDITOR_DEFAULT",
            "'', 31.2304, 121.4737, OK",                 // 人民广场真实站点
            "'', 0, 0, LATITUDE_INVALID",                // 原规则：任一边为 0 即无效
            "'', 0, 116.39, LATITUDE_INVALID",
            "'', 39.9, 0, LONGITUDE_INVALID",
            "'', abc, 116.39, LATITUDE_INVALID",
            "'', NULL, 116.39, LATITUDE_INVALID",
            "'', 39.9, NaN, LONGITUDE_INVALID",
            // 未选国家，站点在美国：单独提示选国家，不再是 GCJ-02 那句话
            "'', 40.6892, -74.0445, COUNTRY_REQUIRED",
            // US：东西海岸、阿拉斯加（含 180° 以西）、夏威夷、波多黎各
            "US, 40.6892, -74.0445, OK",                 // 自由女神像
            "US, 38.8895, -77.0353, OK",                 // 华盛顿纪念碑
            "US, 25.7907, -80.1300, OK",                 // 迈阿密海滩
            "US, 24.5465, -81.7975, OK",                 // 基韦斯特最南点
            "US, 44.8137, -66.9505, OK",                 // 缅因州 West Quoddy Head 灯塔
            "US, 37.8199, -122.4783, OK",                // 金门大桥
            "US, 47.6205, -122.3493, OK",                // 太空针塔
            "US, 32.7157, -117.1611, OK",                // 圣迭戈
            "US, 61.2176, -149.8997, OK",                // 安克雷奇
            "US, 71.2906, -156.7887, OK",                // 乌特恰维克（巴罗）
            "US, 55.3422, -131.6461, OK",                // 凯奇坎
            "US, 52.8340, 173.1800, OK",                 // 阿图岛：180° 以西（东经）
            "US, 51.8800, -176.6581, OK",                // 埃达克
            "US, 21.2614, -157.8056, OK",                // 钻石头山
            "US, 19.8207, -155.4681, OK",                // 冒纳凯阿
            "US, 28.2101, -177.3761, OK",                // 中途岛（西北夏威夷群岛）
            "US, 18.4663, -66.1057, OK",                 // 圣胡安老城
            "US, 18.3419, -64.9307, OK",                 // 美属维尔京群岛夏洛特阿马利亚
            // US：经纬度填反、0/0、忘了选点、离谱位置
            "US, -74.0445, 40.6892, OUTSIDE_COUNTRY",     // 自由女神像填反
            "US, 0, 0, ZERO",
            "US, 31.230416, 121.473701, EDITOR_DEFAULT",  // 编辑器默认点没动
            "US, 39.9087, 116.3975, OUTSIDE_COUNTRY",     // 选 US 却落在北京
            "US, 51.5007, -0.1246, OUTSIDE_COUNTRY",      // 大本钟
            "US, 95.0, -74.0, LATITUDE_INVALID",
            "US, 40.0, -181.0, LONGITUDE_INVALID",
            // 其他国家：全球合法坐标即可，不按中国外框拒绝
            "GB, 51.5007, -0.1246, OK",                  // 大本钟
            "GB, 51.4769, 0, OK",                        // 格林尼治子午线：单边 0 不再算无效
            "EC, 0, -78.4558, OK",                       // 赤道纪念碑：纬度 0
            "AU, -33.8568, 151.2153, OK",                // 悉尼歌剧院
            "JP, 35.6586, 139.7454, OK",                 // 东京塔
            "JP, 26.2125, 127.6792, OK",                 // 冲绳那霸：在中国外框内
            "KR, 37.5512, 126.9882, OK",                 // 首尔塔：在中国外框内
            "SG, 1.2868, 103.8545, OK",                  // 鱼尾狮：在中国外框内
            "HK, 22.2783, 114.1747, OK",
            "MO, 22.1987, 113.5439, OK",                 // 大三巴
            "TW, 25.0340, 121.5645, OK",                 // 台北 101
            "TW, 24.4320, 118.3171, OK",                 // 金门
            "HK, 22.5431, 114.0579, OK",                 // 深圳市民中心：跨境路线不拦
            "FR, 0, 0, ZERO",
            "FR, 31.230416, 121.473701, EDITOR_DEFAULT",
            "FR, 95.0, 2.0, LATITUDE_INVALID",           // 纬度/经度填成 >90：无效
            "FR, 48.8584, 181.0, LONGITUDE_INVALID",
            "FR, NULL, 2.2945, LATITUDE_INVALID",
    })
    void ruleTable(String country, String lat, String lng, Verdict expected) {
        assertEquals(expected, check(country, lat, lng));
    }

    @Test
    void swappedUsCoordinatesWithLatitudeBeyondRangeAreInvalidNumbers() {
        // 西海岸经度 -122 被当成纬度：超出 ±90，直接判为纬度无效
        assertEquals(Verdict.LATITUDE_INVALID, check("US", "-122.4783", "37.8199"));
    }
}
