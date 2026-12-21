package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.domain.vo.CatalogPlaceVO;
import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.RoamMapper;
import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioSiteBindingMapper;
import com.chengyinhub.business.service.support.StudioSiteBindingService.Bind;
import com.chengyinhub.business.service.support.StudioSiteBindingService.Review;
import com.chengyinhub.business.service.support.StudioSiteSurvey.Open;
import com.chengyinhub.business.service.support.StudioSiteSurvey.Survey;
import com.chengyinhub.common.exception.ServiceException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.function.Executable;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;

/** Isolated MySQL. Synthetic catalog, declarations and a tiny image stand in for external evidence.
 * No physical survey, account login, OSS signing, object retrieval or human approval is asserted here. */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_MYBATIS_IT_HOST", matches = "127[.]0[.]0[.]1|localhost")
class StudioSiteSurveyMySqlIT {
    private final UUID submission = UUID.randomUUID(), project = UUID.randomUUID(), scene = UUID.randomUUID();
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-20T03:00:00Z"), ZoneOffset.UTC);
    private final String key = "upload/" + "a".repeat(32) + ".jpg";
    private final RoamMapper catalog = mock(RoamMapper.class);
    private StudioSiteBindingMapper mapper;
    private StudioPublisherMapper reviewers;

    private StudioSiteBindingService service(long minutes) {
        return new StudioSiteBindingService(mapper, catalog, new StudioPreviewService(),
                Clock.offset(clock, Duration.ofMinutes(minutes)), reviewers, (id, objectKey) -> {
                    assertEquals(1L, id);
                    assertEquals(key, objectKey);
                    return Base64.getDecoder().decode("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA");
                });
    }

    private static void error(int expected, Executable action) {
        assertEquals(Integer.valueOf(expected), assertThrows(ServiceException.class, action).getCode());
    }

    private Bind candidate(Survey survey) {
        return new Bind(submission, project, 1, scene, UUID.randomUUID(), 0, "candidate", 16L,
                "公共广场停稳观察", "可在室内查档", "09:00", "12:00", null, survey);
    }

    @Test void exactImageIndependentPreviewAndRenewalAreRequiredAndRevocationStopsVisits() throws Exception {
        var source = new DriverManagerDataSource(MybatisItDatabase.url("studio_site_" + submission.toString().substring(0,8)),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        try (var connection = source.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_studio_submission.sql",
                    "sql/migration_studio_site_binding.sql", "sql/migration_studio_site_survey.sql",
                    "sql/migration_20261012_app_media_asset.sql", "sql/migration_20261012_app_media_asset_namespaces.sql",
                    "sql/migration_20261109_app_media_provenance.sql", "sql/migration_20261112_dec_c_safety.sql");
        }
        var db = new JdbcTemplate(source);
        var tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioPublisherMapper.xml"),
                new ClassPathResource("mapper/business/StudioSiteBindingMapper.xml"));
        var sql = new SqlSessionTemplate(factory.getObject());
        mapper = sql.getMapper(StudioSiteBindingMapper.class);
        reviewers = sql.getMapper(StudioPublisherMapper.class);
        db.execute("create table ums_member(id bigint primary key, phone varchar(20))");
        db.execute("create table sys_user(user_id bigint primary key, phonenumber varchar(20), status char(1), del_flag char(1))");
        db.execute("create table ums_member_identity(member_id bigint, id_card_hash char(64))");
        db.execute("create table official_event_operator_authorization(active_sys_user_id bigint, status varchar(16), member_id bigint)");
        db.update("insert into ums_member values(7,concat('13',lpad(7,9,'0')))");
        for (int admin : List.of(7,91,92))
            db.update("insert into sys_user values(?,concat('13',lpad(?,9,'0')),'0','0')",admin,admin);
        String doc = """
                {"format":"chein.studio/1","story":{"title":"城门","style":"paper","scenes":[
                {"id":"7dcfabe1-3d15-4023-92ea-667a5ce2d192","game":"field","items":"sound","prompt":"听",
                "route":"both","payoff":"响了","hint":"","clueA":"非站点的线索","clueB":""},
                {"id":"%s","game":"field","items":"site","prompt":"观察刻痕","route":"both",
                "payoff":"完成","hint":"可查档","clueA":"钟楼","clueB":"档案有两处刻痕。\\n答案：两处"}]}}
                """.formatted(scene);
        String digest = CanonicalDigest.sha256Hex(doc);
        db.update("""
                insert into studio_submission(submission_id,owner_id,vault_id,project_id,version,document,digest,
                    status,submit_request_id,submitted_at,updated_at)
                values(?,7,?,?,1,?,?,'APPROVED',?,now(),now())
                """, submission.toString(), UUID.randomUUID().toString(), project.toString(), doc, digest,
                UUID.randomUUID().toString());
        var place = new CatalogPlaceVO();
        place.setPoiId(16L);
        place.setName("钟楼");
        place.setAddress("广场");
        place.setLat(new BigDecimal("31.230400"));
        place.setLng(new BigDecimal("121.473700"));
        place.setCityCode("SH");
        place.setRadiusM(80);
        place.setTags("[\"roam:landmark\",\"roam:seed:v1:sh-test\"]");
        when(catalog.selectCatalogPlaceById(16L)).thenReturn(place);

