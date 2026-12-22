package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.ConsentRecord;
import com.chengyinhub.business.mapper.ConsentRecordMapper;
import com.chengyinhub.business.mapper.RoamMapper;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.business.service.impl.ConsentRecordServiceImpl;
import com.chengyinhub.business.service.impl.RoamLocationConsentService;
import com.chengyinhub.common.config.ComplianceProperties;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiComplianceController;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.sql.Connection;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

/**
 * 隐私政策/用户服务协议按客户端展示版本留痕(compliance.accepted-versions + 请求体 docVersion),
 * 在真 MySQL 8 + 真 mapper XML + 真事务代理上:控制器 → ConsentRecordServiceImpl / RoamLocationConsentService。
 *
 * <p>「线上小程序」的度量:请求体逐字取自 chengyinhub-xcx(usage-consent.js / consent-client.js /
 * pages/index / pages/roam / pages/privacy),回包判定照抄其比较代码(见 mp* 方法);小程序内置版本
 * privacy_policy=v2.1、user_service_agreement=v2.2。App 展示更新的隐私文本,记作 v2.2。
 *
 * <p>建表来自仓库真实 DDL(生产快照 it-schema/run41-prod-ddl.sql 的 ums_member,基线 consent_record /
 * roam_session,再叠加 scope 与 presence 迁移)。一类一库 consent_version_per_client,结束 DROP 并回读确认。
 */
@Timeout(60)
class ConsentVersionPerClientMySqlIT {

    private static final String SUITE = "consent_version_per_client";
    private static final long MEMBER = 61L;
    private static final long OTHER = 62L;
    /** 小程序 utils/compliance/usage-consent.js 的 VERSIONS。 */
    private static final String MP_PRIVACY = "v2.1";
    private static final String MP_AGREEMENT = "v2.2";
    /** App 将展示的隐私政策版本(仅作测试值)。 */
    private static final String APP_PRIVACY = "v2.2";

    private static DriverManagerDataSource dataSource;
    private static JdbcTemplate db;
    private static DataSourceTransactionManager transactionManager;
    private static SqlSessionTemplate sql;
    private static String database;

    @BeforeAll
    static void start() throws Exception {
        assertEquals("127.0.0.1", MybatisItDatabase.host(), "只允许显式本机 scratch");
        dataSource = new DriverManagerDataSource(MybatisItDatabase.url(SUITE),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        database = MybatisItDatabase.databaseName(SUITE);
        db = new JdbcTemplate(dataSource);
        String version = db.queryForObject("select version()", String.class);
        assertTrue(version != null && version.startsWith("8."), "必须使用 MySQL 8,实际 " + version);
        try (Connection c = dataSource.getConnection()) {
            ItSchema.apply(c, "it-schema/run41-prod-ddl.sql");
            for (String table : Arrays.asList("consent_record", "roam_session")) {
                db.execute("DROP TABLE IF EXISTS `" + table + "`");
                db.execute(createTable(repoFile("sql/base_schema_20260818.sql"), table));
            }
            ItSchema.applyMigrations(c, "sql/migration_merchant_onsite_consent_scope_20260815.sql",
                    "sql/migration_roam_presence_20260910.sql",
                    "sql/migration_20261012_roam_presence_privacy.sql");
        }
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/ConsentRecordMapper.xml"),
                new ClassPathResource("mapper/business/RoamMapper.xml"));
        sql = new SqlSessionTemplate(factory.getObject());
        transactionManager = new DataSourceTransactionManager(dataSource);
    }

    @AfterAll
    static void cleanup() {
        if (database == null) return;
        assertTrue(database.matches("chengyin_mybatis_consent_version_per_client[a-z0-9_]*"), "只许 DROP 本套 scratch");
        JdbcTemplate admin = new JdbcTemplate(new DriverManagerDataSource("jdbc:mysql://127.0.0.1:"
                + MybatisItDatabase.port() + "/?useSSL=false&allowPublicKeyRetrieval=true",
                MybatisItDatabase.user(), MybatisItDatabase.password()));
        admin.execute("DROP DATABASE `" + database + "`");
        assertEquals(0, admin.queryForObject("select count(*) from information_schema.schemata where schema_name=?",
                Integer.class, database), "scratch 清理必须回读确认");
    }

