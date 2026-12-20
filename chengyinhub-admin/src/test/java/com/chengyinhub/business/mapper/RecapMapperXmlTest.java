package com.chengyinhub.business.mapper;

import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 解析真 RecapMapper.xml:不读原始坐标列、只写 recap_* 表、读本人数据都带 member 条件。
 * 真库行为由 com.chengyinhub.business.it.RecapMySqlIT 验证。
 */
class RecapMapperXmlTest {
    private static Configuration config;
    private static String xml;

    @BeforeAll
    static void parse() throws Exception {
        config = new Configuration();
        String resource = "mapper/business/RecapMapper.xml";
        try (InputStream in = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(in, config, resource, config.getSqlFragments()).parse();
        }
        try (InputStream in = Resources.getResourceAsStream(resource)) {
            xml = new String(in.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8)
                    .replaceAll("(?s)<!--.*?-->", "").toLowerCase();
        }
    }

    private static String sql(String id, Object... kv) {
        Map<String, Object> m = new HashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return config.getMappedStatement("com.chengyinhub.business.mapper.RecapMapper." + id)
                .getBoundSql(m).getSql().replaceAll("\\s+", " ").trim().toLowerCase();
    }

    @Test
    void neverReadsRawCoordinateColumns() {
        assertFalse(xml.contains("geohash"), "迷雾格只计数,不读格子");
        assertFalse(xml.contains("p.lat") || xml.contains("p.lng"), "邮票只读 id 与时间");
        assertFalse(xml.contains("track_draft"));
    }

    @Test
    void writesOnlyTouchRecapTables() {
        for (String id : new String[] {"upsertSnapshot", "updatePhotoChoice", "purgeTraces", "upsertPurgedAt"}) {
            String s = sql(id, "memberId", 1L, "periodKey", "2026-W50", "json", "[]", "at", null);
            assertTrue(s.startsWith("insert into recap_") || s.startsWith("update recap_"), id + ": " + s);
        }
        assertTrue(sql("purgeTraces", "memberId", 1L).contains("where member_id = ?"));
        assertTrue(sql("updatePhotoChoice", "memberId", 1L, "periodKey", "k", "json", "[]")
                .contains("where member_id = ? and kind = 'week' and period_key = ?"));
        assertFalse(sql("upsertSnapshot").contains("photo_choice_json = values"), "重算不覆盖玩家选的照片");
    }

    @Test
    void ownerScopedReads() {
        assertTrue(sql("selectSessionStations", "memberId", 1L, "sessionIds", List.of(2L))
                .contains("s.member_id = a.member_id"));
        assertTrue(sql("selectApprovedPhotos", "memberId", 1L, "limit", 9).contains("p.check_state = 1"));
        assertTrue(sql("selectClubForMember", "clubId", 1L, "memberId", 2L).contains("me.member_id = ?"));
        assertTrue(sql("selectTeamForMember", "teamId", 1L, "memberId", 2L).contains("me.member_id = ? and me.status = 1"));
        assertFalse(sql("selectMemberCards", "ids", List.of(1L)).contains("phone"));
    }
}
