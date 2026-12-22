package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsPresetRoute;
import com.chengyinhub.business.domain.CmsPresetRouteNode;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.vo.TopicInfoVO;
import com.chengyinhub.business.domain.vo.TopicNodeVO;
import com.chengyinhub.business.mapper.ContentI18nMapper;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.i18n.ContentI18nResolver;

/**
 * content-en(cloud-1209):响应对象图上的译文覆盖。未要求语言时不查库、不改对象;
 * 要求英文时按表批量查一次,覆盖嵌套对象,并标 contentLang(有译文 en / 没有 zh)。
 */
class ContentI18nServiceImplTest
{
    /** 内存假 mapper:table → id → i18n;记录查询次数。 */
    static final class FakeMapper implements ContentI18nMapper
    {
        final Map<String, Map<Long, String>> rows = new LinkedHashMap<>();
        final List<String> calls = new ArrayList<>();
        boolean fail;

        @Override
        public List<Map<String, Object>> selectI18nByIds(String table, Collection<Long> ids)
        {
            calls.add(table + ids);
            if (fail) throw new IllegalStateException("Unknown column 'i18n'");
            List<Map<String, Object>> out = new ArrayList<>();
            for (Long id : ids)
            {
                String v = rows.getOrDefault(table, Map.of()).get(id);
                if (v != null) out.add(Map.of("id", id, "i18n", v));
            }
            return out;
        }

        @Override
        public List<Map<String, Object>> selectBadgeI18nByCodes(Collection<String> codes)
        {
            return List.of();
        }
    }

    private static TopicInfoVO topic(long id, String name)
    {
        TopicInfoVO t = new TopicInfoVO();
        t.setId(id);
        t.setName(name);
        return t;
    }

    @Test
    void noLanguageMeansNoQueryAndNoChange()
    {
        FakeMapper m = new FakeMapper();
        m.rows.put("cms_topic", Map.of(1L, "{\"en\":{\"name\":\"Night Watch\"}}"));
        ContentI18nServiceImpl s = new ContentI18nServiceImpl(m);
        TopicInfoVO t = topic(1L, "夜巡");
        AjaxResult r = AjaxResult.success(t);
        s.localizeGraph(r, null);
        assertEquals("夜巡", t.getName());
        assertNull(t.getContentLang());
        assertEquals(0, m.calls.size());
    }

    @Test
    void englishOverlaysNestedObjectsAndMarksContentLang()
    {
        FakeMapper m = new FakeMapper();
        m.rows.put("cms_topic", Map.of(1L, "{\"en\":{\"name\":\"Night Watch\",\"subtitle\":\"A podcast mystery\"},"
                + "\"zhHash\":{\"name\":\"" + ContentI18nResolver.hash8("夜巡") + "\"}}"));
        m.rows.put("cms_member_template", Map.of(41L, "{\"en\":{\"title\":\"Order One\",\"advanced_config_json\":"
                + "{\"qa\":{\"title\":\"When?\",\"options\":[{\"id\":\"o1\",\"label\":\"1394\"}]}}}}"));
        m.rows.put("cms_topic_chapter", Map.of(11L, "{\"en\":{\"blocks\":[{\"key\":\"t1\",\"content\":\"Dusk fell.\"}]}}"));
        ContentI18nServiceImpl s = new ContentI18nServiceImpl(m);

        TopicInfoVO t = topic(1L, "夜巡");
        t.setSubtitle("播客悬案");
        CmsMemberTemplate tpl = new CmsMemberTemplate();
        tpl.setId(41L);
        tpl.setTitle("第一令");
        tpl.setAdvancedConfigJson("{\"qa\":{\"title\":\"何时？\",\"options\":[{\"id\":\"o1\",\"label\":\"1394 年\",\"correct\":true}]}}");
        TopicNodeVO node = new TopicNodeVO();
        node.setId(21L);
        node.setName("南门");
        node.setCmsMemberTemplate(tpl);
        CmsTopicChapter ch = new CmsTopicChapter();
        ch.setId(11L);
        ch.setName("第一集");
        List<Object> blocks = new ArrayList<>();
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("key", "t1");
        b.put("type", "text");
        b.put("content", "天快黑了。");
        blocks.add(b);
        ch.setBlocks(blocks);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("topic", t);
        data.put("chapters", List.of(ch));
        data.put("nodes", List.of(node));

        s.localizeGraph(AjaxResult.success(data), "en");

        assertEquals("Night Watch", t.getName());
        assertEquals("A podcast mystery", t.getSubtitle());
        assertEquals("en", t.getContentLang());
        assertEquals("Order One", tpl.getTitle());
        assertEquals("{\"qa\":{\"title\":\"When?\",\"options\":[{\"id\":\"o1\",\"label\":\"1394\",\"correct\":true}]}}",
                tpl.getAdvancedConfigJson());
        assertEquals("en", tpl.getContentLang());
        assertEquals("南门", node.getName(), "没有译文的站保持中文");
        assertEquals("zh", node.getContentLang());
        assertEquals("Dusk fell.", ((Map<?, ?>) ch.getBlocks().get(0)).get("content"));
        assertEquals("text", ((Map<?, ?>) ch.getBlocks().get(0)).get("type"));
        assertEquals("en", ch.getContentLang());
        // 每张表一次批量查询
        assertEquals(4, m.calls.size());
    }