    @BeforeEach
    void wipe() {
        for (String table : Arrays.asList("consent_record", "roam_session", "ums_member")) {
            db.execute("delete from " + table);
        }
        for (long member : new long[]{MEMBER, OTHER}) {
            db.update("insert into ums_member(id,nickname,avatar,del_flag,phone) values(?,?,?,0,?)",
                    member, "m" + member, "avatar-" + member, "1390000" + member);
        }
    }

    // ==================== 交付配置 = 今天的行为(线上小程序的确切调用) ====================

    @Test
    void deliveredConfigurationKeepsTheLiveMiniProgramCallsExactlyAsToday() {
        Client mp = client(delivered());

        // usage-consent.js syncPending → consent-client.record:{docType,scene:'app_launch',eventType:'AGREE',requestId}
        for (String[] doc : new String[][]{{"privacy_policy", MP_PRIVACY}, {"user_service_agreement", MP_AGREEMENT}}) {
            String requestId = "consent-launch-" + doc[0];
            Map<String, Object> body = body(doc[0], "app_launch", "AGREE", requestId);
            AjaxResult saved = mp.write(body);
            assertTrue(mpUsageWriteAccepted(saved, doc[0], requestId, doc[1]), "小程序启动同意被拒: " + saved);
            // 同 requestId 重放:原回执,不追加行
            assertTrue(mpUsageWriteAccepted(mp.write(body), doc[0], requestId, doc[1]));
        }
        assertEquals(2, rows());

        // pages/roam:latest {docType,scene} → 无记录 → askConsent → consent-client 先读基线再写 AGREE
        assertNull(mp.latest(read("privacy_policy", "roam_location")).get(AjaxResult.DATA_TAG));
        AjaxResult roamAgree = mp.write(locationAgree("roam_location", "consent-roam-1", ""));
        assertTrue(mpLocationWriteAccepted(roamAgree, "roam_location", "consent-roam-1", "AGREE"), "" + roamAgree);
        assertTrue(mpRoamCurrent(mp.latest(read("privacy_policy", "roam_location"))), "定位同意读回后小程序直接定位");
        mp.requireRoamUpload(MEMBER);

        // pages/index 首页城市:latest → isHomeCityAgreement
        AjaxResult homeAgree = mp.write(locationAgree("home_city_location", "consent-home-1", ""));
        assertTrue(mpLocationWriteAccepted(homeAgree, "home_city_location", "consent-home-1", "AGREE"), "" + homeAgree);
        assertTrue(mpHomeAgreement(mp.latest(read("privacy_policy", "home_city_location"))));

        // pages/privacy 撤回:row.docVersion === VERSIONS.privacy_policy && eventType === 'REVOKE'
        AjaxResult revoke = mp.write(body("privacy_policy", "roam_location", "REVOKE", "consent-roam-revoke"));
        assertTrue(mpLocationWriteAccepted(revoke, "roam_location", "consent-roam-revoke", "REVOKE"));
        assertFalse(mpRoamCurrent(mp.latest(read("privacy_policy", "roam_location"))));
        assertThrows(ServiceException.class, () -> mp.requireRoamUpload(MEMBER));

        // 交付配置下另一版本号不被接受,也不落库
        int before = rows();
        Map<String, Object> other = body("privacy_policy", "app_launch", "AGREE", "consent-other-version");
        other.put("docVersion", APP_PRIVACY);
        assertUnknownVersion(mp.write(other));
        assertEquals(before, rows());

        // 交付配置下 latest 仍是「最新一行」:旧读法,不挑版本
        db.update("insert into consent_record(member_id,doc_type,doc_version,scene,event_type,occurred_at,request_id,create_time)"
                + " select ?,'privacy_policy','v2.0','app_launch','AGREE',max(occurred_at)+interval 1 minute,'legacy-newest',now()"
                + " from consent_record", MEMBER);
        Map<?, ?> newest = data(mp.latest(read("privacy_policy", "app_launch")));
        assertEquals("legacy-newest", newest.get("requestId"), "未配置额外版本时读回与改动前一致(最新一行)");
    }

    // ==================== 两个客户端 ====================

