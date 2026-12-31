package com.chengyinhub.business.dicerun.race;

import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayAttemptLog;
import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.GameRuntimeSessionMapper;
import com.chengyinhub.business.mapper.PlayAttemptLogMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.impl.AdvancedGameRuntimeServiceImpl;
import com.chengyinhub.business.service.support.CurrentPlayTestFixtures;
import com.chengyinhub.web.controller.api.ApiAdvancedPlayController;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 在 RaceWorld 的同一个库内接入 AdvancedGameRuntimeMySqlIT 所用的判题表和尝试日志。 */
final class AnswerNetworkFixture {
    private AnswerNetworkFixture() {}

    static void answerTwice(Phone phone) throws Exception {
        RaceWorld world = phone.world;
        var db = world.jdbc;
        var source = db.getDataSource();
        for (String name : new String[]{"cms_member_template", "cms_template_library"}) {
            db.execute("CREATE TABLE " + name + " (id BIGINT PRIMARY KEY, preference_json JSON NULL)");
        }
        try (var connection = source.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_20260822_advanced_game_runtime.sql",
                    "sql/migration_m9_play_attempt_log.sql", "sql/migration_20260820_new_city_preference_chain.sql",
                    "sql/migration_20261023_advanced_command_fingerprint.sql");
        }
        db.execute("ALTER TABLE game_runtime_session ADD play_instance_id VARCHAR(64) NOT NULL DEFAULT 'default'");
        db.execute("CREATE TABLE play_team_member (team_id BIGINT, member_id BIGINT, status INT)");
        long station = RaceTheme.node(1);
        ObjectNode config = (ObjectNode) RaceTheme.nodeConfigs().required(String.valueOf(station));
        config.put("schemaVersion", 1);
        db.update("INSERT INTO game_runtime_session(id,activity_id,topic_id,node_id,template_id,owner_type,owner_id,"
                + "config_snapshot_json,state_json,status,version,started_at,create_time,update_time) "
                + "VALUES (51,0,?,?,39,1,?,?,'{}',0,0,NOW(),NOW(),NOW())",
                phone.theme.id, station, phone.member, config.toString());

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliases(PlayAttemptLog.class);
        factory.setMapperLocations(new ClassPathResource("mapper/business/GameRuntimeSessionMapper.xml"),
                new ClassPathResource("mapper/business/PlayAttemptLogMapper.xml"));
        SqlSessionTemplate sql = new SqlSessionTemplate(factory.getObject());
        CmsTopicNode node = new CmsTopicNode();
        node.setId(station);
        node.setTopicId(phone.theme.id);
        node.setTemplateId(39L);
        CmsTopicNodeMapper nodes = mock(CmsTopicNodeMapper.class);
        when(nodes.selectCmsTopicNodeById(station)).thenReturn(node);
        AdvancedGameRuntimeServiceImpl game = new AdvancedGameRuntimeServiceImpl();
        CurrentPlayTestFixtures.installOn(game);
        ReflectionTestUtils.setField(game, "transactionManager", world.tx.getTransactionManager());
        ReflectionTestUtils.setField(game, "sessionMapper", sql.getMapper(GameRuntimeSessionMapper.class));
        ReflectionTestUtils.setField(game, "attemptMapper", sql.getMapper(PlayAttemptLogMapper.class));
        ReflectionTestUtils.setField(game, "topicRouteRuntimeService", world.runtime);
        ReflectionTestUtils.setField(game, "nodeMapper", nodes);
        ReflectionTestUtils.setField(game, "teamMapper", mock(PlayTeamMapper.class));
        ReflectionTestUtils.setField(game, "templateMapper", mock(CmsMemberTemplateMapper.class));
        ApiAdvancedPlayController controller = new ApiAdvancedPlayController() {
            @Override public Long getAppUserId() { return phone.member; }
        };
        ReflectionTestUtils.setField(controller, "runtimeService", game);
        MockMvc http = MockMvcBuilders.standaloneSetup(controller)
                .setMessageConverters(new MappingJackson2HttpMessageConverter()).build();

        Process client = new ProcessBuilder("node", "chengyinhub-xcx/tests/playrun/p2b-net/answer-client.js",
                String.valueOf(phone.member), String.valueOf(phone.theme.id), String.valueOf(station), "51")
                .directory(RaceWorld.repo().toFile()).redirectError(ProcessBuilder.Redirect.INHERIT).start();
        try {
            assertTrue(client.waitFor(10, TimeUnit.SECONDS));
            assertEquals(0, client.exitValue());
            byte[] body = client.getInputStream().readAllBytes();
            JsonNode first = submit(http, phone, body);
            int writes = phone.written();
            world.crash();
            assertEquals(first, submit(http, phone, body));
            assertEquals(writes, phone.written());
            assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM play_attempt_log", Integer.class));
            assertEquals(1, db.queryForObject("SELECT version FROM game_runtime_session WHERE id=51", Integer.class));
            String state = db.queryForObject("SELECT state_json FROM game_runtime_session WHERE id=51", String.class);
            assertTrue(RaceWorld.read(state).required("qa").required("lastCorrect").asBoolean());
        } finally {
            client.destroyForcibly();
        }
    }

    private static JsonNode submit(MockMvc http, Phone phone, byte[] body) {
        ObjectNode result = RaceWorld.JSON.createObjectNode();
        phone.world.on(phone, () -> {
            try {
                String response = http.perform(post("/api/play/advanced/action").contentType(MediaType.APPLICATION_JSON)
                        .content(body)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
                result.setAll((ObjectNode) RaceWorld.read(response));
            } catch (Exception e) {
                throw new AssertionError(e);
            }
        });
        assertEquals(200, result.required("code").asInt(), result.path("msg").asText());
        return result.required("data");
    }
}