        long observed = clock.millis() - Duration.ofDays(1).toMillis();
        db.update("""
                insert into app_media_asset(id,member_id,object_key,media_type,review_state,version,create_time,
                    update_time,source_type,license_note,source_created_at)
                values(1,7,?,'IMAGE','APPROVED',0,from_unixtime(?),from_unixtime(?),'original','隔离合成样本',from_unixtime(?))
                """, key, observed / 1000 + 60, observed / 1000 + 120, observed / 1000);
        var sites = service(0);
        assertTrue(sites.photos(8L,null).items().isEmpty());
        db.update("update app_media_asset set source_created_at=timestampadd(second,1, create_time)");
        assertTrue(sites.photos(7L,null).items().isEmpty());
        db.update("update app_media_asset set source_created_at=from_unixtime(?)", observed / 1000);
        var photo = sites.photos(7L,null).items().getFirst();
        assertEquals(observed, photo.observedAt());
        var survey = new Survey(photo,"GCJ-02","公共步道","改走室内档案","远离车道",120,"公开地图量距",true,true);
        var command = candidate(survey);
        error(400, () -> tx.execute(s -> sites.bind(7L,candidate(new Survey(photo,"WGS84","公共步道",
                "室内查档","停稳",120,"地图测距",true,true)))));
        error(400, () -> tx.execute(s -> sites.bind(7L,candidate(new Survey(photo,"GCJ-02","临时活动",
                "室内查档","停稳",120,"地图测距",true,false)))));
        db.update("update app_media_asset set license_note='不同声明'");
        error(409, () -> tx.execute(s -> sites.bind(7L, command)));
        assertEquals(0,db.queryForObject("select count(*) from studio_site_binding", Integer.class));
        db.update("update app_media_asset set license_note='隔离合成样本'");
        var pending = tx.execute(s -> sites.bind(7L,command));
        assertEquals("PENDING",pending.surveyState());
        assertEquals(pending,tx.execute(s -> sites.bind(7L,command)));
        UUID id = UUID.fromString(pending.bindingId());
        var open = new Open(id,1);
        error(403, () -> sites.photo(7L,open));
        error(409, () -> sites.photo(91L,new Open(id,2)));
        var first = sites.photo(91L,open);
        assertEquals(photo.receipt(),first.receipt());
        long until = clock.millis() + Duration.ofMinutes(10).toMillis();
        var decision = new Review(id,UUID.randomUUID(),1,"reviewed","隔离核对",until,null,first.previewId());
        error(409, () -> tx.execute(s -> sites.review(92L,decision)));
        error(409, () -> tx.execute(s -> service(5).review(91L,decision)));
        error(400, () -> tx.execute(s -> sites.review(91L,new Review(id,UUID.randomUUID(),1,"reviewed",
                "超过许可时间",observed + Duration.ofDays(30).toMillis()+1,null,first.previewId()))));
        var verified = tx.execute(s -> sites.review(91L,decision));
        assertEquals("VERIFIED",verified.surveyState());
        assertEquals(verified,tx.execute(s -> sites.review(91L,decision)));
        assertEquals(clock.millis(),verified.checkedAt());
        assertTrue(sites.queue(91L,null,true).items().isEmpty());
        var visit = sites.visitInstructions(submission.toString(),scene.toString(),digest);
        assertEquals(survey.safetyNotice(),visit.safetyNotice());
        assertEquals(survey.indoorAlternative(),visit.indoorAlternative());
        assertEquals(until,visit.verifiedUntil());
        assertNull(visit.openUntil());
        assertFalse(visit.toString().contains(photo.receipt()));
        assertFalse(visit.toString().contains(survey.residentialBasis()));
        var expired = service(10);
        assertNull(expired.visitInstructions(submission.toString(), scene.toString(),digest));
        assertEquals("archiveOnly",expired.queue(91L,null,true).items().getFirst().mode());
        assertTrue(expired.detail(91L,id).binding().photoAvailable());
        var second = expired.photo(91L,new Open(id,2));
        error(409, () -> tx.execute(s -> expired.review(91L,new Review(id,UUID.randomUUID(),2,"reviewed",
                "复核",until+600000,null,first.previewId()))));
        var renewed = tx.execute(s -> expired.review(91L,new Review(id,UUID.randomUUID(),2,"reviewed",
                "复核",until+600000,null,second.previewId())));
        assertEquals("VERIFIED",renewed.surveyState());
        var restricted = tx.execute(s -> expired.bind(7L,new Bind(submission,project,1,scene,UUID.randomUUID(),3,
                "closures",null,null,null,null,null,List.of("2026-12-21"))));
        assertEquals("VERIFIED",restricted.surveyState());
        db.update("update app_media_asset set safety_rejected=1");
        assertNull(expired.visitInstructions(submission.toString(),scene.toString(),digest));
        assertTrue(expired.photos(7L,null).items().isEmpty());
        var stale = expired.detail(91L,id).binding();
        assertEquals("archiveOnly",stale.mode());
        assertEquals("RECHECK",stale.surveyState());
        assertFalse(stale.photoAvailable());
        assertEquals(survey,stale.survey());
        error(409, () -> expired.photo(91L,new Open(id,4)));
        var stopped = tx.execute(s -> expired.review(91L,new Review(id,UUID.randomUUID(),4,"suspended",
                "撤回",null,"请补充证据")));
        assertEquals("suspended",stopped.mode());
        assertNull(stopped.checkedAt());
        assertEquals(5,db.queryForObject("select count(*) from studio_site_survey",Integer.class));
    }
}
