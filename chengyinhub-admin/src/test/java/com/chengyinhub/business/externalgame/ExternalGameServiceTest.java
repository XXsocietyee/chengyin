package com.chengyinhub.business.externalgame;

import static org.junit.jupiter.api.Assertions.*;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.mapper.AuthorWriteReceiptMapper;
import com.chengyinhub.business.mapper.ExternalGameSubmissionMapper;
import com.chengyinhub.business.service.support.AuthorWriteReceiptService;
import com.chengyinhub.business.service.support.externalgame.ExternalGameService;
import com.chengyinhub.business.service.support.externalgame.ExternalGameSigner;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.util.Base64;
import java.util.HexFormat;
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

/** 真 MyBatis XML + H2(MySQL 模式):投稿 → 幂等重放 → 审核 → 发布 → 目录 → 签名下载 → 举报。 */
class ExternalGameServiceTest {
    private static final long AUTHOR = 9L, OTHER = 10L;
    private JdbcTemplate jdbc;
    private ExternalGameService service;
    private KeyPair keys;

    @BeforeEach void database() throws Exception {
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:extgame_" + java.util.UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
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
        KeyPairGenerator generator = KeyPairGenerator.getInstance("Ed25519");
        keys = generator.generateKeyPair();
        ExternalGameSigner signer = new ExternalGameSigner(
                Base64.getEncoder().encodeToString(keys.getPrivate().getEncoded()),
                Base64.getEncoder().encodeToString(keys.getPublic().getEncoded()), "test-key");
        Map<Long, Long> templates = Map.of(100L, AUTHOR, 200L, OTHER);
        service = new ExternalGameService(session.getMapper(ExternalGameSubmissionMapper.class),
                new AuthorWriteReceiptService(session.getMapper(AuthorWriteReceiptMapper.class), manager),
                signer, templates::get);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(AjaxResult result) {
        assertEquals(200, result.get("code"), String.valueOf(result.get("msg")));
        return (Map<String, Object>) result.get("data");
    }

    @Test void submitIsIdempotentPerRequestIdAndStartsPending() {
        byte[] archive = ExternalGameFixtures.archive("demo.game", "1.0.0");
        Map<String, Object> first = data(service.submit(AUTHOR, "extsub-aaaa-11111111", "NONE", archive));
        assertEquals("PENDING", first.get("status"));
        assertEquals(true, first.get("canCancel"));
        assertNotNull(first.get("reviewDueAt"));
        Map<String, Object> replay = data(service.submit(AUTHOR, "extsub-aaaa-11111111", "NONE", archive));
        assertEquals(String.valueOf(first.get("submissionId")), String.valueOf(replay.get("submissionId")));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM app_external_game_submission", Integer.class));
        // 同号不同包:拒,不写第二行
        assertThrows(ServiceException.class, () -> service.submit(AUTHOR, "extsub-aaaa-11111111", "NONE",
                ExternalGameFixtures.archive("demo.game", "1.0.1")));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM app_external_game_submission", Integer.class));
    }

    @Test void rejectsPaidGamesInvalidPackagesAndForeignGameIds() {
        assertEquals(400, assertThrows(ServiceException.class, () -> service.submit(AUTHOR, "extsub-bbbb-11111111", "PAID",
                ExternalGameFixtures.archive("demo.game", "1.0.0"))).getCode());
        assertEquals(400, assertThrows(ServiceException.class, () -> service.submit(AUTHOR, "extsub-bbbb-22222222", "NONE",
                "{}".getBytes(StandardCharsets.UTF_8))).getCode());
        data(service.submit(AUTHOR, "extsub-bbbb-33333333", "NONE", ExternalGameFixtures.archive("taken.game", "1.0.0")));
        AjaxResult foreign = service.submit(OTHER, "extsub-bbbb-44444444", "NONE", ExternalGameFixtures.archive("taken.game", "2.0.0"));
        assertEquals(409, foreign.get("code"));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM app_external_game_submission", Integer.class));
    }

    @Test void reviewPublishCatalogAndSignedDownload() throws Exception {
        String id = String.valueOf(data(service.submit(AUTHOR, "extsub-cccc-11111111", "NONE",
                ExternalGameFixtures.archive("demo.game", "1.0.0"))).get("submissionId"));
        long sid = Long.parseLong(id);
        assertEquals(0, ((List<?>) service.catalog(null, null).get("items")).size());
        assertThrows(ServiceException.class, () -> service.publish(AUTHOR, sid)); // 未审不能发
        assertEquals("APPROVED", service.approve(sid, "reviewer").get("status"));
        assertThrows(ServiceException.class, () -> service.publish(OTHER, sid)); // 别人不能发
        assertEquals(true, service.publish(AUTHOR, sid).get("published"));

        List<?> items = (List<?>) service.catalog(null, null).get("items");
        assertEquals(1, items.size());
        Map<?, ?> fact = (Map<?, ?>) items.get(0);
        assertEquals("NONE", fact.get("monetization"));
        assertEquals("/api/external-game/catalog/demo.game/package?v=" + id, fact.get("downloadPath"));

        JSONObject downloaded = JSON.parseObject(new String(service.packageBytes("demo.game", sid), StandardCharsets.UTF_8));
        JSONObject manifest = downloaded.getJSONObject("manifest");
        String canonical = ExternalGameSigner.canonical(manifest.getString("id"), manifest.getString("name"),
                manifest.getString("version"), manifest.getString("entry"), manifest.getList("permissions", String.class),
                manifest.getString("contentRating"), manifest.getList("allowedDomains", String.class), manifest.getString("sha256"));
        Signature verify = Signature.getInstance("Ed25519");
        verify.initVerify(keys.getPublic());
        verify.update(canonical.getBytes(StandardCharsets.UTF_8));
        assertTrue(verify.verify(HexFormat.of().parseHex(manifest.getString("signature"))));
        assertEquals(32, Base64.getDecoder().decode((String) service.signingKey().get("publicKeyRaw")).length);

        service.takedown(sid, "reviewer");
        assertEquals(0, ((List<?>) service.catalog(null, null).get("items")).size());
        assertEquals(404, assertThrows(ServiceException.class, () -> service.packageBytes("demo.game", null)).getCode());
    }

    @Test void rejectThenResubmitAndCancelFlow() {
        long sid = Long.parseLong(String.valueOf(data(service.submit(AUTHOR, "extsub-dddd-11111111", "NONE",
                ExternalGameFixtures.archive("demo.game", "1.0.0"))).get("submissionId")));
        assertEquals(400, assertThrows(ServiceException.class, () -> service.reject(sid, " ", "reviewer")).getCode());
        Map<String, Object> rejected = service.reject(sid, "画面含不当内容", "reviewer");
        assertEquals("REJECTED", rejected.get("status"));
        assertEquals("画面含不当内容", rejected.get("rejectReason"));
        assertEquals(true, rejected.get("canResubmit"));
        // 换 gameId 不行
        assertEquals(400, service.resubmit(AUTHOR, sid, "extsub-dddd-22222222", "NONE",
                ExternalGameFixtures.archive("other.game", "1.0.1")).get("code"));
        Map<String, Object> again = data(service.resubmit(AUTHOR, sid, "extsub-dddd-33333333", "NONE",
                ExternalGameFixtures.archive("demo.game", "1.0.1")));
        assertEquals("PENDING", again.get("status"));
        assertEquals("1.0.1", again.get("version"));
        assertNull(again.get("rejectReason"));
        assertEquals(404, service.cancel(OTHER, sid, "extcan-dddd-44444444").get("code"));
        assertEquals("CANCELLED", data(service.cancel(AUTHOR, sid, "extcan-dddd-55555555")).get("status"));
        assertEquals(409, service.cancel(AUTHOR, sid, "extcan-dddd-66666666").get("code"));
    }

    @Test void mineIsAuthorScopedAndPaged() {
        for (int i = 0; i < 3; i++) {
            data(service.submit(AUTHOR, "extsub-eeee-0000000" + i, "NONE", ExternalGameFixtures.archive("g" + i + ".game", "1.0.0")));
        }
        data(service.submit(OTHER, "extsub-eeee-99999999", "NONE", ExternalGameFixtures.archive("x9.game", "1.0.0")));
        Map<String, Object> page = service.mine(AUTHOR, null, 2);
        assertEquals(2, ((List<?>) page.get("items")).size());
        assertEquals(true, page.get("hasMore"));
        Map<String, Object> rest = service.mine(AUTHOR, (String) page.get("nextCursor"), 2);
        assertEquals(1, ((List<?>) rest.get("items")).size());
        assertEquals(false, rest.get("hasMore"));
        long foreign = jdbc.queryForObject("SELECT id FROM app_external_game_submission WHERE author_member_id = 10", Long.class);
        assertEquals(404, assertThrows(ServiceException.class, () -> service.detail(AUTHOR, foreign)).getCode());
    }

    @Test void templateLinkRequiresOwnTemplate() {
        long sid = Long.parseLong(String.valueOf(data(service.submit(AUTHOR, "extsub-ffff-11111111", "NONE",
                ExternalGameFixtures.archive("demo.game", "1.0.0"))).get("submissionId")));
        assertEquals(100L, ((Number) service.linkTemplate(AUTHOR, sid, 100L).get("templateId")).longValue());
        assertEquals(403, assertThrows(ServiceException.class, () -> service.linkTemplate(AUTHOR, sid, 200L)).getCode());
        assertEquals(403, assertThrows(ServiceException.class, () -> service.linkTemplate(AUTHOR, sid, 300L)).getCode());
        assertNull(service.linkTemplate(AUTHOR, sid, null).get("templateId"));
    }

    @Test void reportIsIdempotent() {
        Map<String, Object> first = service.report(AUTHOR, "extrep-gggg-11111111", "demo.game", null, null, "BROKEN", null, true);
        Map<String, Object> again = service.report(AUTHOR, "extrep-gggg-11111111", "demo.game", null, null, "BROKEN", null, true);
        assertEquals(first.get("reportId"), again.get("reportId"));
        assertEquals(false, first.get("knownToCatalog"));
        assertThrows(ServiceException.class, () -> service.report(AUTHOR, "extrep-gggg-22222222", "demo.game", null, null, "OTHER", " ", false));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM app_external_game_report", Integer.class));
    }
}
