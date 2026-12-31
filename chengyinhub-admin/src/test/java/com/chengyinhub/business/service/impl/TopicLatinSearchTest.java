package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.vo.PublicTopicListVO;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.common.utils.PinyinUtils;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** QA-223:拉丁字母关键词的匹配规则(纯内存,不连库)。真 SQL/分页见 PublicTopicLatinSearchMyBatisTest。 */
class TopicLatinSearchTest {

    @BeforeEach
    void resetPagination() {
        // 模拟 Mapper 不经过分页拦截器，每个用例从未分页的请求开始。
        com.github.pagehelper.PageHelper.clearPage();
    }

    @Test
    void latinQueryNormalizesCaseSpacesAndApostrophesAndRejectsEverythingElse() {
        assertEquals("shanghai", PinyinUtils.latinQuery("shanghai"));
        assertEquals("shanghai", PinyinUtils.latinQuery("Shanghai"));
        assertEquals("shanghai", PinyinUtils.latinQuery("  SHANGHAI  "));
        assertEquals("xian", PinyinUtils.latinQuery("xi'an"));
        assertEquals("xian", PinyinUtils.latinQuery("xi an"));
        assertEquals("xian", PinyinUtils.latinQuery("Xi\u2019An"));
        assertEquals("xian", PinyinUtils.latinQuery("xi-an"));
        assertEquals("b1", PinyinUtils.latinQuery("B1"));
        assertEquals("s", PinyinUtils.latinQuery("s"));
        // 中文、混写、通配符、反斜杠、正则元字符 ⇒ 不是拉丁关键词,只走原来的中文匹配
        assertNull(PinyinUtils.latinQuery("上海"));
        assertNull(PinyinUtils.latinQuery("上海sh"));
        assertNull(PinyinUtils.latinQuery("%"));
        assertNull(PinyinUtils.latinQuery("sh%"));
        assertNull(PinyinUtils.latinQuery("s_h"));
        assertNull(PinyinUtils.latinQuery("sh\\"));
        assertNull(PinyinUtils.latinQuery(".*"));
        assertNull(PinyinUtils.latinQuery("(a|b)+"));
        // 没有字母、空白、超长
        assertNull(PinyinUtils.latinQuery("310100"));
        assertNull(PinyinUtils.latinQuery("   "));
        assertNull(PinyinUtils.latinQuery(null));
        assertNotNull(PinyinUtils.latinQuery("a".repeat(PinyinUtils.MAX_LATIN_QUERY)));
        assertNull(PinyinUtils.latinQuery("a".repeat(PinyinUtils.MAX_LATIN_QUERY + 1)));
    }

    @Test
    void polyphonicCityNamesUseTheirRealReadingInsideLongerNamesToo() {
        assertArrayEquals(new String[]{"chong qing", "cq"}, PinyinUtils.toSearchKeys("重庆"));
        assertArrayEquals(new String[]{"chang sha", "cs"}, PinyinUtils.toSearchKeys("长沙"));
        assertArrayEquals(new String[]{"xia men", "xm"}, PinyinUtils.toSearchKeys("厦门"));
        assertArrayEquals(new String[]{"xi an", "xa"}, PinyinUtils.toSearchKeys("西安"));
        assertArrayEquals(new String[]{"cheng du", "cd"}, PinyinUtils.toSearchKeys("成都"));
        assertArrayEquals(new String[]{"chong qing ye you", "cqyy"}, PinyinUtils.toSearchKeys("重庆夜游"));
        assertArrayEquals(new String[]{"shang hai wai tan", "shwt"}, PinyinUtils.toSearchKeys("上海外滩"));
        // 地图那一路(toPinyin)不受影响
        assertEquals("zhongqing", PinyinUtils.toPinyin("重庆"));
    }