    @Test
    void personUsingBothClientsIsAskedInNeither() {
        ComplianceProperties config = acceptingAppVersion();
        Client mp = client(config);
        Client app = client(config);

        // 启动同意:小程序不带 docVersion(=v2.1),App 带 v2.2
        assertTrue(mpUsageWriteAccepted(mp.write(body("privacy_policy", "app_launch", "AGREE", "mp-launch")),
                "privacy_policy", "mp-launch", MP_PRIVACY));
        Map<String, Object> appLaunch = withVersion(body("privacy_policy", "app_launch", "AGREE", "app-launch"), APP_PRIVACY);
        Map<?, ?> appSaved = data(app.write(appLaunch));
        assertEquals(APP_PRIVACY, appSaved.get("docVersion"), "存下并回答客户端实际展示的版本");
        assertEquals(APP_PRIVACY, db.queryForObject(
                "select doc_version from consent_record where request_id='app-launch'", String.class));

        Map<?, ?> mpView = data(mp.latest(read("privacy_policy", "app_launch")));
        Map<?, ?> appView = data(app.latest(withVersion(read("privacy_policy", "app_launch"), APP_PRIVACY)));
        assertEquals("mp-launch", mpView.get("requestId"));
        assertEquals(MP_PRIVACY, mpView.get("docVersion"), "小程序看到自己的 v2.1,不再询问");
        assertEquals("app-launch", appView.get("requestId"));
        assertEquals(APP_PRIVACY, appView.get("docVersion"));

        // 漫游定位:小程序先同意 v2.1;App 读 v2.2 → 没有 → 拿到最新行(v2.1),于是 App 询问并以它为基线写 v2.2
        assertTrue(mpLocationWriteAccepted(mp.write(locationAgree("roam_location", "mp-roam", "")),
                "roam_location", "mp-roam", "AGREE"));
        Map<?, ?> appRoamBefore = data(app.latest(withVersion(read("privacy_policy", "roam_location"), APP_PRIVACY)));
        assertEquals(MP_PRIVACY, appRoamBefore.get("docVersion"), "App 看到别的版本 → 询问");
        Map<String, Object> appRoam = withVersion(locationAgree("roam_location", "app-roam",
                String.valueOf(appRoamBefore.get("requestId"))), APP_PRIVACY);
        assertEquals(APP_PRIVACY, data(app.write(appRoam)).get("docVersion"));

        assertTrue(mpRoamCurrent(mp.latest(read("privacy_policy", "roam_location"))), "最新是 App 的 v2.2,小程序仍读到自己的 v2.1");
        Map<?, ?> appRoamAfter = data(app.latest(withVersion(read("privacy_policy", "roam_location"), APP_PRIVACY)));
        assertEquals("app-roam", appRoamAfter.get("requestId"));
        mp.requireRoamUpload(MEMBER);

        // 另一账号不受影响
        assertNull(client(config, OTHER).latest(read("privacy_policy", "app_launch")).get(AjaxResult.DATA_TAG));
    }

