package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.service.MysqlIntegrationTestConfig;
import com.chengyinhub.business.service.impl.TopicQueryService;
import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import com.github.pagehelper.PageInterceptor;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.sql.Connection;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * QA-223:拉丁字母关键词走真 CmsTopicMapper.xml + PageHelper + 真 MySQL。
 *
 * <p>钉住三件事:(1) 修复前(不调 applyLatinSearch,即 master 控制器发出的查询)「shanghai」一条都搜不到;
 * (2) 修复后第 1、2、3 页与总数一致,不是先查一页再在内存里过滤;(3) 隐藏/未发布/已删除/模板主题
 * 即使名字、英文名都命中,也照样不出现。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class PublicTopicLatinSearchMyBatisTest {
    private static final Set<Long> NEVER_VISIBLE = Set.of(9L, 10L, 11L, 12L);
    private String database;
    private JdbcTemplate admin;
    private TopicQueryService service;

    @BeforeAll void setup() throws Exception {
        assertTrue("127.0.0.1".equals(MybatisItDatabase.host()) || "localhost".equals(MybatisItDatabase.host()),
                "Only localhost scratch MySQL");
        String suite = "latin_search_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        String url = MybatisItDatabase.url(suite);
        database = MybatisItDatabase.databaseName(suite);
        admin = new JdbcTemplate(new DriverManagerDataSource(url.replace("/" + database + "?", "/mysql?"),
                MybatisItDatabase.user(), MybatisItDatabase.password()));
        assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(admin.queryForObject("SELECT VERSION()", String.class)));
        DriverManagerDataSource source = new DriverManagerDataSource(url, MybatisItDatabase.user(), MybatisItDatabase.password());
        try (Connection connection = source.getConnection(); Statement st = connection.createStatement()) {
            schema(st);
            for (int i = 1; i <= 7; i++) {
                topic(st, i, "上海外滩夜游" + i, "上海市黄浦区", 1, 1, 0, 0, null);
            }
            topic(st, 8, "北京胡同漫步", "北京市东城区", 1, 1, 0, 0, null);
            // 名字、英文名都命中,但各自有一道闸挡着:下架 / 未过审 / 已删除 / 模板
            topic(st, 9, "上海隐藏线", "上海市", 1, 0, 0, 0, "{\"en\":{\"name\":\"Secret Walk\"}}");
            topic(st, 10, "上海未发布", "上海市", 0, 1, 0, 0, "{\"en\":{\"name\":\"Secret Walk\"}}");
            topic(st, 11, "上海已删除", "上海市", 1, 1, 1, 0, "{\"en\":{\"name\":\"Secret Walk\"}}");
            topic(st, 12, "上海模板", "上海市", 1, 1, 0, 1, "{\"en\":{\"name\":\"Secret Walk\"}}");
            topic(st, 13, "城市夜行", "杭州市", 1, 1, 0, 0, "{\"en\":{\"name\":\"Night Walk\"}}");
            topic(st, 14, "重庆山城步道", "重庆市渝中区", 1, 1, 0, 0, null);
            topic(st, 15, "西安城墙骑行", "陕西省", 1, 1, 0, 0, null);
            topic(st, 16, "厦门鼓浪屿寻宝", "福建省", 1, 1, 0, 0, null);
            topic(st, 17, "长沙橘子洲探秘", "湖南省", 1, 1, 0, 0, null);
            topic(st, 18, "100%_好玩", "广州市", 1, 1, 0, 0, null);
        }
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/CmsTopicMapper.xml"),
                new ClassPathResource("mapper/business/CmsTopicNodeMapper.xml"));
        PageInterceptor paging = new PageInterceptor();
        Properties properties = new Properties();
        properties.setProperty("helperDialect", "mysql");
        paging.setProperties(properties);
        factory.setPlugins(paging);
        SqlSessionTemplate session = new SqlSessionTemplate(factory.getObject());
        service = new TopicQueryService();
        ReflectionTestUtils.setField(service, "cmsTopicMapper", session.getMapper(CmsTopicMapper.class));
        ReflectionTestUtils.setField(service, "cmsTopicNodeMapper", session.getMapper(CmsTopicNodeMapper.class));
    }

    /** surefire 同一线程跑多个类:别的类遗留的 PageHelper 线程变量会撞上 applyLatinSearch 的防呆(CI 实测)。 */
    @BeforeEach void noPendingPage() {
        PageHelper.clearPage();
    }

    @AfterAll void cleanup() {
        PageHelper.clearPage();
        if (database != null) admin.execute("DROP DATABASE " + database);
    }

    @Test void withoutTheFixLatinKeywordFindsNothing() {
        // master 控制器就是这样查的:keyword 原样进 name,不带拉丁参数。
        CmsTopic query = new CmsTopic();
        query.setName("shanghai");
        assertEquals(0L, total(query), "负控:没有 applyLatinSearch 时 shanghai 一条都搜不到(QA-223 的原始现象)");
        assertEquals(List.of(7L, 6L, 5L, 4L, 3L, 2L, 1L), ids(latin("shanghai", null)), "修复后能搜到");
    }

    @Test void pagesAndTotalAgreeForLatinKeyword() {
        List<Long> all = new ArrayList<>();
        for (int pageNum = 1; pageNum <= 3; pageNum++) {
            // 与控制器同一顺序:先 applyLatinSearch(可能重建索引,是一条 SQL),再 startPage
            CmsTopic query = latin("Shanghai", null);
            PageHelper.startPage(pageNum, 3);
            List<CmsTopic> page;
            try { page = service.selectPublicCmsTopicList(query); }
            finally { PageHelper.clearPage(); }
            assertEquals(7L, ((Page<?>) page).getTotal(), "每一页的总数都一样;page=" + pageNum);
            assertEquals(pageNum == 3 ? 1 : 3, page.size(), "page=" + pageNum);
            page.forEach(t -> all.add(t.getId()));
        }
        assertEquals(List.of(7L, 6L, 5L, 4L, 3L, 2L, 1L), all, "三页拼起来不重不漏,顺序仍是 id desc");
    }

    @Test void pinyinInitialsEnglishAndPolyphonicCitiesMatch() {
        assertEquals(List.of(7L, 6L, 5L, 4L, 3L, 2L, 1L), ids(latin("sh", null)));
        assertEquals(List.of(7L, 6L, 5L, 4L, 3L, 2L, 1L), ids(latin("SHANGHAI", null)));
        assertEquals(List.of(7L, 6L, 5L, 4L, 3L, 2L, 1L), ids(latin("s", null)), "一个字母只看首字母开头");
        assertEquals(List.of(14L), ids(latin("chongqing", null)));
        assertEquals(List.of(14L), ids(latin("cq", null)));
        assertEquals(List.of(), ids(latin("zhongqing", null)), "多音字按正确读音,不按 pinyin4j 的第一个读音");
        assertEquals(List.of(15L), ids(latin("xi'an", null)));
        assertEquals(List.of(15L), ids(latin("xi an", null)));
        assertEquals(List.of(16L), ids(latin("xiamen", null)));
        assertEquals(List.of(16L), ids(latin("xm", null)));
        assertEquals(List.of(17L), ids(latin("changsha", null)));
        assertEquals(List.of(17L, 13L), ids(latin("cs", null)), "长沙 cs / 城市夜行 csyx");
        assertEquals(List.of(13L), ids(latin("night walk", null)), "库里已有的英文名");
        assertEquals(List.of(13L), ids(latin("Night", null)));
    }

    @Test void forgedLatinParamsCannotRevealHiddenTopics() {
        // 客户端若能把 params[latinTopicIds]=9 之类塞进来:applyLatinSearch 每次都先清掉
        for (String keyword : new String[]{"上海", "shanghai", null}) {
            CmsTopic forged = new CmsTopic();
            forged.setName(keyword);
            forged.getParams().put("latinTopicIds", List.of(8L, 9L, 10L, 11L, 12L));
            forged.getParams().put("latinCityNames", List.of("北京"));
            forged.getParams().put("latinCityKeywordNames", List.of("北京"));
            service.applyLatinSearch(forged);
            List<Long> found = ids(forged);
            assertTrue(found.stream().noneMatch(NEVER_VISIBLE::contains), keyword + " -> " + found);
            if (keyword != null) assertFalse(found.contains(8L), keyword + " 不该因伪造参数带出北京主题");
        }
    }

    @Test void hiddenUnreleasedDeletedAndTemplateTopicsStayInvisible() {
        for (String keyword : new String[]{"shanghai", "sh", "s", "secret walk", "secret", "shyc", "上海"}) {
            List<Long> found = ids(latin(keyword, null));
            assertTrue(found.stream().noneMatch(NEVER_VISIBLE::contains), keyword + " -> " + found);
        }
        assertEquals(List.of(), ids(latin("secret walk", null)), "英文名只挂在不可见主题上 ⇒ 零条");
        assertEquals(List.of(), ids(latin(null, "secret")));
    }

    @Test void chineseKeywordsBehaveAsToday() {
        CmsTopic plain = new CmsTopic();
        plain.setName("上海");
        CmsTopic applied = latin("上海", null);
        assertTrue(applied.getParams().isEmpty(), "中文关键词不带新参数");
        assertEquals(ids(plain), ids(applied));
        assertEquals(List.of(7L, 6L, 5L, 4L, 3L, 2L, 1L), ids(applied));
        assertEquals(List.of(14L), ids(latin("重庆", null)));
    }

    @Test void cityKeywordAcceptsPinyinAndInitials() {
        assertEquals(List.of(7L, 6L, 5L, 4L, 3L, 2L, 1L), ids(latin(null, "shanghai")));
        assertEquals(List.of(7L, 6L, 5L, 4L, 3L, 2L, 1L), ids(latin(null, "Sh")));
        assertEquals(List.of(7L, 6L, 5L, 4L, 3L, 2L, 1L), ids(latin(null, "上海")));
        assertEquals(List.of(14L), ids(latin(null, "chongqing")));
        assertEquals(List.of(8L), ids(latin(null, "bj")));
    }

    @Test void wildcardsAreLiteralText() {
        assertEquals(List.of(18L), ids(latin("%", null)), "% 只匹配名字里真有 % 的主题,不再匹配全部");
        assertEquals(List.of(18L), ids(latin("_", null)));
        assertEquals(List.of(18L), ids(latin("100%_", null)));
        assertEquals(List.of(), ids(latin("\\", null)));
        assertEquals(List.of(), ids(latin(null, "%")));
    }

    private CmsTopic latin(String keyword, String cityKeyword) {
        CmsTopic query = new CmsTopic();
        query.setName(keyword);
        query.setCityKeyword(cityKeyword);
        service.applyLatinSearch(query);
        return query;
    }

    private List<Long> ids(CmsTopic query) {
        return service.selectPublicCmsTopicList(query).stream().map(CmsTopic::getId).toList();
    }

    private long total(CmsTopic query) {
        PageHelper.startPage(1, 3);
        try { return ((Page<?>) service.selectPublicCmsTopicList(query)).getTotal(); }
        finally { PageHelper.clearPage(); }
    }

    private static void topic(Statement st, long id, String name, String address, int status, int userStatus,
                              int delFlag, int template, String i18n) throws Exception {
        st.execute("INSERT INTO cms_topic (id,name,address_name,status,user_status,merchant_status,del_flag,is_template,"
                + "location_count,route_mode,i18n) VALUES (" + id + ",'" + name + "','" + address + "'," + status + ","
                + userStatus + ",1," + delFlag + "," + template + ",0,'LINEAR'," + (i18n == null ? "NULL" : "'" + i18n + "'") + ")");
    }

    private void schema(Statement st) throws Exception {
        st.execute("DROP TABLE IF EXISTS cms_topic");
        st.execute("CREATE TABLE cms_topic (id BIGINT PRIMARY KEY, member_id BIGINT, club_id BIGINT,"
                + " topic_type INT, product_type INT, circle_theme_code VARCHAR(24),"
                + " source_template_topic_id BIGINT, complete_rule_json JSON, route_mode VARCHAR(20),"
                + " route_graph_json JSON, config_version BIGINT, published_route_graph_json JSON,"
                + " published_config_version BIGINT, game_module_config_json JSON,"
                + " theme_runtime_config_json JSON, published_theme_runtime_config_json JSON,"
                + " journey_rules_json JSON,"
                + " journey_story_json JSON,"
                + " fee_platform_rate DECIMAL(10,4), fee_guarantee_base_rate DECIMAL(10,4),"
                + " fee_guarantee_step_rate DECIMAL(10,4), fee_guarantee_max_merchant TINYINT,"
                + " topic_id BIGINT, name VARCHAR(120), subtitle VARCHAR(120), description TEXT,"
                + " address_name VARCHAR(120), total_time INT, total_mileage DECIMAL(10,2),"
                + " location_count INT, template_count INT, start_date DATETIME, end_date DATETIME,"
                + " img_url VARCHAR(255), img_arr TEXT, category_ids VARCHAR(100), status TINYINT,"
                + " reason VARCHAR(255), user_status TINYINT, merchant_status TINYINT,"
                + " open_club_pool TINYINT, merchant_sign_up_start_date DATETIME,"
                + " merchant_sign_up_end_date DATETIME, del_flag TINYINT, is_sync TINYINT,"
                + " is_recommend TINYINT, check_status TINYINT, is_settlement TINYINT,"
                + " publish_mode VARCHAR(16), beta_flag TINYINT, audio_url VARCHAR(500),"
                + " audio_duration INT, self_play TINYINT, self_play_price DECIMAL(10,2),"
                + " self_play_quota INT, team_mode TINYINT, team_max_members INT, xp_budget INT,"
                + " finish_medal_name VARCHAR(40), finish_medal_img VARCHAR(255),"
                + " complete_reward_coupon_id BIGINT, recruit_deadline DATETIME,"
                + " club_coop_open TINYINT NOT NULL DEFAULT 1, club_pinned TINYINT NOT NULL DEFAULT 0,"
                + " club_member_only TINYINT NOT NULL DEFAULT 0,"
                + " recruit_extend_count TINYINT, lifecycle TINYINT, sale_end_at DATETIME,"
                + " selling_started_at DATETIME, source_topic_id BIGINT, circle_reviewed_at DATETIME,"
                + " is_template TINYINT, create_by VARCHAR(64), create_time DATETIME,"
                + " update_by VARCHAR(64), update_time DATETIME,"
                // 共享 resultMap/CmsTopic 已消费这两列;真实来源见 migration_o14_cms_topic_city_code_20261022.sql
                // 与 migration_topic_location_contract_20261107.sql。测试建表语句,不是生产 DDL。
                + " city_code VARCHAR(32), content_contract_json JSON, i18n JSON)");
        st.execute("CREATE TABLE cms_topic_like(id BIGINT PRIMARY KEY,data_id BIGINT,member_id BIGINT)");
        st.execute("CREATE TABLE cms_topic_template_meta(topic_id BIGINT PRIMARY KEY,del_flag INT,template_status VARCHAR(20))");
        st.execute("CREATE TABLE merchant_chapter_application(id BIGINT PRIMARY KEY,topic_id BIGINT,chapter_id BIGINT,merchant_id BIGINT,status INT,del_flag INT)");
        st.execute("DROP TABLE IF EXISTS club");
        st.execute("CREATE TABLE club (id BIGINT PRIMARY KEY, member_id BIGINT, del_flag INT)");
        // 「只对成员可见」那道闸引用成员表与报名表。本 fixture 的主题 club_member_only 全是 0、
        // 短路后取不到数,但 MySQL 解析阶段同样要求表存在 —— 缺了会假红。
        st.execute("DROP TABLE IF EXISTS club_member");
        st.execute("CREATE TABLE club_member (id BIGINT PRIMARY KEY, club_id BIGINT, member_id BIGINT,"
                + " status INT, del_flag INT)");
        // 「已付款的人放行」那条现在按 owner_type 分两档,场次票要经 cms_activity 回溯源主题。
        st.execute("DROP TABLE IF EXISTS cms_activity");
        st.execute("CREATE TABLE cms_activity (id BIGINT PRIMARY KEY, topic_id BIGINT, club_id BIGINT,"
                + " del_flag TINYINT NOT NULL DEFAULT 0)");
        st.execute("DROP TABLE IF EXISTS cms_registration");
        st.execute("CREATE TABLE cms_registration (id BIGINT PRIMARY KEY, owner_type INT, owner_id BIGINT,"
                + " member_id BIGINT, topic_id BIGINT, del_flag INT NOT NULL DEFAULT 0,"
                + " registration_status INT, payment_status INT)");
        // 圈层闸的子查询要引用这三张表 —— 本 fixture 的主题 circle_theme_code 全是 NULL、
        // 短路后根本不会取数,但 MySQL 解析阶段仍要求表存在,缺了会假红。
        st.execute("DROP TABLE IF EXISTS merchant_chapter_offer");
        st.execute("CREATE TABLE merchant_chapter_offer (id BIGINT PRIMARY KEY, topic_id BIGINT,"
                + " chapter_id BIGINT, merchant_id BIGINT, status INT, valid_end DATETIME, withdraw_reason VARCHAR(255))");
        st.execute("DROP TABLE IF EXISTS merchant_circle_supply_profile");
        st.execute("CREATE TABLE merchant_circle_supply_profile (id BIGINT PRIMARY KEY,"
                + " offer_id BIGINT, is_current TINYINT, checked_at DATETIME)");
        st.execute("DROP TABLE IF EXISTS cms_topic_chapter");
        st.execute("CREATE TABLE cms_topic_chapter (id BIGINT PRIMARY KEY, circle_enabled TINYINT)");
        st.execute("CREATE TABLE cms_topic_node (id BIGINT PRIMARY KEY, topic_id BIGINT, chapter_id BIGINT, name VARCHAR(255), description VARCHAR(255), address VARCHAR(255), longitude VARCHAR(255), latitude VARCHAR(255), img_url VARCHAR(255), node_time BIGINT, template_id BIGINT, merchant_member_id BIGINT, node_audit_status BIGINT, node_audit_reason VARCHAR(255), node_audit_member_id BIGINT, node_audit_time DATETIME, checkin_code VARCHAR(255), business_time VARCHAR(255), status BIGINT, sort_id BIGINT, xp_value BIGINT, hook_text VARCHAR(255), card_hook_long VARCHAR(255), fragment_text VARCHAR(255), unlock_after_node_id BIGINT, create_by VARCHAR(255), create_time DATETIME, update_by VARCHAR(255), update_time DATETIME) ENGINE=InnoDB");
    }
}