    @Test
    void cityListMatchesFullPinyinInitialsAndOneLetterOnlyAtTheStart() {
        assertEquals(List.of("上海"), PublicTopicListVO.cityNamesMatchingLatin(PinyinUtils.latinQuery("shanghai")));
        assertEquals(List.of("上海"), PublicTopicListVO.cityNamesMatchingLatin(PinyinUtils.latinQuery("Shanghai")));
        // 名字开头允许只打半个音节(边打边搜):sh 是 上海 的首字母,也是 shen yang / shen zhen / shi jia zhuang 的开头
        assertEquals(List.of("上海", "沈阳", "深圳", "石家庄"),
                PublicTopicListVO.cityNamesMatchingLatin(PinyinUtils.latinQuery("sh")));
        assertEquals(List.of("沈阳", "深圳"), PublicTopicListVO.cityNamesMatchingLatin("shen"));
        assertEquals(List.of("重庆"), PublicTopicListVO.cityNamesMatchingLatin("chongqing"));
        assertEquals(List.of("重庆"), PublicTopicListVO.cityNamesMatchingLatin("cq"));
        assertEquals(List.of(), PublicTopicListVO.cityNamesMatchingLatin("zhongqing"));
        assertEquals(List.of("长沙"), PublicTopicListVO.cityNamesMatchingLatin("changsha"));
        assertEquals(List.of("长沙"), PublicTopicListVO.cityNamesMatchingLatin("cs"));
        assertEquals(List.of("厦门"), PublicTopicListVO.cityNamesMatchingLatin("xiamen"));
        assertEquals(List.of("厦门"), PublicTopicListVO.cityNamesMatchingLatin("xm"));
        assertEquals(List.of("西安"), PublicTopicListVO.cityNamesMatchingLatin("xa"));
        // 「xian」是边打边搜:香港 xianggang 也以它开头,两城都给;「xi'an」规范化后同为 xian
        assertTrue(PublicTopicListVO.cityNamesMatchingLatin(PinyinUtils.latinQuery("xi'an")).contains("西安"));
        assertTrue(PublicTopicListVO.cityNamesMatchingLatin(PinyinUtils.latinQuery("xi an")).contains("西安"));
        // 一个字母只看首字母开头:q → 青岛(qd);「重庆 cq」第二个字母 q 不算
        List<String> q = PublicTopicListVO.cityNamesMatchingLatin("q");
        assertEquals(List.of("青岛"), q);
        assertFalse(PinyinUtils.matchesLatin("h", "shang hai", "sh", null), "一个字母不按全拼包含");
        assertTrue(PinyinUtils.matchesLatin("shang", "shang hai", "sh", null), "名字开头可以只打半个音节");
        assertTrue(PinyinUtils.matchesLatin("hai", "shang hai", "sh", null), "名字中间从音节开头、盖住整个音节");
        assertTrue(PinyinUtils.matchesLatin("waitan", "shang hai wai tan", "shwt", null));
        assertFalse(PinyinUtils.matchesLatin("ha", "shang hai", "sh", null), "名字中间半个音节不算");
        assertFalse(PinyinUtils.matchesLatin("ang", "shang hai", "sh", null), "音节中间起头不算");
        String[] shancheng = PinyinUtils.toSearchKeys("重庆山城步道");
        assertFalse(PinyinUtils.matchesLatin("sh", shancheng[0], shancheng[1], null), "sh 不扫出所有带「山」的名字");
        assertTrue(PinyinUtils.matchesLatin("shan", shancheng[0], shancheng[1], null));
    }

    @Test
    void englishNameMatchesWithoutSpacesOrCase() {
        String en = PinyinUtils.latinWords("Night Walk, on the Bund");
        assertEquals("night walk on the bund", en);
        assertTrue(PinyinUtils.matchesLatin(PinyinUtils.latinQuery("night walk"), "", "", en));
        assertTrue(PinyinUtils.matchesLatin(PinyinUtils.latinQuery("BUND"), "", "", en));
        assertFalse(PinyinUtils.matchesLatin(PinyinUtils.latinQuery("alk"), "", "", en), "英文名从词开头匹配");
        assertFalse(PinyinUtils.matchesLatin("n", "", "", en), "一个字母不匹配英文名,只看首字母开头");
    }

    @Test
    void likeEscapeKeepsWildcardsLiteral() {
        assertEquals("a\\%b\\_c\\\\d", PinyinUtils.escapeLike("a%b_c\\d"));
        assertEquals("上海", PinyinUtils.escapeLike("上海"));
        assertNull(PinyinUtils.escapeLike(null));
    }

    @Test
    void applyLatinSearchAddsIdsOnlyForLatinKeywordsAndCachesTheIndex() {
        TopicQueryService service = new TopicQueryService();
        CmsTopicMapper mapper = mock(CmsTopicMapper.class);
        ReflectionTestUtils.setField(service, "cmsTopicMapper", mapper);
        when(mapper.selectLatinSearchIndexRows()).thenReturn(List.of(
                row(1L, "上海外滩", null),
                row(2L, "北京胡同", null),
                row(3L, "城市夜行", "{\"en\":{\"name\":\"Night Walk\"}}")));

        CmsTopic chinese = new CmsTopic();
        chinese.setName("上海");
        service.applyLatinSearch(chinese);
        assertTrue(chinese.getParams().isEmpty(), "中文关键词不带任何新参数 ⇒ SQL 与今天一样");
        verifyNoInteractions(mapper);

        CmsTopic latin = new CmsTopic();
        latin.setName("Shanghai");
        service.applyLatinSearch(latin);
        assertEquals(List.of(1L), latin.getParams().get("latinTopicIds"));
        assertEquals(List.of("上海"), latin.getParams().get("latinCityNames"));

        CmsTopic english = new CmsTopic();
        english.setName("night walk");
        service.applyLatinSearch(english);
        assertEquals(List.of(3L), english.getParams().get("latinTopicIds"));

        CmsTopic city = new CmsTopic();
        city.setCityKeyword("BJ");
        service.applyLatinSearch(city);
        assertEquals(List.of("北京"), city.getParams().get("latinCityKeywordNames"));
        assertNull(city.getParams().get("latinTopicIds"));

        verify(mapper, times(1)).selectLatinSearchIndexRows();
        ReflectionTestUtils.setField(service, "latinIndexBuiltAt",
                System.currentTimeMillis() - TopicQueryService.LATIN_INDEX_TTL_MS - 1);
        service.applyLatinSearch(latin);
        verify(mapper, times(2)).selectLatinSearchIndexRows();
    }