    @Test
    void withdrawalInOneClientCountsInTheOther() {
        ComplianceProperties config = acceptingAppVersion();
        Client mp = client(config);
        Client app = client(config);
        mp.write(locationAgree("roam_location", "mp-roam", ""));
        app.write(withVersion(locationAgree("roam_location", "app-roam", "mp-roam"), APP_PRIVACY));

        // App 撤回(带 v2.2):小程序读回即撤回,哪怕版本不是 v2.1
        Map<?, ?> revoked = data(app.write(withVersion(body("privacy_policy", "roam_location", "REVOKE", "app-revoke"), APP_PRIVACY)));
        assertEquals("REVOKE", revoked.get("eventType"));
        AjaxResult mpRead = mp.latest(read("privacy_policy", "roam_location"));
        assertEquals("REVOKE", data(mpRead).get("eventType"), "撤回对账号生效,两个客户端都看到");
        assertEquals("app-revoke", data(mpRead).get("requestId"));
        assertFalse(mpRoamCurrent(mpRead));
        assertThrows(ServiceException.class, () -> mp.requireRoamUpload(MEMBER), "服务端门禁停在更新的撤回");

        // App 重新同意 v2.2 之后:撤回之前的小程序 v2.1 同意不能复活 → 小程序拿到最新行(v2.2)并重新询问
        app.write(withVersion(locationAgree("roam_location", "app-reagree", "app-revoke"), APP_PRIVACY));
        Map<?, ?> afterReagree = data(mp.latest(read("privacy_policy", "roam_location")));
        assertEquals("app-reagree", afterReagree.get("requestId"));
        assertFalse(mpRoamCurrent(mp.latest(read("privacy_policy", "roam_location"))), "撤回前的旧同意不算");

        // 反方向:小程序撤回首页城市(不带版本),App 读 v2.2 看到撤回
        app.write(withVersion(locationAgree("home_city_location", "app-home", ""), APP_PRIVACY));
        assertTrue(mpLocationWriteAccepted(mp.write(body("privacy_policy", "home_city_location", "REVOKE", "mp-home-revoke")),
                "home_city_location", "mp-home-revoke", "REVOKE"));
        Map<?, ?> appHome = data(app.latest(withVersion(read("privacy_policy", "home_city_location"), APP_PRIVACY)));
        assertEquals("REVOKE", appHome.get("eventType"));
        assertEquals(MP_PRIVACY, appHome.get("docVersion"));

        // 非定位场景同理:小程序撤回启动同意,App 看到撤回
        app.write(withVersion(body("user_service_agreement", "app_launch", "AGREE", "app-usa"), MP_AGREEMENT));
        mp.write(body("user_service_agreement", "app_launch", "REVOKE", "mp-usa-revoke"));
        assertEquals("REVOKE", data(app.latest(withVersion(read("user_service_agreement", "app_launch"), MP_AGREEMENT))).get("eventType"));
    }

    // ==================== 未知版本 ====================

    @Test
    void unknownVersionIsRefusedAndNothingIsStored() {
        Client app = client(acceptingAppVersion());
        for (String scene : new String[]{"app_launch", "roam_location", "home_city_location"}) {
            Map<String, Object> agree = "app_launch".equals(scene) ? body("privacy_policy", scene, "AGREE", "x-" + scene)
                    : locationAgree(scene, "x-" + scene, "");
            assertUnknownVersion(app.write(withVersion(agree, "v9.9")));
            assertUnknownVersion(app.write(withVersion(body("privacy_policy", scene, "REVOKE", "y-" + scene), "v9.9")));
            assertUnknownVersion(app.latest(withVersion(read("privacy_policy", scene), "v9.9")));
        }
        assertUnknownVersion(app.write(withVersion(body("user_service_agreement", "app_launch", "AGREE", "z"), "v2.1")),
                "user_service_agreement 未配置额外版本 → 默认 v2.2 之外都不认");
        assertEquals(0, rows(), "被拒的请求一行都不写");

        // 其他文件忽略 docVersion,行为不变:仍记默认版本
        ComplianceProperties config = acceptingAppVersion();
        Map<String, Object> host = withVersion(body("activity_host_data_sharing", "activity_signup", "AGREE", "host-1"), "v9.9");
        assertEquals("v2.1", data(client(config).write(host)).get("docVersion"));
    }

    // ==================== 漫游上传门禁 ====================

    @Test
    void roamUploadAcceptsTheAppVersionOnlyWhileItIsAccepted() {
        Client app = client(acceptingAppVersion());
        app.write(withVersion(locationAgree("roam_location", "app-roam", ""), APP_PRIVACY));
        app.requireRoamUpload(MEMBER);

        // 同一行数据,v2.2 不再是有效版本(撤掉 accepted-versions)→ 上传被拒
        Client withoutApp = client(delivered());
        ServiceException refused = assertThrows(ServiceException.class, () -> withoutApp.requireRoamUpload(MEMBER));
        assertTrue(refused.getMessage().contains("请先明确同意漫游定位"));
        // 同 requestId 重放在 v2.2 不再有效时 = 状态已变化(409),与改动前「版本过期」一致
        assertEquals(409, withoutApp.write(locationAgree("roam_location", "app-roam", "")).get(AjaxResult.CODE_TAG));
        assertEquals(1, rows());
    }

