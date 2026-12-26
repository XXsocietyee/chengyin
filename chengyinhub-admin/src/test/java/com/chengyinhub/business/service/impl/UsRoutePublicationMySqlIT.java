package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.dto.ChapterDTO;
import com.chengyinhub.business.domain.dto.NodeDTO;
import com.chengyinhub.business.domain.dto.TopicCreateDTO;
import com.chengyinhub.business.domain.vo.PublicationProblem;
import com.chengyinhub.business.exception.TopicPublicationContentException;
import com.chengyinhub.business.service.support.TopicBundleReviewService;
import com.chengyinhub.business.service.support.TopicLocationBindingService;
import com.chengyinhub.business.service.support.TopicLocationContract;
import com.chengyinhub.business.service.support.TopicPublishCheckService;
import com.chengyinhub.business.service.support.TopicStateKeyRefService;
import com.chengyinhub.business.service.support.ThemeStateKeyService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.web.controller.api.StopArrivalProbe;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionDefinition;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * 一条美国路线走完服务端：真实 MySQL + 当前 mapper XML + 真实创建 / 地点合同 / 整包审核 / 发布编译 /
 * 公开列表 SQL，最后把库里读回的站点行交给生产 arrive 路径（开局围栏）。
 * 坐标全是公开地标：自由女神像、埃利斯岛移民博物馆、时代广场。
 */
class UsRoutePublicationMySqlIT {
    private static final long OWNER = TopicContentGraphMySqlFixture.OWNER;
    // 原文字符串（含末尾 0）：入库与读回必须逐字节一致，服务端不得偏移或重排。
    private static final String LIBERTY_LAT = "40.689247", LIBERTY_LNG = "-74.044502";
    private static final String ELLIS_LAT = "40.6991920", ELLIS_LNG = "-74.0395540";

