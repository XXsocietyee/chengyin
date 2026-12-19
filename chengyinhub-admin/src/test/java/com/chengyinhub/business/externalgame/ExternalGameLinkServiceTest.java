package com.chengyinhub.business.externalgame;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.chengyinhub.business.mapper.AuthorWriteReceiptMapper;
import com.chengyinhub.business.mapper.ExternalGameSubmissionMapper;
import com.chengyinhub.business.service.support.AuthorWriteReceiptService;
import com.chengyinhub.business.service.support.armodel.ArModelImportService;
import com.chengyinhub.business.service.support.externalgame.ExternalGameLinkMetadata;
import com.chengyinhub.business.service.support.externalgame.ExternalGameLinkPolicy;
import com.chengyinhub.business.service.support.externalgame.ExternalGameService;
import com.chengyinhub.business.service.support.externalgame.ExternalGameSigner;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;

/** 业主 12-19 #50 / #51:链接外部游戏 + AR 模型场景 + 多种游戏种类，走真 MyBatis XML + H2。 */
class ExternalGameLinkServiceTest {
    private static final long AUTHOR = 9L, OTHER = 10L;
    private JdbcTemplate jdbc;
    private ExternalGameService service;
    private ArModelImportService arModels;
    private final List<String> fetched = new ArrayList<>();

    @BeforeEach void database() throws Exception {
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:extlink_" + java.util.UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        jdbc = new JdbcTemplate(source);
        jdbc.execute("CREATE TABLE app_author_write_receipt (actor_member_id BIGINT, operation VARCHAR(32), request_id VARCHAR(64), request_hash VARCHAR(64), result_json LONGTEXT, PRIMARY KEY(actor_member_id,operation,request_id))");
        jdbc.execute("CREATE TABLE app_external_game_submission (id BIGINT AUTO_INCREMENT PRIMARY KEY, author_member_id BIGINT NOT NULL, game_id VARCHAR(64) NOT NULL, version VARCHAR(32) NOT NULL, name VARCHAR(160) NOT NULL, author_name VARCHAR(255), summary VARCHAR(2000), content_rating VARCHAR(8) NOT NULL, entry VARCHAR(255) NOT NULL, permissions_json VARCHAR(512) NOT NULL, allowed_domains_json VARCHAR(4096) NOT NULL, package_sha256 CHAR(64) NOT NULL, archive_sha256 CHAR(64) NOT NULL, package_bytes INT NOT NULL, file_count INT NOT NULL, status VARCHAR(16) NOT NULL, reject_reason VARCHAR(1000), reviewer VARCHAR(64), reviewed_at TIMESTAMP, published TINYINT NOT NULL DEFAULT 0, published_at TIMESTAMP, template_id BIGINT, review_due_at TIMESTAMP NOT NULL, create_time TIMESTAMP, update_time TIMESTAMP, "
                + "source_kind VARCHAR(16) NOT NULL DEFAULT 'PACKAGE', game_kind VARCHAR(24) NOT NULL DEFAULT 'HTML_PACKAGE', link_url VARCHAR(2048), link_host VARCHAR(255), sandbox_json VARCHAR(1024), link_metadata_json VARCHAR(4096), ar_model_id BIGINT)");
        jdbc.execute("CREATE TABLE app_external_game_package (submission_id BIGINT PRIMARY KEY, archive CLOB NOT NULL)");
        jdbc.execute("CREATE TABLE app_external_game_report (id BIGINT AUTO_INCREMENT PRIMARY KEY, reporter_member_id BIGINT NOT NULL, request_id VARCHAR(64) NOT NULL, game_id VARCHAR(64) NOT NULL, version VARCHAR(32), sha256 CHAR(64), reason_code VARCHAR(32) NOT NULL, detail VARCHAR(2000), blocked TINYINT NOT NULL, status VARCHAR(16) NOT NULL, create_time TIMESTAMP, UNIQUE(reporter_member_id, request_id))");
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new Resource[] {
                new ClassPathResource("mapper/business/AuthorWriteReceiptMapper.xml"),
                new ClassPathResource("mapper/business/ExternalGameSubmissionMapper.xml") });
        SqlSessionTemplate session = new SqlSessionTemplate(factory.getObject());
        DataSourceTransactionManager manager = new DataSourceTransactionManager(source);
        arModels = mock(ArModelImportService.class);
        when(arModels.ownerOf(501L)).thenReturn(AUTHOR);
        when(arModels.ownerOf(502L)).thenReturn(OTHER);
        when(arModels.variantFacts(501L)).thenReturn(List.of(Map.of("target", "IOS", "status", "READY")));
        when(arModels.publishedVariantUrl(501L, "IOS")).thenReturn(Map.of("url", "https://oss.example/ar_model/x.usdz"));
        service = new ExternalGameService(session.getMapper(ExternalGameSubmissionMapper.class),
                new AuthorWriteReceiptService(session.getMapper(AuthorWriteReceiptMapper.class), manager),
                new ExternalGameSigner("", "", ""), id -> null, ExternalGameLinkPolicy.defaults(),
                link -> {
                    fetched.add(link.url());
                    return new ExternalGameLinkMetadata("OK", 200, link.url(), "text/html", "Moon Runner",
                            "A tiny runner", "https://img.itch.zone/cover.png", false, null);
                }, arModels);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(AjaxResult result) {
        assertEquals(200, result.get("code"), String.valueOf(result.get("msg")));
        return (Map<String, Object>) result.get("data");
    }