    @Test
    void sameRequestIdTwiceKeepsTheOriginalReceipt() {
        Client app = client(acceptingAppVersion());
        Map<String, Object> agree = withVersion(locationAgree("roam_location", "app-roam", ""), APP_PRIVACY);
        Map<?, ?> first = data(app.write(agree));
        Map<?, ?> second = data(app.write(agree));
        assertEquals(first, second, "重放返回原回执");
        assertEquals(1, rows());
        // 同 requestId 换版本 = 另一份授权,拒绝且不写
        AjaxResult conflict = app.write(withVersion(locationAgree("roam_location", "app-roam", ""), MP_PRIVACY));
        assertEquals(500, conflict.get(AjaxResult.CODE_TAG));
        Map<String, Object> launch = withVersion(body("privacy_policy", "app_launch", "AGREE", "app-launch"), APP_PRIVACY);
        app.write(launch);
        AjaxResult relabel = app.write(body("privacy_policy", "app_launch", "AGREE", "app-launch"));
        assertEquals(500, relabel.get(AjaxResult.CODE_TAG), "通用场景同号换版本走原有请求标识冲突,控制器原样回「暂不可用」");
        assertEquals(APP_PRIVACY, db.queryForObject(
                "select doc_version from consent_record where request_id='app-launch'", String.class), "原行不变");
        assertEquals(2, rows());
    }

    // ==================== 并发 ====================

    @Test
    void twoClientsAgreeingAtTheSameTimeAgainstOneBaselineCommitExactlyOne() throws Exception {
        ComplianceProperties config = acceptingAppVersion();
        Client mp = client(config);
        Client app = client(config);
        mp.write(locationAgree("roam_location", "base", ""));
        mp.write(body("privacy_policy", "roam_location", "REVOKE", "base-revoke"));

        // 两端都以同一撤回为基线同时重新同意:会员行锁 + expectedRequestId CAS ⇒ 恰好一条成功,另一条 409
        List<AjaxResult> results = concurrently(
                () -> mp.write(locationAgree("roam_location", "mp-again", "base-revoke")),
                () -> app.write(withVersion(locationAgree("roam_location", "app-again", "base-revoke"), APP_PRIVACY)));
        List<Object> codes = new ArrayList<>();
        for (AjaxResult r : results) codes.add(r.get(AjaxResult.CODE_TAG));
        Collections.sort(codes, (a, b) -> String.valueOf(a).compareTo(String.valueOf(b)));
        assertEquals(Arrays.asList(200, 409), codes, "CAS 与改动前一样强: " + results);
        assertEquals(3, rows());

        // 同一 requestId 并发两次(App v2.2):只落一行,两次都回同一回执
        List<AjaxResult> same = concurrently(
                () -> app.write(withVersion(body("privacy_policy", "app_launch", "AGREE", "dup"), APP_PRIVACY)),
                () -> app.write(withVersion(body("privacy_policy", "app_launch", "AGREE", "dup"), APP_PRIVACY)));
        for (AjaxResult r : same) assertEquals(200, r.get(AjaxResult.CODE_TAG), "" + r);
        assertEquals(1, db.queryForObject("select count(*) from consent_record where request_id='dup'", Integer.class));
    }

    // ==================== 小程序比较代码(照抄 chengyinhub-xcx) ====================

    /** usage-consent.js perform():row.requestId/docType/scene/eventType 一致且 row.docVersion === item.docVersion。 */
    private static boolean mpUsageWriteAccepted(AjaxResult res, String docType, String requestId, String builtIn) {
        if (!Integer.valueOf(200).equals(res.get(AjaxResult.CODE_TAG))) return false;
        Map<?, ?> row = (Map<?, ?>) res.get(AjaxResult.DATA_TAG);
        return row != null && requestId.equals(row.get("requestId")) && docType.equals(row.get("docType"))
                && "app_launch".equals(row.get("scene")) && "AGREE".equals(row.get("eventType"))
                && builtIn.equals(row.get("docVersion"));
    }

    /** consent-client.js 写回包判定 + pages/privacy 的 row.docVersion !== VERSIONS.privacy_policy 判定。 */
    private static boolean mpLocationWriteAccepted(AjaxResult res, String scene, String requestId, String eventType) {
        if (!Integer.valueOf(200).equals(res.get(AjaxResult.CODE_TAG))) return false;
        Map<?, ?> row = (Map<?, ?>) res.get(AjaxResult.DATA_TAG);
        return row != null && requestId.equals(row.get("requestId")) && "privacy_policy".equals(row.get("docType"))
                && scene.equals(row.get("scene")) && eventType.equals(row.get("eventType"))
                && MP_PRIVACY.equals(row.get("docVersion")) && row.get("scopeType") == null && row.get("scopeId") == null;
    }

