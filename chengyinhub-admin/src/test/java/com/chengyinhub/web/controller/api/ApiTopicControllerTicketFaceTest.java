package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsTopic;
import org.junit.jupiter.api.Test;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 票夹票面:/api/topic/list 公开列表批量带 look_json 与章数(原型 home.js:城市 · 外观名,读数 章 / 外观)。 */
class ApiTopicControllerTicketFaceTest {

    private static CmsTopic topic(long id) {
        CmsTopic t = new CmsTopic();
        t.setId(id);
        return t;
    }

    private static Map<String, Object> row(Object id, String look, Object chapters) {
        Map<String, Object> m = new HashMap<>();
        m.put("id", id);
        m.put("lookJson", look);
        m.put("chapterCount", chapters);
        return m;
    }

    @Test
    void fillsLookAndChapterCountByIdWhateverNumberTypeJdbcReturns() {
        List<CmsTopic> list = Arrays.asList(topic(1L), topic(2L), topic(3L));
        ApiTopicController.applyTicketFace(list, Arrays.asList(
                row(BigInteger.valueOf(2L), "{\"style\":\"PAPER\",\"palette\":\"BLUE\"}", 3L),
                row(1, null, BigInteger.ZERO)));
        assertNull(list.get(0).getLookJson());
        assertEquals(Integer.valueOf(0), list.get(0).getChapterCount());
        assertEquals("{\"style\":\"PAPER\",\"palette\":\"BLUE\"}", list.get(1).getLookJson());
        assertEquals(Integer.valueOf(3), list.get(1).getChapterCount());
        assertNull(list.get(2).getChapterCount(), "没有对应行的主题不回填");
    }

    @Test
    void toleratesMissingInput() {
        ApiTopicController.applyTicketFace(null, Collections.<Map<String, Object>>emptyList());
        List<CmsTopic> list = Collections.singletonList(topic(1L));
        ApiTopicController.applyTicketFace(list, null);
        ApiTopicController.applyTicketFace(list, Arrays.asList(null, row(null, "x", 1)));
        assertNull(list.get(0).getChapterCount());
    }

    /** look_json 仍不进通用列清单(老库 / 集成测试自建表没有这一列);票面走单独的批量语句。 */
    @Test
    void lookJsonStaysOutOfTheSharedColumnListAndIsReadInOneBatch() throws Exception {
        Path xml = Paths.get("..", "chengyinhub-system", "src", "main", "resources", "mapper", "business", "CmsTopicMapper.xml");
        String sql = new String(Files.readAllBytes(xml), StandardCharsets.UTF_8);
        int from = sql.indexOf("<sql id=\"selectCmsTopicVo\">");
        String shared = sql.substring(from, sql.indexOf("</sql>", from));
        assertFalse(shared.contains("look_json"));
        int at = sql.indexOf("<select id=\"selectTicketFaceByIds\"");
        assertTrue(at > 0);
        String face = sql.substring(at, sql.indexOf("</select>", at));
        assertTrue(face.contains("look_json as lookJson"));
        assertTrue(face.contains("as chapterCount"));
        assertTrue(face.contains("<foreach collection=\"ids\""));
    }
}
