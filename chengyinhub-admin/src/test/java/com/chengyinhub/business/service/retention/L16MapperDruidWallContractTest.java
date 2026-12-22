package com.chengyinhub.business.service.retention;

import com.alibaba.druid.wall.WallConfig;
import com.alibaba.druid.wall.spi.MySqlWallProvider;
import com.chengyinhub.business.domain.CmsSupportTicket;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;
import org.springframework.core.io.ClassPathResource;

import java.io.InputStream;
import java.util.Arrays;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.assertTrue;

/** r17-L16：新增 SQL 在生产 Druid WallFilter 配置下不被拦截（json 函数、多列 count distinct 等）。 */
class L16MapperDruidWallContractTest {

    private static MySqlWallProvider provider() {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application-druid.yml"));
        Properties properties = yaml.getObject();
        Map<String, Object> values = new LinkedHashMap<>();
        properties.forEach((key, value) -> values.put(String.valueOf(key), value));
        WallConfig config = new Binder(new MapConfigurationPropertySource(values))
                .bind("spring.datasource.druid.filter.wall.config", Bindable.of(WallConfig.class)).get();
        return new MySqlWallProvider(config);
    }

    @Test
    void newStatementsPassWall() throws Exception {
        Configuration configuration = new Configuration();
        for (String resource : List.of("mapper/business/RetentionActivityMapper.xml",
                "mapper/business/AuthorTopicInsightMapper.xml", "mapper/business/CmsSupportTicketMapper.xml",
                "mapper/business/PlayRunFeedbackMapper.xml")) {
            try (InputStream input = Resources.getResourceAsStream(resource)) {
                new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
            }
        }
        Map<String, Object> p = new HashMap<>();
        p.put("memberId", 1L); p.put("actorScope", "MEMBER:1"); p.put("fromKey", "dq:2026-12-21");
        p.put("toKey", "dq:2026-12-27"); p.put("since", new Date()); p.put("topicId", 7L);
        p.put("memberIds", Arrays.asList(1L, 2L)); p.put("contentRevisionId", 3L); p.put("category", "PLACE");
        p.put("id", 5L); p.put("status", 1);
        MySqlWallProvider wall = provider();
        String[] ids = {
                "com.chengyinhub.business.mapper.RetentionActivityMapper.selectDailyQuestionAnswers",
                "com.chengyinhub.business.mapper.RetentionActivityMapper.selectNodeCompletionDates",
                "com.chengyinhub.business.mapper.RetentionActivityMapper.selectDailySignDates",
                "com.chengyinhub.business.mapper.AuthorTopicInsightMapper.selectRunTotals",
                "com.chengyinhub.business.mapper.AuthorTopicInsightMapper.selectTopicNodes",
                "com.chengyinhub.business.mapper.AuthorTopicInsightMapper.selectNodeProgressCounts",
                "com.chengyinhub.business.mapper.AuthorTopicInsightMapper.selectNodeHintCounts",
                "com.chengyinhub.business.mapper.AuthorTopicInsightMapper.countCompletedRunsByMembers",
                "com.chengyinhub.business.mapper.CmsSupportTicketMapper.updateCmsSupportTicketStatus",
                "com.chengyinhub.business.mapper.PlayRunFeedbackMapper.selectFeedbackList",
        };
        for (String id : ids) {
            String sql = configuration.getMappedStatement(id).getBoundSql(p).getSql().replace("?", "1");
            assertTrue(wall.check(sql).getViolations().isEmpty(), id + " -> " + wall.check(sql).getViolations());
        }
        CmsSupportTicket q = new CmsSupportTicket();
        q.setStatus(0); q.setTicketType("consult");
        String list = configuration.getMappedStatement(
                "com.chengyinhub.business.mapper.CmsSupportTicketMapper.selectCmsSupportTicketList").getBoundSql(q).getSql()
                .replace("?", "1");
        assertTrue(wall.check(list).getViolations().isEmpty(), list);
    }
}