    /** utils/roam-recovery.js currentLocationConsent(res, VERSIONS.privacy_policy)。 */
    private static boolean mpRoamCurrent(AjaxResult res) {
        if (!Integer.valueOf(200).equals(res.get(AjaxResult.CODE_TAG))) return false;
        Map<?, ?> row = (Map<?, ?>) res.get(AjaxResult.DATA_TAG);
        return row != null && "privacy_policy".equals(row.get("docType")) && "roam_location".equals(row.get("scene"))
                && "AGREE".equals(row.get("eventType")) && MP_PRIVACY.equals(row.get("docVersion"))
                && row.get("requestId") instanceof String && !((String) row.get("requestId")).isEmpty()
                && row.get("scopeType") == null && row.get("scopeId") == null;
    }

    /** pages/index/index.js isHomeCityAgreement(row)。 */
    private static boolean mpHomeAgreement(AjaxResult res) {
        Map<?, ?> row = (Map<?, ?>) res.get(AjaxResult.DATA_TAG);
        return row != null && "privacy_policy".equals(row.get("docType")) && "home_city_location".equals(row.get("scene"))
                && MP_PRIVACY.equals(row.get("docVersion")) && "AGREE".equals(row.get("eventType"))
                && row.get("requestId") instanceof String && !((String) row.get("requestId")).trim().isEmpty()
                && row.get("scopeType") == null && row.get("scopeId") == null;
    }

    // ==================== 小工具 ====================

    private static void assertUnknownVersion(AjaxResult res) {
        assertUnknownVersion(res, "未知版本必须拒绝");
    }

    private static void assertUnknownVersion(AjaxResult res, String message) {
        assertEquals(500, res.get(AjaxResult.CODE_TAG), message + ": " + res);
        Map<?, ?> data = (Map<?, ?>) res.get(AjaxResult.DATA_TAG);
        assertNotNull(data, message);
        assertEquals("DOC_VERSION_UNKNOWN", data.get("reason"), message);
    }

    private static Map<?, ?> data(AjaxResult res) {
        assertEquals(200, res.get(AjaxResult.CODE_TAG), "" + res);
        Map<?, ?> data = (Map<?, ?>) res.get(AjaxResult.DATA_TAG);
        assertNotNull(data, "" + res);
        return data;
    }

    private static Map<String, Object> body(String docType, String scene, String eventType, String requestId) {
        Map<String, Object> body = new HashMap<>();
        body.put("docType", docType);
        body.put("scene", scene);
        body.put("eventType", eventType);
        body.put("requestId", requestId);
        return body;
    }

    /** consent-client.js 定位 AGREE:data.expectedRequestId = 先读到的最新行 requestId(无记录为 '')。 */
    private static Map<String, Object> locationAgree(String scene, String requestId, String expectedRequestId) {
        Map<String, Object> body = body("privacy_policy", scene, "AGREE", requestId);
        body.put("expectedRequestId", expectedRequestId);
        return body;
    }

    private static Map<String, Object> read(String docType, String scene) {
        Map<String, Object> body = new HashMap<>();
        body.put("docType", docType);
        body.put("scene", scene);
        return body;
    }

    private static Map<String, Object> withVersion(Map<String, Object> body, String docVersion) {
        Map<String, Object> copy = new HashMap<>(body);
        copy.put("docVersion", docVersion);
        return copy;
    }

    private static int rows() {
        return db.queryForObject("select count(*) from consent_record", Integer.class);
    }