    private static ExternalGameService.LinkSubmission link(String url, String kind) {
        return new ExternalGameService.LinkSubmission(url, kind, null, null, null, null, null);
    }

    @Test void linkSubmissionRecordsMetadataSandboxAndLaunchesByUrlAfterPublish() {
        Map<String, Object> fact = data(service.submitLink(AUTHOR, "extlink-aaaa-0001",
                link("https://someone.itch.io/moon-runner", "WEBGL_LINK")));
        assertEquals("PENDING", fact.get("status"));
        assertEquals("LINK", fact.get("sourceKind"));
        assertEquals("WEBGL_LINK", fact.get("gameKind"));
        assertEquals("WEBVIEW", fact.get("runtime"));
        assertEquals("Moon Runner", fact.get("name"), "名称缺省取抓到的标题");
        assertEquals("someone.itch.io", fact.get("linkHost"));
        Map<?, ?> sandbox = (Map<?, ?>) fact.get("sandbox");
        assertTrue(((List<?>) sandbox.get("iframe")).contains("allow-scripts"));
        assertTrue(((List<?>) sandbox.get("forbidden")).contains("allow-top-navigation"));
        assertTrue(((List<?>) sandbox.get("forbidden")).contains("payment"));
        assertEquals(1, fetched.size());

        // 幂等重放:同号同内容不新增
        data(service.submitLink(AUTHOR, "extlink-aaaa-0001", link("https://someone.itch.io/moon-runner", "WEBGL_LINK")));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM app_external_game_submission", Integer.class));

        long sid = Long.parseLong(String.valueOf(fact.get("submissionId")));
        service.approve(sid, "reviewer");
        service.publish(AUTHOR, sid);
        Map<String, Object> catalog = service.catalogDetail(String.valueOf(fact.get("gameId")));
        Map<?, ?> launch = (Map<?, ?>) catalog.get("launch");
        assertEquals("LINK", launch.get("type"));
        assertEquals("https://someone.itch.io/moon-runner", launch.get("url"));
        assertEquals(false, launch.get("embeddable"));
        assertNull(catalog.get("downloadPath"), "链接游戏没有包");
        assertEquals(409, assertThrows(ServiceException.class,
                () -> service.packageBytes(String.valueOf(fact.get("gameId")), null)).getCode());
    }

    @Test void unsafeOrNonAllowListedLinksAreRejectedBeforeAnyFetch() {
        for (String bad : new String[]{"http://someone.itch.io/x", "javascript:alert(1)", "https://127.0.0.1/x",
                "https://localhost/x", "https://user:pw@someone.itch.io/x", "https://someone.itch.io:8443/x",
                "https://evil.example.com/game", "file:///etc/passwd", "https://itch.io.evil.com/x", ""}) {
            ServiceException e = assertThrows(ServiceException.class,
                    () -> service.submitLink(AUTHOR, "extlink-bbbb-0001", link(bad, "HTML5_LINK")), bad);
            assertEquals(400, e.getCode(), bad);
        }
        assertTrue(fetched.isEmpty(), "白名单外的链接一次都不能抓");
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM app_external_game_submission", Integer.class));
    }

    @Test void kindMustMatchItsSource() {
        assertEquals(400, assertThrows(ServiceException.class, () -> service.submitLink(AUTHOR, "extlink-cccc-0001",
                link("https://someone.itch.io/x", "HTML_PACKAGE"))).getCode());
        assertEquals(400, assertThrows(ServiceException.class, () -> service.submitLink(AUTHOR, "extlink-cccc-0002",
                link("https://someone.itch.io/x", "NOT_A_KIND"))).getCode());
        assertEquals(400, assertThrows(ServiceException.class, () -> service.submit(AUTHOR, "extlink-cccc-0003", "NONE",
                ExternalGameFixtures.archive("story.game", "1.0.0"), "HTML5_LINK")).getCode());
        Map<String, Object> story = data(service.submit(AUTHOR, "extlink-cccc-0004", "NONE",
                ExternalGameFixtures.archive("story.game", "1.0.0"), "STORY_GAME"));
        assertEquals("STORY_GAME", story.get("gameKind"));
        assertEquals("PACKAGE", story.get("sourceKind"));
        assertEquals("WEBVIEW_OFFLINE", story.get("runtime"));
        Map<String, Object> storyLink = data(service.submitLink(AUTHOR, "extlink-cccc-0005",
                link("https://someone.itch.io/twine-tale", "STORY_GAME")));
        assertEquals("STORY_GAME", storyLink.get("gameKind"));
    }

