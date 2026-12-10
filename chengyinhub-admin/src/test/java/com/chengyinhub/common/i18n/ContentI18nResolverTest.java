package com.chengyinhub.common.i18n;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * content-en(cloud-1209):内容译文解析。钉住四件事——
 * 没明确要求语言就不动;中文改过后过期英文不显示;JSON 只换展示文字、判题键不动;块被过滤后按 key 对齐不错贴。
 */
class ContentI18nResolverTest
{
    private static final ObjectMapper M = new ObjectMapper();

    private static String i18n(String en, String zhHash)
    {
        return "{\"en\":" + en + (zhHash == null ? "" : ",\"zhHash\":" + zhHash) + "}";
    }

    @Test
    void zhOrMissingLangYieldsEmptyOverlay()
    {
        String raw = i18n("{\"name\":\"Night Watch\"}", null);
        assertTrue(ContentI18nResolver.parse(raw, null).isEmpty());
        assertTrue(ContentI18nResolver.parse(raw, "zh").isEmpty());
        assertTrue(ContentI18nResolver.parse(null, "en").isEmpty());
        assertTrue(ContentI18nResolver.parse("not json", "en").isEmpty());
        assertEquals("Night Watch", ContentI18nResolver.parse(raw, "en").text("name", "夜巡"));
    }

    @Test
    void staleTranslationFallsBackToChinese()
    {
        String raw = i18n("{\"name\":\"Night Watch\"}", "{\"name\":\"" + ContentI18nResolver.hash8("夜巡") + "\"}");
        ContentI18nResolver.Overlay ov = ContentI18nResolver.parse(raw, "en");
        assertEquals("Night Watch", ov.text("name", "夜巡"));
        assertNull(ov.text("name", "夜巡（改）"), "中文改过 ⇒ 不显示过期译文");
    }

    @Test
    void judgedColumnsNeverOverlaid()
    {
        ContentI18nResolver.Overlay ov = ContentI18nResolver.parse(i18n("{\"question_answer\":\"Gulou\"}", null), "en");
        assertNull(ov.text("question_answer", "鼓楼"));
    }

    @Test
    void jsonMergeReplacesOnlyDisplayStrings() throws Exception
    {
        String src = "{\"qa\":{\"mode\":\"PICK\",\"title\":\"哪年建城？\",\"options\":["
                + "{\"id\":\"opt_1\",\"label\":\"1394 年\",\"correct\":true,\"fb\":\"对\"},"
                + "{\"id\":\"opt_2\",\"label\":\"乾隆年间\",\"correct\":false}]},"
                + "\"hangman\":{\"answer\":\"城隍山\",\"pool\":[\"城\",\"隍\"]},\"xp\":0}";
        JsonNode overlay = M.readTree("{\"qa\":{\"mode\":\"X\",\"title\":\"When was it built?\",\"options\":["
                + "{\"id\":\"opt_2\",\"label\":\"Qianlong era\",\"correct\":true},"
                + "{\"id\":\"opt_1\",\"label\":\"1394\",\"fb\":\"Right\"}]},"
                + "\"hangman\":{\"answer\":\"Chenghuang Hill\",\"pool\":[\"C\",\"H\"]},\"xp\":\"9\"}");
        JsonNode out = M.readTree(ContentI18nResolver.mergeJsonText(src, overlay));
        assertEquals("When was it built?", out.at("/qa/title").asText());
        assertEquals("PICK", out.at("/qa/mode").asText(), "mode 是判题键");
        assertEquals("1394", out.at("/qa/options/0/label").asText(), "按 id 对齐,不按下标");
        assertEquals("Right", out.at("/qa/options/0/fb").asText());
        assertEquals("Qianlong era", out.at("/qa/options/1/label").asText());
        assertEquals(false, out.at("/qa/options/1/correct").asBoolean(), "correct 不可被覆盖");
        assertEquals("城隍山", out.at("/hangman/answer").asText(), "服务端判定的答案不覆盖");
        assertEquals("城", out.at("/hangman/pool/0").asText());
        assertEquals(0, out.at("/xp").asInt(), "非字符串值不覆盖");
    }

    @Test
    void filteredBlocksAlignByKeyNotIndex() throws Exception
    {
        // 玩家侧投影把 b1 过滤掉了:译文 b1 不能贴到 b2 上
        JsonNode projected = M.readTree("[{\"key\":\"b2\",\"type\":\"text\",\"content\":\"第二段\"}]");
        JsonNode overlay = M.readTree("[{\"key\":\"b1\",\"content\":\"First\"},{\"key\":\"b2\",\"content\":\"Second\"}]");
        JsonNode out = ContentI18nResolver.merge(projected.deepCopy(), overlay);
        assertEquals("Second", out.at("/0/content").asText());
        assertEquals(1, out.size());
    }

    @Test
    void nonJsonSourceReturnedUnchanged() throws Exception
    {
        assertEquals("plain", ContentI18nResolver.mergeJsonText("plain", M.readTree("{\"a\":\"b\"}")));
        assertNull(ContentI18nResolver.mergeJsonText(null, M.readTree("{}")));
    }

    @Test
    void hashMatchesBuildScript()
    {
        // 与 scripts/i18n/build_content_en_sql.py 的 sha1(utf8)[:8] 同口径
        assertEquals("4834a372", ContentI18nResolver.hash8("夜巡"));
    }

    @Test
    void languageDetection()
    {
        MockHttpServletRequest r = new MockHttpServletRequest();
        assertNull(ContentLang.requested(r), "什么都没带 = 未要求,接口不变");
        r.addHeader("Accept-Language", "en-US,en;q=0.9,zh-CN;q=0.8");
        assertEquals("en", ContentLang.requested(r));

        MockHttpServletRequest wx = new MockHttpServletRequest();
        wx.addHeader("Accept-Language", "en");
        wx.addHeader("Referer", "https://servicewechat.com/wx123/45/page-frame.html");
        assertNull(ContentLang.requested(wx), "小程序忽略系统语言");
        wx.setParameter("lang", "en");
        assertEquals("en", ContentLang.requested(wx), "显式 lang 参数仍生效");

        assertEquals("zh", ContentLang.fromAcceptLanguage("fr;q=0.5, zh-Hans;q=0.9"));
        assertNull(ContentLang.fromAcceptLanguage("fr-FR"));
        assertNull(ContentLang.normalize("de"));
        assertEquals("en", ContentLang.normalize("en_GB"));
    }
}
