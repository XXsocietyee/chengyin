package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.RoamPoi;
import com.chengyinhub.business.domain.RoamSession;
import com.chengyinhub.business.domain.vo.CityNodeVO;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.pooled.PooledDataSource;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** cityNodeSelect 的评价聚合:与改动前逐据点子查询的结果逐个相同,且评论表每次请求只读一遍。 */
class CityNodeRatingAggregationTest {

    /** 改动前的两条相关子查询原文,作为等价基准。 */
    private static final String OLD_RATING = "select round(avg(c.rating),1) from ums_comment c where c.owner_type=4 and c.owner_id=p.id"
            + " and c.status=1 and c.del_flag=0 and (c.reply_id is null or c.reply_id=0)";
    private static final String OLD_COUNT = "select count(*) from ums_comment c where c.owner_type=4 and c.owner_id=p.id"
            + " and c.status=1 and c.del_flag=0 and c.rating between 1 and 5 and (c.reply_id is null or c.reply_id=0)";

    private static final long NONE = 1, ONE = 2, MANY = 3, HIDDEN_ONLY = 4, ZERO_RATING = 5, NULL_RATING = 6, OFFLINE = 7;

    private PooledDataSource dataSource;
    private Configuration configuration;
    private SqlSession session;
    private RoamMapper mapper;