    @Test
    void usRouteWithTwoStopsIsCreatedGetsCountryPublishesInProModeIsListedAndFencesPlayers() throws Exception {
        try (TopicContentGraphMySqlFixture f = new TopicContentGraphMySqlFixture()) {
            f.open();
            f.tx.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
            f.db.update("update cms_member_template set validation_method=5 where id=701");
            publicListTables(f);

            // 1) 创建：专业版草稿，两站在纽约，没有城市码
            long id = f.create(usRoute(f), true);
            CmsTopic created = f.topics.selectCmsTopicById(id);
            assertNull(created.getCityCode(), "美国路线没有 6 位城市码");
            assertEquals("pro", created.getPublishMode());
            List<Map<String, Object>> stored = f.db.queryForList(
                    "select id,name,latitude,longitude from cms_topic_node where topic_id=? order by sort_id,id", id);
            assertEquals(2, stored.size());
            assertStoredVerbatim(stored);

            // 2) 未选国家：发布前检查与真实整包审核给同一个稳定 code、指到站点，不再是 GCJ-02 那句话
            TopicBundleReviewService bundle = bundle(f);
            TopicPublishCheckService checks = new TopicPublishCheckService(f.nodes, f.templateMapper,
                    new ThemeStateKeyService(f.sql.getMapper(com.chengyinhub.business.mapper.ThemeStateKeyMapper.class)),
                    new TopicStateKeyRefService(f.nodes, f.templateMapper, f.chapters), bundle);
            var preview = checks.check(f.topics.selectCmsTopicById(id)).stream()
                    .filter(issue -> PublicationProblem.CODE_NODE_COUNTRY_REQUIRED.equals(issue.getCode()))
                    .findFirst().orElseThrow(() -> new AssertionError("未选国家必须提示选择国家"));
            assertNotNull(preview.getNodeId());
            assertTrue(preview.getMessage().contains("请先选择路线所在的国家或地区"), preview.getMessage());
            assertFalse(preview.getMessage().contains("GCJ-02"));
            RuntimeException refused = assertThrows(RuntimeException.class, () -> bundle.freezeForSubmission(id, OWNER));
            PublicationProblem problem = TopicPublicationContentException.dataOf(refused).getIssues().get(0);
            assertEquals(PublicationProblem.CODE_NODE_COUNTRY_REQUIRED, problem.getCode());
            assertEquals(preview.getNodeId(), problem.getNodeId());

            // 3) 作者选 US（place-country 的服务层，带内容写锁与回读）
            TopicLocationBindingService places = new TopicLocationBindingService();
            ReflectionTestUtils.setField(places, "cmsTopicMapper", f.topics);
            ReflectionTestUtils.setField(places, "cmsTopicNodeMapper", f.nodes);
            ReflectionTestUtils.setField(places, "contentWriteGuard", f.guard);
            assertEquals("US", f.tx.execute(tx -> places.setPlaceCountry(id, "US", OWNER, OWNER)).get("placeCountryCode"));
            assertEquals("US", TopicLocationContract.placeCountryCode(f.topics.selectCmsTopicById(id).getContentContractJson()));
            assertTrue(checks.check(f.topics.selectCmsTopicById(id)).stream().noneMatch(issue ->
                    issue.getCode().startsWith("NODE_") || "TOPIC_BUNDLE_INVALID".equals(issue.getCode())),
                    "选了 US 之后发布前检查不再拦站点位置");

            // 3b) 时区开关打开后:中国以外的路线没有时区不能发布;提交时区后放行(开关关时上面已证明不拦)。
            ClubEventTimezoneFeatureGate zoneOn = new ClubEventTimezoneFeatureGate() {
                @Override public boolean isEnabled() { return true; }
            };
            ReflectionTestUtils.setField(bundle, "timezoneGate", zoneOn);
            ReflectionTestUtils.setField(places, "timezoneGate", zoneOn);
            assertTrue(checks.check(f.topics.selectCmsTopicById(id)).stream().anyMatch(issue ->
                    PublicationProblem.CODE_NODE_TIMEZONE_REQUIRED.equals(issue.getCode())
                            && issue.getNodeId() != null), "开关打开且没有时区必须提示");
            assertEquals(PublicationProblem.CODE_NODE_TIMEZONE_REQUIRED,
                    TopicPublicationContentException.dataOf(assertThrows(RuntimeException.class,
                            () -> bundle.freezeForSubmission(id, OWNER))).getIssues().get(0).getCode());
            assertEquals("America/New_York", f.tx.execute(tx ->
                    places.setPlaceCountry(id, "US", "America/New_York", OWNER, OWNER)).get("placeTimezone"));
            assertTrue(checks.check(f.topics.selectCmsTopicById(id)).stream().noneMatch(issue ->
                    issue.getCode().startsWith("NODE_")), "有时区后不再拦");

            // 4) 专业版发布：提审冻结 → 审核通过（状态 1，与审核台同一步）→ 正式发布快照
            String submitted = bundle.freezeForSubmission(id, OWNER).getSnapshotJson();
            f.db.update("update cms_topic set is_draft=0,status=1,user_status=1,check_status=1 where id=?", id);
            TopicPublicationService publication = (TopicPublicationService) f.get("topicPublicationService");
            realContentRevisions(f, publication);
            f.tx.execute(tx -> {
                bundle.applyDecision(id, OWNER, submitted, true);
                publication.publishApprovedRouteSnapshot(id);
                return null;
            });
            CmsTopic published = f.topics.selectCmsTopicById(id);
            assertNotNull(published.getPublishedRouteGraphJson(), "专业版发布快照已落库");
            assertTrue(published.getPublishedConfigVersion() != null && published.getPublishedConfigVersion() > 0L);
            // 4b) 读侧时区只认已发布版本:合同里的时区之后变成芝加哥(过审后服务层不让改,这里直接写库模拟下一版草稿),
            //     公开页与票仍是发布时冻结的纽约。
            assertEquals("America/New_York", com.chengyinhub.business.service.support.TopicContentGeography
                    .publishedTimezone(f.topics.selectLatestContentRevisionHeader(id)), "发布修订冻结了时区");
            f.db.update("update cms_topic set content_contract_json=replace(content_contract_json,"
                    + " 'America/New_York', 'America/Chicago') where id=?", id);
            assertEquals("America/Chicago", TopicLocationContract.placeTimezone(
                    f.topics.selectCmsTopicById(id).getContentContractJson()), "草稿已改");
            assertEquals("America/New_York", com.chengyinhub.business.service.support.TopicContentGeography
                    .publishedTimezone(f.topics.selectLatestContentRevisionHeader(id)), "草稿不影响已发布时区");

            // 5) 玩家侧公开列表（生产 SQL）里能看到它
            CmsTopic query = new CmsTopic();
            assertTrue(f.topics.selectPublicCmsTopicList(query).stream().anyMatch(t -> t.getId() == id),
                    "已发布的美国路线出现在公开列表");
            assertNotNull(f.topics.selectPublicCmsTopicById(id));

            // 6) 开局：首站 300 米围栏。站在自由女神像下放行，在时代广场（约 8 公里）拒绝。
            CmsTopicNode first = f.nodes.selectCmsTopicNodeById(((Number) stored.get(0).get("id")).longValue());
            CmsMemberTemplate template = f.templateMapper.selectCmsMemberTemplateById(first.getTemplateId());
            AjaxResult far = StopArrivalProbe.forStoredNode(copy(first), template).arrive("-73.985130", "40.758896", "10");
            assertNotEquals(200, far.get("code"), String.valueOf(far));
            assertEquals("ARRIVE_TOO_FAR", far.get("errorCode"), String.valueOf(far));
            AjaxResult near = StopArrivalProbe.forStoredNode(copy(first), template).arrive("-74.044450", "40.689300", "10");
            assertEquals(200, near.get("code"), String.valueOf(near));

            // 7) 全程之后库里的坐标仍是作者发来的原文
            assertStoredVerbatim(f.db.queryForList(
                    "select id,name,latitude,longitude from cms_topic_node where topic_id=? order by sort_id,id", id));
        }
    }

