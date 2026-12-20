package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.PublisherInsightsMapper;
import com.chengyinhub.business.mapper.StudioRetestMapper;
import com.chengyinhub.business.mapper.StudioRetestMapper.Plan;
import com.chengyinhub.business.mapper.StudioRetestMapper.ReleasePlan;
import com.chengyinhub.business.service.support.StudioRetestService.Save;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiStudioRetestController;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.*;

/** Exercise the actual owner SQL fragment and the retest mapper without a supplied player answer or private message. */
class StudioRetestServiceTest {
    private SqlSession session;
    private Statement db;
    private StudioRetestMapper mapper;
    private StudioRetestService service;

    @BeforeEach void setup() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:retest_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE", "sa", "");
        var config = new Configuration(new Environment("test", new JdbcTransactionFactory(), source));
        for (Class<?> type : new Class<?>[]{PublisherInsightsMapper.class, StudioRetestMapper.class}) {
            config.addMapper(type);
            String file = "mapper/business/" + type.getSimpleName() + ".xml";
            try (var stream = Resources.getResourceAsStream(file)) {
                new XMLMapperBuilder(stream, config, file, config.getSqlFragments()).parse();
            }
        }
        session = new SqlSessionFactoryBuilder().build(config).openSession(true);
        mapper = session.getMapper(StudioRetestMapper.class);
        service = new StudioRetestService(mapper);
        db = session.getConnection().createStatement();
        db.execute("create table cms_topic(id bigint primary key, member_id bigint, del_flag int default 0,"
                + "is_draft int default 0,is_template int default 0,status int default 1,user_status int default 1,"
                + "check_status int default 1,club_id bigint)");
        db.execute("create table club(id bigint, del_flag int)");
        db.execute("create table cms_topic_node(id bigint primary key,topic_id bigint,status int,"
                + "merchant_member_id bigint,node_audit_status int,chapter_id bigint)");
        db.execute("create table merchant_chapter_offer(chapter_id bigint,merchant_id bigint,status int,withdraw_reason varchar(128))");
        db.execute("""
                create table studio_retest_plan(
                    member_id bigint, topic_id bigint, node_id bigint, revision int, observation varchar(600),
                    planned_change varchar(600), target_version varchar(128), criterion varchar(600),
                    resolved tinyint, updated_at timestamp, primary key(member_id,topic_id,node_id))
                """);
        db.execute("""
                create table studio_submission(
                    owner_id bigint, submission_id char(36) primary key, digest char(64), document varchar(2048),
                    status varchar(16), reviewer_id bigint, reviewed_at timestamp)
                """);
        db.execute("""
                create table studio_release_retest(
                    owner_id bigint, submission_id char(36), digest char(64), scene int, revision int,
                    observation varchar(300), planned_change varchar(300), target_version varchar(64),
                    criterion varchar(300), resolved tinyint, updated_at timestamp,
                    primary key(owner_id,submission_id,digest,scene))
                """);
        db.execute("create table studio_retest_receipt(member_id bigint, request_id char(36), request_hash char(64),"
                + "primary key(member_id, request_id))");
        db.execute("insert into cms_topic(id,member_id) values(1,7),(2,8)");
        db.execute("insert into cms_topic_node values(10,1,1,null,null,31),(11,1,1,30,1,31),"
                + "(12,1,1,30,0,31),(13,1,0,null,null,31),(20,2,1,null,null,32)");
    }

    @AfterEach void close() throws Exception {
        if (db != null) db.close();
        if (session != null) session.close();
    }

    private Save save(long node, int revision, UUID request, boolean done) {
        return new Save(1L, node, revision, request, "提示使用频繁", "提前展示地图图例", "p2",
                "新人能在首次尝试时看懂", done);
    }

    @Test void emptyReadHasNoSideEffectsAndWireContainsOnlyThePlan() throws Exception {
        var response = new MockHttpServletResponse();
        var empty = api(7L).plan(1L, 10L, null, null, null, response);
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        assertEquals(new Plan(1, 10, 0, "", "", "", "", false), empty.get("data"));
        try (var result = db.executeQuery("select count(*) from studio_retest_plan")) {
            assertTrue(result.next());
            assertEquals(0, result.getInt(1));
        }
        var input = save(10, 0, UUID.randomUUID(), false);
        var wire = new ObjectMapper().valueToTree(api(7L).save(input, response).get("data"));
        assertEquals(8, wire.size());
        assertEquals(1, wire.path("revision").asInt());
        assertEquals(input.change(), wire.path("change").textValue());
        assertFalse(wire.has("requestId") || wire.has("memberId") || wire.has("requestHash"));
    }

    private final String document = "{\"story\":{\"scenes\":[{\"answer\":\"PRIVATE\"},{}]}}";
    private final String digest = CanonicalDigest.sha256Hex(document);

    private UUID approved() throws Exception {
        UUID id = UUID.randomUUID();
        db.execute("insert into studio_submission values(7,'" + id + "','" + digest + "','" + document
                + "','APPROVED',9,current_timestamp)");
        return id;
    }

    private Save release(UUID id, int scene, int revision, UUID request) {
        return new Save(null, null, revision, request, "提示使用频繁", "提前展示地图图例", "p2",
                "新人能在首次尝试时看懂", revision > 0, id, digest, scene);
    }

    @Test void approvedSceneWritesRoundTripIndependentlyFromCmsAndOtherEditions() throws Exception {
        UUID id = approved(), other = approved(), request = UUID.randomUUID();
        var response = new MockHttpServletResponse();
        var empty = api(7L).plan(null, null, id, digest, 2, response);
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        assertEquals(new ReleasePlan(id.toString(), digest, 2, 0, "", "", "", "", false), empty.get("data"));
        Save input = release(id, 2, 0, request);
        var json = new ObjectMapper();
        var wire = json.valueToTree(api(7L).save(json.readValue(json.writeValueAsBytes(input), Save.class), response).get("data"));
        assertEquals(9, wire.size());
        assertFalse(wire.toString().contains("PRIVATE") || wire.has("ownerId") || wire.has("topicId"));
        ReleasePlan first = service.releasePlan(7L, id, digest, 2);
        assertEquals(1, first.revision());
        assertEquals(json.valueToTree(first), wire);
        assertEquals(first, service.saveRelease(7L, input));
        assertEquals(0, service.releasePlan(7L, id, digest, 1).revision());
        assertEquals(0, service.releasePlan(7L, other, digest, 2).revision());
        assertEquals(0, service.plan(7L, 1L, 10L).revision());
        denied(409, () -> service.saveRelease(7L, release(id, 1, 0, request)));
        denied(409, () -> service.saveRelease(7L, release(other, 2, 0, request)));
        denied(409, () -> service.save(7L, save(10, 0, request, false)));
        denied(409, () -> service.saveRelease(7L, release(id, 2, 0, UUID.randomUUID())));
        ReleasePlan next = service.saveRelease(7L, release(id, 2, 1, UUID.randomUUID()));
        assertEquals(2, next.revision());
        assertTrue(next.resolved());
        assertEquals(next, service.saveRelease(7L, input));
        assertEquals(next, service.releasePlan(7L, id, digest, 2));
        assertEquals(0, mapper.updateRelease(8, next));
    }

    @Test void releaseCannotMixScopesReplayAfterRevocationOrReadNonexistentScenes() throws Exception {
        UUID id = approved();
        Save input = release(id, 1, 0, UUID.randomUUID());
        var response = new MockHttpServletResponse();
        assertEquals(400, api(7L).plan(1L, 10L, id, digest, 1, response).get("code"));
        var mixed = new Save(1L, 10L, 0, UUID.randomUUID(), "观察", "修改", "v2", "验证", false, id, digest, 1);
        assertEquals(400, api(7L).save(mixed, response).get("code"));
        denied(400, () -> service.save(7L, mixed));
        denied(400, () -> service.saveRelease(7L, new Save(null, null, 0, UUID.randomUUID(),
                "私信原文", "改进", "p2", "完成", false, id, digest, 1)));
        denied(401, () -> service.saveRelease(null, input));
        denied(404, () -> service.saveRelease(8L, input));
        denied(404, () -> service.releasePlan(8L, id, digest, 1));
        denied(404, () -> service.releasePlan(7L, id, "b".repeat(64), 1));
        denied(404, () -> service.releasePlan(7L, id, digest, 3));
        denied(400, () -> service.releasePlan(7L, id, digest, 129));
        denied(400, () -> service.releasePlan(7L, id, digest, 0));
        service.saveRelease(7L, input);
        db.execute("update studio_submission set status='REJECTED'");
        denied(404, () -> service.saveRelease(7L, input));
        denied(404, () -> service.releasePlan(7L, id, digest, 1));
        db.execute("update studio_submission set status='APPROVED', document='{}'");
        denied(404, () -> service.saveRelease(7L, input));
        denied(404, () -> service.releasePlan(7L, id, digest, 1));
    }

    @Test void revisionsAndBoundRequestIdsPreventStaleOverwrites() {
        UUID firstId = UUID.randomUUID();
        var original = save(10, 0, firstId, false);
        var first = service.save(7L, original);
        assertEquals(first, service.save(7L, original));
        assertEquals(first, service.plan(7L, 1L, 10L));
        denied(409, () -> service.save(7L, save(10, 0, firstId, true)));
        denied(409, () -> service.save(7L, save(11, 0, firstId, false)));
        denied(409, () -> service.save(7L, save(10, 0, UUID.randomUUID(), false)));
        var newer = service.save(7L, save(10, 1, UUID.randomUUID(), true));
        assertEquals(2, newer.revision());
        assertTrue(newer.resolved());
        assertEquals(newer, service.save(7L, original));
        assertEquals(0, mapper.update(7, newer));
        assertEquals(newer, service.plan(7L, 1L, 10L));
    }

    @Test void otherAccountWrongTopicInactiveMerchantAndRevocationCannotReadOrReplay() throws Exception {
        assertEquals(401, api(null).plan(1L, 10L, null, null, null, new MockHttpServletResponse()).get("code"));
        assertEquals(401, api(0L).save(save(10, 0, UUID.randomUUID(), false),
                new MockHttpServletResponse()).get("code"));
        var input = save(11, 0, UUID.randomUUID(), false);
        service.save(7L, input);
        denied(404, () -> service.plan(8L, 1L, 11L));
        denied(404, () -> service.save(8L, input));
        denied(404, () -> service.plan(7L, 1L, 20L));
        denied(404, () -> service.plan(7L, 1L, 12L));
        denied(404, () -> service.plan(7L, 1L, 13L));
        db.execute("insert into merchant_chapter_offer values(31,30,0,'已撤回')");
        session.clearCache();
        denied(404, () -> service.plan(7L, 1L, 11L));
        denied(404, () -> service.save(7L, input));
        assertEquals(0, mapper.update(7, new Plan(1, 11, 2, "观察", "修改", "p3", "验证", true)));
        assertEquals(0, service.plan(7L, 1L, 10L).revision());
    }

    @Test void changingPublicationOrOwnershipImmediatelyRemovesOldPlanAccess() throws Exception {
        var input = save(10, 0, UUID.randomUUID(), false);
        service.save(7L, input);
        db.execute("update cms_topic set member_id=8 where id=1");
        session.clearCache();
        denied(404, () -> service.save(7L, input));
        assertEquals(0, service.plan(8L, 1L, 10L).revision());
        db.execute("insert into club values(92,1)");
        for (String flag : List.of("is_draft=1", "is_template=1", "del_flag=1", "check_status=2",
                "user_status=0", "status=0", "club_id=92")) {
            db.execute("update cms_topic set " + flag + " where id=1");
            session.clearCache();
            denied(404, () -> service.plan(8L, 1L, 10L));
            denied(404, () -> service.save(8L, input));
            db.execute("update cms_topic set is_draft=0,is_template=0,del_flag=0,check_status=1,"
                    + "user_status=1,status=1,club_id=null where id=1");
        }
    }

    @Test void rejectsContactDataScriptsAndOverlongFieldsWithoutEchoOrWrites() {
        UUID request = UUID.randomUUID();
        for (String raw : List.of("私 信原文", "１３８ ００００ ００００", "nobody@example.invalid",
                "玩家甲：示例", "https://example.invalid", "<script>", " ", "测".repeat(301))) {
            var input = new Save(1L, 10L, 0, request, raw, "修改", "p3", "验证", false);
            var result = api(7L).save(input, new MockHttpServletResponse());
            assertEquals(400, result.get("code"));
            if (!raw.isBlank()) assertFalse(result.toString().contains(raw));
        }
        for (var input : List.of(
                new Save(1L, 10L, 0, request, "观察", "改".repeat(301), "p3", "验证", false),
                new Save(1L, 10L, 0, request, "观察", "改", "v".repeat(65), "验证", false),
                new Save(1L, 10L, 0, request, "观察", "改", "p3", "验".repeat(301), false),
                new Save(1L, 10L, 0, request, "观察", "改", "p3", "私聊内容", false))) {
            denied(400, () -> service.save(7L, input));
        }
        assertNull(mapper.receipt(7, request.toString()));
        var maximum = new Save(1L, 10L, 0, request, "🌙".repeat(300), "改".repeat(300), "v".repeat(64),
                "验".repeat(300), false);
        assertEquals(1, service.save(7L, maximum).revision());
    }

    @Test void optInRequiredAndProductionCannotEnableRetest() {
        assertFalse(enabled(false, "studio-test"));
        assertFalse(enabled(true, "druid"));
        assertFalse(enabled(true, "studio-test", "production"));
        assertFalse(enabled(true, "studio-test", "prod"));
        assertTrue(enabled(true, "studio-test", "druid"));
    }

    private boolean enabled(boolean flag, String... profiles) {
        try (var context = new AnnotationConfigApplicationContext()) {
            context.getEnvironment().setActiveProfiles(profiles);
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("test",
                    Map.of("chengyin.studio.preview-enabled", Boolean.toString(flag))));
            context.registerBean(StudioRetestMapper.class, () -> mapper);
            context.register(StudioRetestService.class, ApiStudioRetestController.class);
            context.refresh();
            return !context.getBeansOfType(ApiStudioRetestController.class).isEmpty();
        }
    }

    private ApiStudioRetestController api(Long member) {
        return new ApiStudioRetestController(service) {
            @Override public Long getAppUserId() { return member; }
        };
    }

    private static void denied(int code, Executable operation) {
        assertEquals(code, assertThrows(ServiceException.class, operation).getCode());
    }
}
