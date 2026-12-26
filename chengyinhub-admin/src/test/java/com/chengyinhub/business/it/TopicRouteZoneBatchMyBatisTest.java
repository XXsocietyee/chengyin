package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.vo.TopicContentRevisionView;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.service.support.ClubEventTimezoneResolver;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.pooled.PooledDataSource;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactory;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.sql.Statement;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

/**
 * 一页主题的已发布路线冻结时区:真 MyBatis + 真 MySQL,跑仓库里那份 CmsTopicMapper.xml。
 * 每个主题只取 revision_no 最大的那条修订的 manifest(与 selectLatestContentRevisionHeader 同一判据);
 * 没有修订的主题不出现;一次查询。
 */
class TopicRouteZoneBatchMyBatisTest {

    private static final String LA = "America/Los_Angeles";

    @Test
    void latestPublishedManifestPerTopicInOneStatement() throws Exception {
        SqlSessionFactory f = factory();
        try (SqlSession s = f.openSession(true)) {
            Statement st = s.getConnection().createStatement();
            st.execute("DROP TABLE IF EXISTS cms_topic_content_revision");
            st.execute("CREATE TABLE cms_topic_content_revision (id BIGINT AUTO_INCREMENT PRIMARY KEY,"
                    + " topic_id BIGINT NOT NULL, revision_no BIGINT NOT NULL, schema_version INT, content_sha256 CHAR(64),"
                    + " public_manifest_json LONGTEXT, source_content_revision_id BIGINT, origin VARCHAR(32), create_time DATETIME,"
                    + " UNIQUE KEY uk_topic_revision_no (topic_id, revision_no))");
            // 主题 1:旧修订是柏林,最新修订是洛杉矶 ⇒ 洛杉矶;主题 2:最新修订没有冻结时区 ⇒ 未声明(不回退旧修订);
            // 主题 3:没有修订;主题 4:不在本页。
            st.execute("INSERT INTO cms_topic_content_revision(topic_id, revision_no, public_manifest_json) VALUES"
                    + " (1, 1, '" + manifest("Europe/Berlin") + "'),"
                    + " (1, 2, '" + manifest(LA) + "'),"
                    + " (2, 1, '" + manifest(LA) + "'),"
                    + " (2, 2, '{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"US\"}}'),"
                    + " (4, 1, '" + manifest(LA) + "')");
            CmsTopicMapper mapper = s.getMapper(CmsTopicMapper.class);

            List<TopicContentRevisionView> rows = mapper.selectLatestContentRevisionManifestsByTopicIds(Arrays.asList(1L, 2L, 3L));
            Map<Long, Long> revisionByTopic = new HashMap<>();
            for (TopicContentRevisionView row : rows) revisionByTopic.put(row.getTopicId(), row.getRevisionNo());
            assertEquals(Map.of(1L, 2L, 2L, 2L), revisionByTopic, "每个主题一条,且是最新修订");

            ClubEventTimezoneResolver resolver = new ClubEventTimezoneResolver(mock(CmsActivityMapper.class), mapper);
            Map<Long, String> zones = resolver.routeZoneIdsOf(Arrays.asList(1L, 2L, 3L));
            assertEquals(Map.of(1L, LA), zones, "旧修订的时区不混进来;没有就不猜");
            assertTrue(resolver.routeZoneIdsOf(Arrays.asList(99L)).isEmpty());
            st.execute("DROP TABLE cms_topic_content_revision");
        }
    }

    private static String manifest(String zone) {
        return "{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"US\",\"timezone\":\"" + zone + "\"}}";
    }

    private SqlSessionFactory factory() throws Exception {
        Configuration cfg = new Configuration();
        cfg.getTypeAliasRegistry().registerAlias("CmsTopic", CmsTopic.class);
        PooledDataSource ds = new PooledDataSource(
                "com.mysql.cj.jdbc.Driver",
                MybatisItDatabase.url("topic_route_zone_batch"),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        cfg.setEnvironment(new Environment("it", new JdbcTransactionFactory(), ds));
        try (InputStream in = Resources.getResourceAsStream("mapper/business/CmsTopicMapper.xml")) {
            new XMLMapperBuilder(in, cfg, "mapper/business/CmsTopicMapper.xml", cfg.getSqlFragments()).parse();
        }
        return new SqlSessionFactoryBuilder().build(cfg);
    }
}