    /**
     * 同一套真库发布链(真实 mapper XML / 创建 / 整包审核 / 发布编译):站点模板是 App 传感器挑战(validationMethod=7)。
     * 草稿照常保存;正式发布被 STOP_NOT_COMPLETABLE 拒绝,指名那一站,发布头不落库。
     */
    @Test
    void sensorStopDraftSavesButPublicationIsRefusedAndNothingIsPublished() throws Exception {
        try (TopicContentGraphMySqlFixture f = new TopicContentGraphMySqlFixture()) {
            f.open();
            f.tx.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
            f.db.update("update cms_member_template set validation_method=7,sensor_type='steps',"
                    + "sensor_config='{\"targetSteps\":120,\"windowSec\":300}' where id=701");
            publicListTables(f);

            long id = f.create(usRoute(f), true);
            CmsTopic draft = f.topics.selectCmsTopicById(id);
            assertNotNull(draft, "带传感器站的草稿照常保存");
            assertEquals(2, f.db.queryForObject("select count(*) from cms_topic_node where topic_id=?", Integer.class, id));

            TopicLocationBindingService places = new TopicLocationBindingService();
            ReflectionTestUtils.setField(places, "cmsTopicMapper", f.topics);
            ReflectionTestUtils.setField(places, "cmsTopicNodeMapper", f.nodes);
            ReflectionTestUtils.setField(places, "contentWriteGuard", f.guard);
            f.tx.execute(tx -> places.setPlaceCountry(id, "US", OWNER, OWNER));
            TopicBundleReviewService bundle = bundle(f);
            String submitted = bundle.freezeForSubmission(id, OWNER).getSnapshotJson();
            f.db.update("update cms_topic set is_draft=0,status=1,user_status=1,check_status=1 where id=?", id);
            TopicPublicationService publication = (TopicPublicationService) f.get("topicPublicationService");
            TopicPublicationContentException.InvalidArgument refused = assertThrows(
                    TopicPublicationContentException.InvalidArgument.class, () -> f.tx.execute(tx -> {
                        bundle.applyDecision(id, OWNER, submitted, true);
                        publication.publishApprovedRouteSnapshot(id);
                        return null;
                    }));
            assertEquals("「Statue of Libert…」是 App 传感器挑战，现在无法完成，请换成别的玩法", refused.getMessage(),
                    "长站名截到 16 字,整句仍在 60 字闸内");
            List<PublicationProblem> issues = TopicPublicationContentException.dataOf(refused).getIssues();
            assertEquals(2, issues.size(), "两站都列出");
            assertTrue(issues.stream().allMatch(issue -> "STOP_NOT_COMPLETABLE".equals(issue.getCode())));
            CmsTopic after = f.topics.selectCmsTopicById(id);
            assertNull(after.getPublishedRouteGraphJson(), "发布头不落库");
            assertTrue(after.getPublishedConfigVersion() == null || after.getPublishedConfigVersion() == 0L);
        }
    }

    private static void assertStoredVerbatim(List<Map<String, Object>> rows) {
        assertEquals(LIBERTY_LAT, rows.get(0).get("latitude"));
        assertEquals(LIBERTY_LNG, rows.get(0).get("longitude"));
        assertEquals(ELLIS_LAT, rows.get(1).get("latitude"));
        assertEquals(ELLIS_LNG, rows.get(1).get("longitude"));
    }

    private static TopicCreateDTO usRoute(TopicContentGraphMySqlFixture f) {
        ChapterDTO chapter = f.chapter(10, "Lower Manhattan by ferry", true,
                stop("liberty", "Statue of Liberty", "Liberty Island, New York, NY", LIBERTY_LAT, LIBERTY_LNG),
                stop("ellis", "Ellis Island Immigration Museum", "Ellis Island, New York, NY", ELLIS_LAT, ELLIS_LNG));
        TopicCreateDTO dto = new TopicCreateDTO();
        dto.setName("New York harbor walk"); dto.setSaveDraft(1); dto.setProductType(1); dto.setPublishMode("pro");
        dto.setCollaboratorIds(new ArrayList<>()); dto.setTickets(new ArrayList<>());
        dto.setChapters(new ArrayList<>(List.of(chapter)));
        return dto;
    }