    @Test
    void clientSuppliedLatinParamsAreAlwaysDiscarded() {
        TopicQueryService service = new TopicQueryService();
        CmsTopicMapper mapper = mock(CmsTopicMapper.class);
        ReflectionTestUtils.setField(service, "cmsTopicMapper", mapper);
        when(mapper.selectLatinSearchIndexRows()).thenReturn(List.of(row(1L, "上海外滩", null)));

        // 中文关键词 / 没有关键词:同名参数整个删掉(相当于 params[latinTopicIds]=9 被带进来)
        for (String keyword : new String[]{"上海", null, "%"}) {
            CmsTopic forged = forged();
            forged.setName(keyword);
            service.applyLatinSearch(forged);
            assertFalse(forged.getParams().containsKey("latinTopicIds"), String.valueOf(keyword));
            assertFalse(forged.getParams().containsKey("latinCityNames"), String.valueOf(keyword));
            assertFalse(forged.getParams().containsKey("latinCityKeywordNames"), String.valueOf(keyword));
            assertEquals("keep", forged.getParams().get("unrelated"), "别的参数不动");
        }
        // 拉丁关键词:服务端算出的值覆盖伪造值
        CmsTopic forged = forged();
        forged.setName("shanghai");
        service.applyLatinSearch(forged);
        assertEquals(List.of(1L), forged.getParams().get("latinTopicIds"));
        assertEquals(List.of("上海"), forged.getParams().get("latinCityNames"));
        assertFalse(forged.getParams().containsKey("latinCityKeywordNames"), "没传 city_keyword 就不留伪造的城市名");
    }

    @Test
    void callingAfterStartPageFailsInsteadOfCachingAPagedIndex() {
        TopicQueryService service = new TopicQueryService();
        CmsTopicMapper mapper = mock(CmsTopicMapper.class);
        ReflectionTestUtils.setField(service, "cmsTopicMapper", mapper);
        CmsTopic query = new CmsTopic();
        query.setName("shanghai");
        com.github.pagehelper.PageHelper.startPage(1, 3);
        try {
            assertThrows(IllegalStateException.class, () -> service.applyLatinSearch(query));
        } finally {
            com.github.pagehelper.PageHelper.clearPage();
        }
        verifyNoInteractions(mapper);
    }

    private static CmsTopic forged() {
        CmsTopic topic = new CmsTopic();
        topic.getParams().put("latinTopicIds", List.of(9L));
        topic.getParams().put("latinCityNames", List.of("x' or 1=1"));
        topic.getParams().put("latinCityKeywordNames", List.of("上海"));
        topic.getParams().put("unrelated", "keep");
        return topic;
    }

    @Test
    void indexBuildForFiveThousandTopicsIsFast() {
        List<Map<String, Object>> rows = new ArrayList<>();
        String[] names = {"上海外滩夜游", "重庆山城步道", "西安城墙骑行", "厦门鼓浪屿寻宝", "长沙橘子洲探秘"};
        for (int i = 0; i < 5000; i++) {
            rows.add(row((long) i, names[i % names.length] + i, i % 3 == 0 ? "{\"en\":{\"name\":\"Walk " + i + "\"}}" : null));
        }
        long start = System.nanoTime();
        int size = TopicQueryService.buildLatinIndex(rows).size();
        long ms = (System.nanoTime() - start) / 1_000_000;
        System.out.println("QA-223 latin index build: " + size + " topics in " + ms + " ms");
        assertEquals(5000, size);
        assertTrue(ms < 5000, "index build took " + ms + " ms");
    }

    private static Map<String, Object> row(Long id, String name, String i18n) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("name", name);
        m.put("i18n", i18n);
        return m;
    }
}