    @BeforeEach
    void setUp() throws Exception {
        dataSource = new PooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:city_node_rating;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "");
        configuration = new Configuration(new Environment("test", new JdbcTransactionFactory(), dataSource));
        configuration.getTypeAliasRegistry().registerAlias("RoamPoi", RoamPoi.class);
        configuration.getTypeAliasRegistry().registerAlias("RoamSession", RoamSession.class);
        String resource = "mapper/business/RoamMapper.xml";
        try (InputStream in = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(in, configuration, resource, configuration.getSqlFragments()).parse();
        }
        session = new SqlSessionFactoryBuilder().build(configuration).openSession(true);
        mapper = session.getMapper(RoamMapper.class);
        sql("create table ums_comment (id bigint auto_increment primary key, owner_type int, owner_id bigint, rating int, reply_id bigint, status int, del_flag int)");
        sql("create table roam_poi_reward_log (poi_id bigint, member_id bigint, status int)");
        sql("create table member_collectible (member_id bigint, ref_id bigint, coll_type int, create_time timestamp)");
        sql("create table roam_poi (id bigint primary key, name varchar(80), type int, lat decimal(10,6), lng decimal(10,6), radius_m int, address varchar(255), description varchar(255), city_code varchar(20), status int, merchant_id bigint, template_id bigint, node_level int, tags varchar(255), cover_img varchar(500), audit_status int, application_type int, gallery_json text, quotes_json text, photo_credit text, photo_required int, badge_code varchar(80))");
        sql("create table mms_merchant (id bigint primary key, name varchar(80), logo varchar(500), address varchar(255), phone varchar(50), status int default 1, account_status int default 1, del_flag int default 0)");
        sql("create table cms_member_template (id bigint primary key, title varchar(80), description varchar(255), interaction_type varchar(40), validation_method int, coupon_id bigint, question_name varchar(255), question_a varchar(255), question_b varchar(255), question_c varchar(255), question_d varchar(255), photo_require_desc varchar(255))");
        sql("insert into mms_merchant(id,name) values (88,'shop'),(89,'other')");
        for (long id = NONE; id <= OFFLINE; id++) {
            sql("insert into roam_poi(id,name,type,lat,lng,status,merchant_id) values (" + id + ",'poi-" + id + "',2,30,120,"
                    + (id == OFFLINE ? 0 : 1) + ",88)");
            sql("insert into member_collectible values (7," + id + ",3,timestamp '2026-01-0" + (id == 4 ? 3 : id) + " 00:00:00')");
        }
        sql("insert into roam_poi(id,name,type,status,merchant_id) values (20,'other',2,1,89)");
        comment(4, ONE, "4", "null", 1, 0);
        for (int i = 0; i < 40; i++) comment(4, MANY, String.valueOf(i % 5 + 1), i % 2 == 0 ? "0" : "null", 1, 0);
        comment(4, MANY, "5", "9", 1, 0);      // 回复
        comment(4, MANY, "5", "null", 2, 0);   // 隐藏
        comment(4, MANY, "5", "null", 1, 2);   // 已删
        comment(1, MANY, "5", "null", 1, 0);   // 同 id 的主题评论
        comment(4, HIDDEN_ONLY, "5", "null", 0, 0);
        comment(4, ZERO_RATING, "0", "null", 1, 0); // 0 分计入均分、不计条数
        comment(4, ZERO_RATING, "5", "null", 1, 0);
        comment(4, NULL_RATING, "null", "null", 1, 0);
        comment(4, OFFLINE, "2", "null", 1, 0);
        comment(4, 20, "1", "null", 1, 0);
    }

    @AfterEach
    void tearDown() {
        sql("drop all objects");
        session.close();
        dataSource.forceCloseAll();
    }

    private void sql(String sql) {
        try (Statement st = session.getConnection().createStatement()) {
            st.execute(sql);
        } catch (Exception e) {
            throw new IllegalStateException(sql, e);
        }
    }

    private void comment(int ownerType, long owner, String rating, String reply, int status, int del) {
        sql("insert into ums_comment(owner_type,owner_id,rating,reply_id,status,del_flag) values (" + ownerType + "," + owner + ","
                + rating + "," + reply + "," + status + "," + del + ")");
    }

    private void assertSameAsOldSql(CityNodeVO node) throws Exception {
        try (Statement st = session.getConnection().createStatement(); ResultSet rs = st.executeQuery(
                "select (" + OLD_RATING + "), (" + OLD_COUNT + ") from roam_poi p where p.id=" + node.getPoiId())) {
            rs.next();
            Object average = rs.getObject(1);
            assertEquals(average == null ? null : rs.getDouble(1), node.getAverageRating(), "average poi=" + node.getPoiId());
            assertEquals(rs.getInt(2), node.getRatingCount(), "count poi=" + node.getPoiId());
        }
    }

    private static List<Long> ids(List<CityNodeVO> nodes) {
        return nodes.stream().map(CityNodeVO::getPoiId).collect(Collectors.toList());
    }

    @Test
    void everyEntryPointMatchesTheOldPerPlaceSubqueries() throws Exception {
        List<CityNodeVO> all = new ArrayList<>();
        for (long id = NONE; id <= OFFLINE; id++) all.add(mapper.selectMerchantNodeDetail(id));
        for (long id = NONE; id < OFFLINE; id++) all.add(mapper.selectPlayerMerchantNodeDetail(id, 0L));
        List<CityNodeVO> mine = mapper.selectMyNodes(88L);
        assertEquals(Arrays.asList(6L, 5L, 4L, 3L, 2L, 1L, 7L), ids(mine), "上架在前、id 倒序");
        List<CityNodeVO> favorites = mapper.selectFavoriteMerchantNodes(7L);
        assertEquals(Arrays.asList(6L, 5L, 4L, 3L, 2L, 1L), ids(favorites), "收藏时间倒序、并列按 id 倒序,下架不出");
        CityNodeVO active = mapper.selectActiveMerchantNode(88L);
        assertEquals(6L, active.getPoiId());
        all.addAll(mine);
        all.addAll(favorites);
        all.add(active);
        all.add(mapper.selectActiveMerchantNode(89L));
        for (CityNodeVO node : all) assertSameAsOldSql(node);
    }

    @Test
    void noOneAndManyCommentsHaveTheExpectedFigures() {
        CityNodeVO none = mapper.selectMerchantNodeDetail(NONE);
        assertNull(none.getAverageRating());
        assertEquals(0, none.getRatingCount());
        CityNodeVO one = mapper.selectMerchantNodeDetail(ONE);
        assertEquals(4.0, one.getAverageRating());
        assertEquals(1, one.getRatingCount());
        CityNodeVO many = mapper.selectMerchantNodeDetail(MANY);
        assertEquals(3.0, many.getAverageRating());
        assertEquals(40, many.getRatingCount());
    }

    /** 评论表在语句里只出现一次、不引用外层据点行,聚合因此与据点数无关。 */
    @Test
    void commentTableIsReadOncePerRequest() {
        for (String id : new String[]{"selectMyNodes", "selectFavoriteMerchantNodes", "selectActiveMerchantNode",
                "selectMerchantNodeDetail", "selectPlayerMerchantNodeDetail"}) {
            BoundSql bound = configuration.getMappedStatement(RoamMapper.class.getName() + "." + id)
                    .getBoundSql(Collections.singletonMap("id", 1L));
            String sql = bound.getSql().replaceAll("\\s+", " ");
            assertEquals(2, sql.split("ums_comment", -1).length, id);
            String aggregate = sql.substring(sql.indexOf("from ums_comment"), sql.indexOf(") poi_rating"));
            assertEquals(-1, aggregate.indexOf("p."), id + " 聚合不得引用外层据点:" + aggregate);
            assertEquals(-1, sql.indexOf("${"), id);
        }
    }
}
