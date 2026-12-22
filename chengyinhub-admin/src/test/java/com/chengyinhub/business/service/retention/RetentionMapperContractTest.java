package com.chengyinhub.business.service.retention;

import com.chengyinhub.business.domain.BizEventLog;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertTrue;

/** r17-L16 §3/§4：连签来源 SQL 全部按会员本人作用域只读。 */
class RetentionMapperContractTest {
    private static String sql(Configuration c, String id, Map<String, Object> p) {
        return c.getMappedStatement("com.chengyinhub.business.mapper.RetentionActivityMapper." + id)
                .getBoundSql(p).getSql().replaceAll("\\s+", " ").toLowerCase();
    }

    @Test
    void everySourceIsMemberScoped() throws Exception {
        Configuration configuration = new Configuration();
        configuration.getTypeAliasRegistry().registerAlias("BizEventLog", BizEventLog.class);
        String resource = "mapper/business/RetentionActivityMapper.xml";
        try (InputStream input = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
        }
        Map<String, Object> p = new HashMap<>();
        p.put("memberId", 1L); p.put("actorScope", "MEMBER:1"); p.put("fromKey", "dq:2026-12-21");
        p.put("toKey", "dq:2026-12-27"); p.put("since", new Date());
        String answers = sql(configuration, "selectDailyQuestionAnswers", p);
        assertTrue(answers.contains("event_name = 'daily_question_answer'"), answers);
        assertTrue(answers.contains("actor_scope = ?") && answers.contains("member_id = ?"), answers);
        assertTrue(answers.contains("idempotency_key between ? and ?"), answers);
        String nodes = sql(configuration, "selectNodeCompletionDates", p);
        assertTrue(nodes.contains("from player_node_progress") && nodes.contains("member_id = ?")
                && nodes.contains("status = 1"), nodes);
        String sign = sql(configuration, "selectDailySignDates", p);
        assertTrue(sign.contains("owner_type = 1 and owner_id = ?") && sign.contains("$.dailysign.claimeddate"), sign);
    }
}