    private static NodeDTO stop(String key, String name, String address, String lat, String lng) {
        NodeDTO node = new NodeDTO();
        node.setClientNodeKey(key); node.setName(name); node.setAddress(address);
        node.setTemplateId(701L); node.setLatitude(lat); node.setLongitude(lng); node.setNodeTime(3);
        return node;
    }

    private static CmsTopicNode copy(CmsTopicNode stored) {
        CmsTopicNode node = new CmsTopicNode();
        node.setId(stored.getId()); node.setTopicId(stored.getTopicId()); node.setName(stored.getName());
        node.setTemplateId(stored.getTemplateId()); node.setSortId(stored.getSortId()); node.setStatus(stored.getStatus());
        node.setLatitude(stored.getLatitude()); node.setLongitude(stored.getLongitude());
        return node;
    }

    private static TopicBundleReviewService bundle(TopicContentGraphMySqlFixture f) {
        TopicBundleReviewService bundle = new TopicBundleReviewService(f.topics, f.chapters, f.nodes, f.templateMapper);
        ReflectionTestUtils.setField(bundle, "themeStateKeyMapper",
                f.sql.getMapper(com.chengyinhub.business.mapper.ThemeStateKeyMapper.class));
        return bundle;
    }

    /**
     * 发布修订落真表(migration_20261108_topic_content_revision.sql + 生产 mapper XML 与服务),
     * 读侧时区才能走真实的「最新发布修订」SQL;本类其余断言不依赖修订。
     */
    private static void realContentRevisions(TopicContentGraphMySqlFixture f, TopicPublicationService publication)
            throws Exception {
        java.nio.file.Path migration = java.nio.file.Paths.get("sql", "migration_20261108_topic_content_revision.sql");
        if (!java.nio.file.Files.exists(migration)) migration = java.nio.file.Paths.get("chengyinhub-admin").resolve(migration);
        javax.sql.DataSource data = f.db.getDataSource();
        new org.springframework.jdbc.datasource.init.ResourceDatabasePopulator(
                new org.springframework.core.io.FileSystemResource(migration.toFile())).execute(data);
        org.mybatis.spring.SqlSessionFactoryBean factory = new org.mybatis.spring.SqlSessionFactoryBean();
        factory.setDataSource(data);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new org.springframework.core.io.ClassPathResource(
                "mapper/business/CmsTopicContentRevisionMapper.xml"));
        TopicContentRevisionServiceImpl revisions = new TopicContentRevisionServiceImpl();
        ReflectionTestUtils.setField(revisions, "revisionMapper", new org.mybatis.spring.SqlSessionTemplate(
                factory.getObject()).getMapper(com.chengyinhub.business.mapper.CmsTopicContentRevisionMapper.class));
        ReflectionTestUtils.setField(revisions, "cmsTopicMapper", f.topics);
        ReflectionTestUtils.setField(publication, "contentRevisionService", revisions);
    }

    /** 公开列表的可见性子查询引用这些表；MySQL 解析阶段就要求存在（本路线不属于俱乐部/圈层，短路后不取数）。 */
    private static void publicListTables(TopicContentGraphMySqlFixture f) {
        // 列来源 sql/migration_circle_theme_primary_schema_20260821.sql；该 migration 还改 CHECK 约束，测试只补这一列。
        f.db.execute("alter table cms_topic add column circle_reviewed_at datetime null");
        f.db.execute("alter table merchant_chapter_offer add column topic_id bigint null, add column valid_end datetime null");
        f.db.execute("create table if not exists club (id bigint primary key, member_id bigint, del_flag int)");
        f.db.execute("create table if not exists club_member (id bigint primary key, club_id bigint, member_id bigint, status int, del_flag int)");
        f.db.execute("create table if not exists cms_activity (id bigint primary key, topic_id bigint, club_id bigint, del_flag tinyint not null default 0)");
        f.db.execute("create table if not exists cms_registration (id bigint primary key, owner_type int, owner_id bigint, member_id bigint,"
                + " topic_id bigint, del_flag int not null default 0, registration_status int, payment_status int)");
        f.db.execute("create table if not exists merchant_circle_supply_profile (id bigint primary key, offer_id bigint, is_current tinyint, checked_at datetime)");
    }
}
