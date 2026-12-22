package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.domain.vo.PublicTopicListVO;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.pooled.PooledDataSource;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactory;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.sql.Statement;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** 路线票通知的取数与按城市编号找路线:都是 where 条件的事,跑真库。 */
class RouteTicketNoticeMySqlIT {

    private static SqlSessionFactory factory;

    @BeforeAll
    static void schema() throws Exception {
        Configuration cfg = new Configuration();
        cfg.getTypeAliasRegistry().registerAlias("CmsRegistration", CmsRegistration.class);
        cfg.getTypeAliasRegistry().registerAlias("CmsTopic", CmsTopic.class);
        cfg.getTypeAliasRegistry().registerAlias("CmsActivity", CmsActivity.class);
        cfg.setEnvironment(new Environment("route-ticket-notice", new JdbcTransactionFactory(), new PooledDataSource(
                "com.mysql.cj.jdbc.Driver", MybatisItDatabase.url("route_ticket_notice"),
                MybatisItDatabase.user(), MybatisItDatabase.password())));
        for (String r : new String[]{"mapper/business/CmsRegistrationMapper.xml", "mapper/business/CmsTopicMapper.xml"}) {
            try (InputStream in = Resources.getResourceAsStream(r)) {
                new XMLMapperBuilder(in, cfg, r, cfg.getSqlFragments()).parse();
            }
        }
        factory = new SqlSessionFactoryBuilder().build(cfg);
        try (SqlSession s = factory.openSession(true)) {
            ItSchema.apply(s.getConnection(), "it-schema/complaint-it-schema.sql");
        }
    }

    /** id、路线、购买类型、支付状态、实付、几天前买、几天后到期。 */
    private static void ticket(Statement st, long id, long topic, int kind, int status, String paid,
                               int boughtDaysAgo, int expiresInDays) throws Exception {
        st.execute("insert into cms_registration (id,registration_no,owner_type,owner_id,activity_title,member_id,"
                + "ticket_id,ticket_price,pay_expire_time,order_num,original_amount,total_amount,payable_amount,payment_status,registration_status,"
                + "purchase_kind,payment_time,create_time,expires_at) values (" + id + ",'N" + id + "',1," + topic
                + ",'路线',51,0," + paid + ",now(),1," + paid + "," + paid + "," + paid + "," + status + "," + status + "," + kind
                + ",date_sub(now(),interval " + boughtDaysAgo + " day),date_sub(now(),interval " + boughtDaysAgo
                + " day),date_add(now(),interval " + expiresInDays + " day))");
    }

    private static List<Long> ids(List<CmsRegistration> rows) {
        return rows.stream().map(CmsRegistration::getId).collect(Collectors.toList());
    }

    @Test
    void picksLivePaidRouteTicketsOnly() throws Exception {
        try (SqlSession s = factory.openSession(true)) {
            CmsRegistrationMapper mapper = s.getMapper(CmsRegistrationMapper.class);
            try (Statement st = s.getConnection().createStatement()) {
                st.execute("delete from cms_registration");
                ticket(st, 1, 41, 2, 2, "29", 85, 5);    // 快到期
                ticket(st, 2, 41, 2, 2, "29", 10, 80);   // 还早
                ticket(st, 3, 41, 2, 2, "29", 95, -5);   // 已过期
                ticket(st, 4, 41, 2, 2, "0", 85, 5);     // 通行证领的 ¥0 票
                ticket(st, 5, 41, 2, 2, "29", 1, 5);     // 刚买、路线本来就快结束
                ticket(st, 6, 41, 1, 2, "29", 85, 5);    // 带队票
                ticket(st, 7, 41, 2, 3, "29", 85, 5);    // 已退款
                ticket(st, 8, 42, 2, 2, "29", 85, 5);    // 别的路线
            }
            assertEquals(Arrays.asList(1L, 2L, 4L, 5L), ids(mapper.selectUnexpiredPaidRoutePasses(41L)));
            Date now = new Date();
            List<CmsRegistration> expiring = mapper.selectPaidRoutePassesExpiringBetween(
                    now, new Date(now.getTime() + 7L * 86400_000), 7);
            assertEquals(Arrays.asList(1L, 8L), ids(expiring));
            assertEquals(Long.valueOf(42L), expiring.get(1).getOwnerId(), "判断票有没有送出去要用路线 id");
        }
    }

    @Test
    void beijingDoesNotMatchBeijingRoadInShanghai() throws Exception {
        try (SqlSession s = factory.openSession(true)) {
            CmsTopic query = new CmsTopic();
            query.setCityKeyword("北京");
            query.setCityCodePrefixes(PublicTopicListVO.cityCodePrefixes("北京"));
            String sql = s.getConfiguration().getMappedStatement(
                    CmsTopicMapper.class.getName() + ".selectPublicCmsTopicList_COUNT").getBoundSql(query).getSql();
            String city = sql.substring(sql.indexOf("(left(city_code"));
            city = city.substring(0, city.indexOf("'%'))") + 5)
                    .replaceFirst("\\?", "'1100'").replaceFirst("\\?", "'1101'").replaceFirst("\\?", "'1102'").replaceFirst("\\?", "'北京'");
            try (Statement st = s.getConnection().createStatement()) {
                st.execute("create temporary table t (id bigint, city_code varchar(20), address_name varchar(200))");
                st.execute("insert into t values (1,'310100','上海市黄浦区北京西路'),(2,'110100','三里屯一带'),"
                        + "(3,null,'北京市朝阳区'),(4,'','上海市静安区')");
                try (java.sql.ResultSet rows = st.executeQuery("select group_concat(id order by id) from t where " + city)) {
                    rows.next();
                    assertEquals("2,3", rows.getString(1));
                }
            }
        }
    }
}