    private static List<AjaxResult> concurrently(Callable<AjaxResult> first, Callable<AjaxResult> second) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch go = new CountDownLatch(1);
            List<Future<AjaxResult>> futures = new ArrayList<>();
            for (Callable<AjaxResult> task : Arrays.asList(first, second)) {
                futures.add(pool.submit(() -> { assertTrue(go.await(5, TimeUnit.SECONDS)); return task.call(); }));
            }
            go.countDown();
            List<AjaxResult> results = new ArrayList<>();
            for (Future<AjaxResult> f : futures) results.add(f.get(30, TimeUnit.SECONDS));
            return results;
        } finally {
            pool.shutdownNow();
        }
    }

    private static ComplianceProperties delivered() {
        ComplianceProperties p = new ComplianceProperties();
        Map<String, String> versions = new HashMap<>();
        versions.put("privacy_policy", MP_PRIVACY);
        versions.put("user_service_agreement", MP_AGREEMENT);
        versions.put("activity_host_data_sharing", "v2.1");
        p.setDocVersions(versions);
        p.setAcceptedVersions(Collections.emptyMap());
        return p;
    }

    private static ComplianceProperties acceptingAppVersion() {
        ComplianceProperties p = delivered();
        p.setAcceptedVersions(Collections.singletonMap("privacy_policy", Collections.singletonList(APP_PRIVACY)));
        return p;
    }

    private static Client client(ComplianceProperties config) {
        return client(config, MEMBER);
    }

    /** 真控制器 + 事务代理下的真同意服务;一个 Client = 一个客户端以该账号登录。 */
    private static Client client(ComplianceProperties config, long member) {
        ConsentRecordServiceImpl target = new ConsentRecordServiceImpl();
        ReflectionTestUtils.setField(target, "consentRecordMapper", sql.getMapper(ConsentRecordMapper.class));
        ProxyFactory serviceProxy = new ProxyFactory(target);
        serviceProxy.addAdvice(new TransactionInterceptor(transactionManager, new AnnotationTransactionAttributeSource()));
        IConsentRecordService records = (IConsentRecordService) serviceProxy.getProxy();

        ProxyFactory locationProxy = new ProxyFactory(new RoamLocationConsentService(sql.getMapper(RoamMapper.class),
                sql.getMapper(ConsentRecordMapper.class), config));
        locationProxy.setProxyTargetClass(true);
        locationProxy.addAdvice(new TransactionInterceptor(transactionManager, new AnnotationTransactionAttributeSource()));
        RoamLocationConsentService location = (RoamLocationConsentService) locationProxy.getProxy();

        ApiComplianceController controller = new ApiComplianceController() {
            @Override public Long getAppUserId() { return member; }
        };
        ReflectionTestUtils.setField(controller, "consentRecordService", records);
        ReflectionTestUtils.setField(controller, "roamLocationConsentService", location);
        ReflectionTestUtils.setField(controller, "complianceProperties", config);
        return new Client(controller, location);
    }

    private static final class Client {
        private final ApiComplianceController controller;
        private final RoamLocationConsentService location;

        Client(ApiComplianceController controller, RoamLocationConsentService location) {
            this.controller = controller;
            this.location = location;
        }

        AjaxResult write(Map<String, Object> body) {
            return controller.record(new HashMap<>(body), mock(HttpServletRequest.class));
        }

        AjaxResult latest(Map<String, Object> body) {
            return controller.latest(new HashMap<>(body));
        }

        /** 漫游几何写入的原门禁:调用方事务内 requireCurrentAgreement。 */
        void requireRoamUpload(long member) {
            new TransactionTemplate(transactionManager).executeWithoutResult(s -> location.requireCurrentAgreement(member));
        }
    }

    /** 从仓库 DDL 文件里逐字摘出一张表的 CREATE TABLE(与 PrivacyVisibilityExportMySqlIT 同法)。 */
    private static String createTable(String text, String table) {
        StringBuilder stripped = new StringBuilder();
        for (String line : text.split("\n")) {
            String trimmed = line.trim();
            if (trimmed.startsWith("--") || trimmed.startsWith("#")) continue;
            stripped.append(line).append('\n');
        }
        java.util.regex.Pattern head = java.util.regex.Pattern.compile(
                "(?is)^CREATE TABLE (IF NOT EXISTS )?`?" + table + "`?\\s*\\(.*");
        for (String statement : ItSchema.splitStatements(stripped.toString())) {
            if (head.matcher(statement).matches()) return statement;
        }
        throw new IllegalStateException("DDL 里找不到表 " + table);
    }

    private static String repoFile(String relativeToRepoRoot) throws Exception {
        Path path = Paths.get("..").resolve(relativeToRepoRoot);
        if (!Files.exists(path)) path = Paths.get(relativeToRepoRoot);
        return new String(Files.readAllBytes(path), StandardCharsets.UTF_8);
    }
}