    @Test void arSceneFromOwnImportedModelOnly() {
        ExternalGameService.LinkSubmission own = new ExternalGameService.LinkSubmission(null, "AR_SCENE", "ar.lion",
                "石狮 AR", null, null, 501L);
        Map<String, Object> fact = data(service.submitLink(AUTHOR, "extlink-dddd-0001", own));
        assertEquals("AR_MODEL", fact.get("sourceKind"));
        assertEquals("AR", fact.get("runtime"));
        assertEquals("501", fact.get("arModelId"));
        assertTrue(fetched.isEmpty());

        ExternalGameService.LinkSubmission foreign = new ExternalGameService.LinkSubmission(null, "AR_SCENE", "ar.other",
                "别人的", null, null, 502L);
        assertEquals(403, assertThrows(ServiceException.class,
                () -> service.submitLink(AUTHOR, "extlink-dddd-0002", foreign)).getCode());
        ExternalGameService.LinkSubmission both = new ExternalGameService.LinkSubmission("https://x.itch.io/a", "AR_SCENE",
                "ar.both", "两个都给", null, null, 501L);
        assertEquals(400, assertThrows(ServiceException.class,
                () -> service.submitLink(AUTHOR, "extlink-dddd-0003", both)).getCode());

        long sid = Long.parseLong(String.valueOf(fact.get("submissionId")));
        service.approve(sid, "reviewer");
        service.publish(AUTHOR, sid);
        Map<?, ?> launch = (Map<?, ?>) service.catalogDetail("ar.lion").get("launch");
        assertEquals("AR_MODEL", launch.get("type"));
        assertEquals(1, ((List<?>) launch.get("variants")).size());
        assertEquals("https://oss.example/ar_model/x.usdz", service.catalogArModel("ar.lion", "IOS").get("url"));

        // WebXR 链接形态的 AR 场景
        Map<String, Object> webxr = data(service.submitLink(AUTHOR, "extlink-dddd-0004",
                link("https://someone.github.io/webxr-lion/", "AR_SCENE")));
        assertTrue(((List<?>) ((Map<?, ?>) webxr.get("sandbox")).get("permissionsPolicy")).contains("xr-spatial-tracking"));
    }

    @Test void rejectedLinkCanBeResubmittedButNotAsAPackage() {
        Map<String, Object> fact = data(service.submitLink(AUTHOR, "extlink-eeee-0001",
                new ExternalGameService.LinkSubmission("https://someone.itch.io/v1", "HTML5_LINK", "my.link", "My", null, null, null)));
        long sid = Long.parseLong(String.valueOf(fact.get("submissionId")));
        service.reject(sid, "坏链接", "reviewer");
        Map<String, Object> again = data(service.resubmitLink(AUTHOR, sid, "extlink-eeee-0002",
                new ExternalGameService.LinkSubmission("https://someone.itch.io/v2", "HTML5_LINK", "my.link", "My", null, null, null)));
        assertEquals("PENDING", again.get("status"));
        assertEquals("https://someone.itch.io/v2", again.get("linkUrl"));
        service.reject(sid, "还是不行", "reviewer");
        assertEquals(409, service.resubmit(AUTHOR, sid, "extlink-eeee-0003", "NONE",
                ExternalGameFixtures.archive("my.link", "1.0.0")).get("code"));
        assertEquals(403, assertThrows(ServiceException.class, () -> {
            AjaxResult r = service.resubmitLink(OTHER, sid, "extlink-eeee-0004",
                    new ExternalGameService.LinkSubmission("https://someone.itch.io/v3", "HTML5_LINK", "my.link", "My", null, null, null));
            if (Integer.valueOf(404).equals(r.get("code"))) throw new ServiceException("not found", 403);
        }).getCode());
    }

    @Test void kindsCatalogDescribesEveryKindAndTheAllowList() {
        Map<String, Object> kinds = service.kinds();
        assertEquals(5, ((List<?>) kinds.get("kinds")).size());
        assertEquals(List.of("https"), kinds.get("linkSchemes"));
        assertTrue(((List<?>) kinds.get("linkAllowedHosts")).contains("*.itch.io"));
    }
}
