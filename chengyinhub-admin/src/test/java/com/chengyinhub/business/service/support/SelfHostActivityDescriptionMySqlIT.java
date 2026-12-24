package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.service.IOmsTicketService;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.pooled.PooledDataSource;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.InputStream;
import java.sql.Connection;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 主题发布生成活动:主题简介能存 8000 字,活动那份原来只有 500,长简介的主题发布不了。真 MySQL。 */
class SelfHostActivityDescriptionMySqlIT {
    private static final String MIGRATION = "sql/migration_20261223_activity_description_8000.sql";
    private static final String LONG = "每天傍晚，失物招领处的灯会亮起。".repeat(60).substring(0, 864);
    private static final Long OWNER = 42L;
    private static PooledDataSource source;
    private static JdbcTemplate db;
    private static CmsActivityMapper activities;

    @BeforeAll
    static void database() throws Exception {
        source = new PooledDataSource("com.mysql.cj.jdbc.Driver", MybatisItDatabase.url("activity_description"),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        try (Connection connection = source.getConnection()) {
            ItSchema.apply(connection, "it-schema/run41-prod-ddl.sql");
        }
        db = new JdbcTemplate(source);
        Configuration configuration = new Configuration();
        configuration.getTypeAliasRegistry().registerAliases("com.chengyinhub.business.domain");
        String resource = "mapper/business/CmsActivityMapper.xml";
        try (InputStream input = SelfHostActivityDescriptionMySqlIT.class.getClassLoader().getResourceAsStream(resource)) {
            new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
        }
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setConfiguration(configuration);
        activities = new SqlSessionTemplate(factory.getObject()).getMapper(CmsActivityMapper.class);
    }

    @AfterAll
    static void close() {
        if (source != null) source.forceCloseAll();
    }

    @Test
    void longTopicDescriptionReachesActivityUncut() throws Exception {
        String wide = column();
        db.execute("ALTER TABLE cms_activity MODIFY COLUMN description varchar(500) CHARACTER SET utf8mb4 "
                + "COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT '活动描述'");
        String narrow = column();
        publish(1L, "旧的短简介");
        assertThrows(DataIntegrityViolationException.class, () -> publish(2L, LONG));

        for (int run = 0; run < 2; run++) {          // 能重复跑
            try (Connection connection = source.getConnection()) {
                ItSchema.applyMigrations(connection, MIGRATION);
            }
        }

        assertEquals(narrow.replace("varchar(500)", "varchar(8000)"), column());   // 只变宽,别的都没动
        assertEquals(wide, column());                                            // 建表文件和迁移一致
        assertEquals("旧的短简介", saved(1L));
        publish(2L, LONG);
        assertEquals(LONG, saved(2L));
        publish(3L, "字".repeat(8000));
        assertEquals("字".repeat(8000), saved(3L));

        String edited = "改过:" + LONG;                // 再改主题,已有的活动跟着更新
        service(3L, edited).refreshSelfHostActivity(3L, OWNER, "publisher");
        assertEquals(edited, saved(3L));
    }

    private static void publish(Long topicId, String description) {
        service(topicId, description).ensureSelfHostActivityShell(topicId);
    }

    private static TopicSelfHostActivityService service(Long topicId, String description) {
        CmsTopic topic = new CmsTopic();
        topic.setId(topicId);
        topic.setMemberId(OWNER);
        topic.setCreateBy("publisher");
        topic.setName("最后一件失物");
        topic.setDescription(description);
        topic.setStatus(1);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        when(topics.selectCmsTopicById(topicId)).thenReturn(topic);
        TopicSelfHostActivityService service = new TopicSelfHostActivityService();
        ReflectionTestUtils.setField(service, "cmsTopicMapper", topics);
        ReflectionTestUtils.setField(service, "cmsActivityMapper", activities);
        ReflectionTestUtils.setField(service, "omsTicketService", mock(IOmsTicketService.class));
        ReflectionTestUtils.setField(service, "cmsRegistrationMapper", mock(CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(service, "settlementDebtLedger", mock(SettlementDebtLedger.class));
        return service;
    }

    private static String saved(Long topicId) {
        return db.queryForObject("SELECT description FROM cms_activity WHERE topic_id = ?", String.class, topicId);
    }

    private static String column() {
        return db.queryForObject("SELECT CONCAT_WS('|', column_type, character_set_name, collation_name, is_nullable, "
                + "IFNULL(column_default, 'NULL'), column_comment) FROM information_schema.columns "
                + "WHERE table_schema = DATABASE() AND table_name = 'cms_activity' AND column_name = 'description'", String.class);
    }
}
