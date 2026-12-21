package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.AiGenerationLog;
import com.chengyinhub.business.domain.AiGenerationUsage;
import java.time.LocalDate;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;

/** Real mapper SQL against isolated H2 fixtures, no provider or production data. */
class AiGenerationUsageMapperTest {
    private static final LocalDate DAY = LocalDate.of(2026, 4, 10);

    private SqlSession open() throws Exception {
        var config = new Configuration();
        config.getTypeAliasRegistry().registerAlias("AiGenerationLog", AiGenerationLog.class);
        config.setEnvironment(new Environment("test", new JdbcTransactionFactory(), new UnpooledDataSource(
                "org.h2.Driver", "jdbc:h2:mem:;MODE=MySQL", "sa", "")));
        String xml = "mapper/business/AiGenerationLogMapper.xml";
        try (var stream = Resources.getResourceAsStream(xml)) {
            new XMLMapperBuilder(stream, config, xml, config.getSqlFragments()).parse();
        }
        var session = new SqlSessionFactoryBuilder().build(config).openSession();
        try (var sql = session.getConnection().createStatement()) {
            sql.execute("""
                    create table ai_generation_log(member_id bigint, biz_type varchar(32), provider varchar(32),
                        safety_flag int, token_in int, token_out int, trace_id varchar(40), del_flag int, create_time timestamp)
                    """);
        }
        return session;
    }

    @Test void legacySchemaNeverReferencesMissingColumnOrCombinesUnscopedRows() throws Exception {
        try (var session = open(); var sql = session.getConnection().createStatement()) {
            sql.execute("insert into ai_generation_log values (1,'npc_shop_chat','demo',0,5,null,'a',0,'2026-04-10')");
            var mapper = session.getMapper(AiGenerationLogMapper.class);
            assertEquals(new AiGenerationUsage.Logs(1,0,0,0,0,1,5,0,0,1),
                    mapper.usageLogs(1L,null,false,DAY,DAY.plusDays(1)));
            assertEquals(0,mapper.usageLogs(null,1L,false,DAY,DAY.plusDays(1)).total());
            assertEquals(0,mapper.usageLogs(null,null,false,DAY,DAY.plusDays(1)).total());
        }
    }

    @Test void memberAndTopicUseSeparateScopesAndExcludeCacheAndPreflightFromTokens() throws Exception {
        try (var session = open(); var sql = session.getConnection().createStatement()) {
            sql.execute("alter table ai_generation_log add topic_id bigint");
            sql.execute("""
                insert into ai_generation_log values
                  (1,'npc_shop_chat','demo',0,10,3,'a',0,'2026-04-10',10),
                  (1,'npc_shop_chat','demo',0,4,null,'b',0,'2026-04-10',10),
                  (1,'npc_event','cache',0,99,99,'c',0,'2026-04-10',null),
                  (1,'npc_shop_chat',null,1,8,9,'d',0,'2026-04-10',10),
                  (1,'npc_chat',null,0,70,12,'e',0,'2026-04-10',null),
                  (1,'npc_shop_chat','legacy',0,0,0,'f',0,'2026-04-10',null),
                  (1,'npc_chat','demo',0,2,0,'g',0,'2026-04-10',null),
                  (1,'npc_shop_chat','demo',2,2,5,'h',0,'2026-04-10',11),
                  (2,'npc_shop_chat','private-source',0,7,4,'i',0,'2026-04-10 23:59:59',10),
                  (1,'npc_shop_chat','demo',0,90,91,'j',2,'2026-04-10',10),
                  (1,'npc_shop_chat','demo',0,92,93,'k',0,'2026-04-11',10)
                """);
            var mapper = session.getMapper(AiGenerationLogMapper.class);
            assertEquals(new AiGenerationUsage.Logs(8,1,1,1,3,2,18,8,1,1),
                    mapper.usageLogs(1L,null,true,DAY,DAY.plusDays(1)));
            assertEquals(new AiGenerationUsage.Logs(4,1,0,0,2,1,21,7,0,0),
                    mapper.usageLogs(null,10L,true,DAY,DAY.plusDays(1)));
            assertEquals(0,mapper.usageLogs(1L,10L,true,DAY,DAY.plusDays(1)).total());
        }
    }

    @Test void originalDayMatchesAcrossMidnightAndRequiresMemberBizAndLiveTrace() throws Exception {
        try (var session = open(); var sql = session.getConnection().createStatement()) {
            sql.execute("""
                create table ai_quota_reservation(member_id bigint, original_day char(8), biz_type varchar(32),
                    nonce varchar(40), state varchar(40), decision_reason varchar(64))
                """);
            sql.execute("""
                insert into ai_quota_reservation values
                  (1,'20260410','npc_chat','a','RETAINED','SUCCESS'),
                  (1,'20260410','npc_chat','b','RETAINED','OUTPUT_REJECTED'),
                  (1,'20260410','theme_draft','c','RETAINED','VALID_PLAYER_DRAFT'),
                  (1,'20260410','npc_chat','d','UNCERTAIN','PROVIDER_OUTCOME_UNKNOWN'),
                  (1,'20260410','npc_chat','e','RETAINED','INPUT_REJECTED'),
                  (1,'20260410','npc_chat','f','REFUNDED','DIALOGUE_FAILURE'),
                  (1,'20260410','photo_check','g','RETAINED','SUCCESS'),
                  (2,'20260410','npc_chat','h','RETAINED','SUCCESS'),
                  (1,'20260411','npc_chat','i','RETAINED','SUCCESS')
                """);
            sql.execute("""
                insert into ai_generation_log values
                  (1,'npc_chat','demo',0,3,1,'a',0,'2026-04-11'),
                  (2,'npc_chat','demo',0,3,1,'b',0,'2026-04-10'),
                  (1,'npc_shop_chat','demo',0,3,1,'b',0,'2026-04-10'),
                  (1,'npc_chat','demo',2,3,1,'b',2,'2026-04-10'),
                  (1,'npc_chat','cache',0,0,0,'b',0,'2026-04-10'),
                  (1,'theme_draft','demo',0,3,1,'c',0,'2026-04-10'),
                  (1,'theme_draft','demo',0,3,1,'c',0,'2026-04-10')
                """);
            assertEquals(new AiGenerationUsage.Receipts(3,1,1,1),
                    session.getMapper(AiGenerationLogMapper.class).usageReceipts(1L,"20260410"));
        }
    }
}