    @Test
    void missingColumnDegradesToChinese()
    {
        FakeMapper m = new FakeMapper();
        m.fail = true;
        ContentI18nServiceImpl s = new ContentI18nServiceImpl(m);
        TopicInfoVO t = topic(1L, "夜巡");
        s.localizeGraph(AjaxResult.success(t), "en");
        assertEquals("夜巡", t.getName());
        assertEquals("zh", t.getContentLang());
    }

    @Test
    void snapshotJsonLocalizedById() throws Exception
    {
        FakeMapper m = new FakeMapper();
        m.rows.put("cms_topic_chapter", Map.of(11L, "{\"en\":{\"blocks\":[{\"key\":\"t1\",\"content\":\"Dusk fell.\"}]}}"));
        ContentI18nServiceImpl s = new ContentI18nServiceImpl(m);
        com.fasterxml.jackson.databind.JsonNode frozen = new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree("[{\"key\":\"t1\",\"content\":\"天快黑了。\"}]");
        assertEquals("Dusk fell.", s.localizeJson("en", "cms_topic_chapter", 11L, "blocks", frozen).at("/0/content").asText());
        assertEquals("天快黑了。", frozen.at("/0/content").asText(), "快照原对象不被修改");
        assertEquals("en", s.contentLang("en", "cms_topic_chapter", 11L));
        assertEquals("zh", s.contentLang("en", "cms_topic_chapter", 12L));
        assertNull(s.contentLang(null, "cms_topic_chapter", 11L));
    }

    /** 1222:建议路线与站点按真表名 preset_route / preset_route_node 查译文(旧代码查 cms_preset_*,永远中文)。 */
    @Test
    void presetRouteAndStopsReadFromRealTables()
    {
        FakeMapper m = new FakeMapper();
        m.rows.put("preset_route", Map.of(7L, "{\"en\":{\"name\":\"Bund Evening Walk\"}}"));
        m.rows.put("preset_route_node", Map.of(71L, "{\"en\":{\"name\":\"Waibaidu Bridge\"}}"));
        ContentI18nServiceImpl s = new ContentI18nServiceImpl(m);
        CmsPresetRoute route = new CmsPresetRoute();
        route.setId(7L);
        route.setName("外滩夜步");
        CmsPresetRouteNode stop = new CmsPresetRouteNode();
        stop.setId(71L);
        stop.setName("外白渡桥");
        route.setNodes(List.of(stop));

        s.localizeGraph(AjaxResult.success(route), "en");

        assertEquals("Bund Evening Walk", route.getName());
        assertEquals("Waibaidu Bridge", stop.getName());
        assertEquals(List.of("preset_route[7]", "preset_route_node[71]"), m.calls);
    }

    @Test
    void badgeNameEnFillsMissingBadgeName()
    {
        ContentI18nServiceImpl s = new ContentI18nServiceImpl(new FakeMapper());
        assertEquals("{\"en\":{\"badge_name\":\"Night Owl\"}}", s.badgeI18n(null, "Night Owl"));
        assertEquals("{\"en\":{\"badge_name\":\"X\"}}", s.badgeI18n("{\"en\":{\"badge_name\":\"X\"}}", "Night Owl"));
        assertNull(s.badgeI18n(null, null));
    }
}
