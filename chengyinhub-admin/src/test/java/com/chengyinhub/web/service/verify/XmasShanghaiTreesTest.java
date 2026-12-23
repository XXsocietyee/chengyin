package com.chengyinhub.web.service.verify;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.access.merchant.MerchantRoleCode;
import org.springframework.test.util.ReflectionTestUtils;
import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.ai.PhotoCheckVisionResult;
import com.chengyinhub.business.service.ai.PhotoCheckVisionService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class XmasShanghaiTreesTest {
    private static final String SECRET = "xmas-sh-trees-test-secret";
    /** 静安寺一带(区域中心),拍照位置 */
    private static final Double SH_LAT = 31.2254, SH_LNG = 121.4424;
    private static final long PLAYER = 8001L, OTHER = 9002L, SESSION = 5151L, TOPIC = 9920001L, STAFF = 7001L;
    /** 本人上传到本站存储的照片(对象 key = upload/<32 位十六进制>.jpg) */
    private static String shot(int n) {
        return "https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/" + String.format("%032x", n) + ".jpg?Expires=1&Signature=x";
    }

    private TopicRouteSessionMapper routes;
    private CmsTopicMapper topics;
    private IMerchantAccessService access;
    private BusinessAuditEventMapper audit;
    private PhotoCheckVisionService vision;
    private XmasCardClaimApplication app;
    private TopicRouteSession run;
    private final List<BusinessAuditEvent> stored = new ArrayList<>();

    @BeforeEach
    void setup() {
        routes = mock(TopicRouteSessionMapper.class);
        topics = mock(CmsTopicMapper.class);
        access = mock(IMerchantAccessService.class);
        audit = mock(BusinessAuditEventMapper.class);
        vision = mock(PhotoCheckVisionService.class);
        app = new XmasCardClaimApplication(routes, topics, access, audit, SECRET, "");
        app.setPhotoVisionForTest(vision);
        java.util.function.BiConsumer<String, Long> ownerCheck = (url, member) -> {
            if (!Long.valueOf(PLAYER).equals(member)) throw new IllegalArgumentException("not mine");
        };
        ReflectionTestUtils.setField(app, "photoOwnerVerifier", ownerCheck);
        ReflectionTestUtils.setField(app, "presign", (java.util.function.Function<String, String>) k -> "https://signed/" + k);

        run = new TopicRouteSession();
        run.setId(SESSION);
        run.setMemberId(PLAYER);
        run.setTopicId(TOPIC);
        run.setStatus(TopicRouteSession.STATUS_COMPLETED);
        run.setCompletedAt(new Date(1765843200000L));

        CmsTopic topic = new CmsTopic();
        topic.setId(TOPIC);
        topic.setName("圣诞颂歌 · 上海 · 静安嘉里中心");
        topic.setLookJson("{\"style\":\"STARDUST\",\"palette\":\"XMAS\"}");

        when(routes.selectAccessibleById(SESSION, PLAYER)).thenReturn(run);
        when(routes.selectById(SESSION)).thenReturn(run);
        when(access.require(STAFF, MerchantPermission.VERIFY))
                .thenReturn(new MerchantAccessContext(STAFF, 11L, 9001L, MerchantRoleCode.MERCHANT_CHECKIN));
        when(topics.selectCmsTopicById(TOPIC)).thenReturn(topic);
        stored.clear();
        when(audit.selectByTarget(eq("ROUTE_SESSION"), eq(SESSION))).thenAnswer(c -> new ArrayList<>(stored));
        when(audit.selectByDomainActionRequest(anyString(), anyLong(), anyString(), anyString()))
                .thenAnswer(c -> stored.stream().filter(e -> e.getRequestId().equals(c.getArgument(3))).findFirst().orElse(null));
        when(audit.insertBusinessAuditEvent(any())).thenAnswer(c -> {
            BusinessAuditEvent e = c.getArgument(0);
            if (stored.stream().anyMatch(s -> s.getRequestId().equals(e.getRequestId()))) {
                throw new DuplicateKeyException("dup");
            }
            stored.add(e);
            return 1;
        });
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(AjaxResult r) {
        return (Map<String, Object>) r.get("data");
    }

    @Test
    void 拍照核验_拍对点亮_拍错拒绝_5棵集齐走完才登记抽奖() {
        // 1. 初始 0/5
        AjaxResult init = app.trees(PLAYER, SESSION);
        assertTrue(init.isSuccess());
        assertEquals(0, data(init).get("found"));
        assertEquals(5, data(init).get("left"));

        // 2. 拍错不落账
        when(vision.review(eq(PLAYER), eq(shot(99)), anyString()))
                .thenReturn(PhotoCheckVisionResult.concluded(false, 20, "画面中没有圣诞树"));
        AjaxResult wrong = app.verifyTree(PLAYER, SESSION, 1, shot(99), SH_LAT, SH_LNG);
        assertTrue(wrong.isSuccess());
        assertEquals(Boolean.FALSE, data(wrong).get("pass"));
        assertEquals(0, data(wrong).get("found"));

        // 3. 未集齐时拒绝发千元礼品码
        AjaxResult blocked = app.issueTreeGift(PLAYER, SESSION);
        assertFalse(blocked.isSuccess());
        assertTrue(String.valueOf(blocked.get("msg")).contains("还差 5 棵"));

        // 4. 5 棵全部拍对（重复提交幂等）
        when(vision.review(eq(PLAYER), startsWith("https://chengyin-oss"), anyString()))
                .thenReturn(PhotoCheckVisionResult.concluded(true, 95, "特征吻合"));
        for (int i = 1; i <= 5; i++) {
            AjaxResult ok = app.verifyTree(PLAYER, SESSION, i, shot(i), SH_LAT, SH_LNG);
            assertTrue(ok.isSuccess());
            assertEquals(Boolean.TRUE, data(ok).get("pass"));
            assertEquals(i, data(ok).get("found"));
        }
        // 重复提交第 1 棵仍为 5/5
        AjaxResult dup = app.verifyTree(PLAYER, SESSION, 1, shot(11), SH_LAT, SH_LNG);
        assertTrue(dup.isSuccess());
        assertEquals(5, data(dup).get("found"));

        // 5. 5/5 集齐后签发千元礼品领取码
        AjaxResult gift = app.issueTreeGift(PLAYER, SESSION);
        assertTrue(gift.isSuccess(), String.valueOf(gift));
        assertNotNull(data(gift).get("code"));
        assertEquals(5, data(gift).get("treesFound"));
    }

    @Test
    void 相机自由拍_任意圣诞树_不传编号落到下一个空格() {
        when(vision.review(eq(PLAYER), anyString(), contains("圣诞树")))
                .thenReturn(PhotoCheckVisionResult.concluded(true, 92, "商场里的圣诞树"));
        AjaxResult ok = app.verifyTree(PLAYER, SESSION, null, shot(3), SH_LAT, SH_LNG);
        assertTrue(ok.isSuccess());
        assertEquals(Boolean.TRUE, data(ok).get("pass"));
        assertEquals(1, data(ok).get("treeIndex"));
        AjaxResult next = app.verifyTree(PLAYER, SESSION, 0, shot(4), SH_LAT, SH_LNG);
        assertEquals(2, data(next).get("treeIndex"));
        assertEquals(2, data(next).get("found"));
    }

    @Test
    void 一城一票_在同城另一个区域拍也算() {
        when(vision.review(eq(PLAYER), anyString(), anyString()))
                .thenReturn(PhotoCheckVisionResult.concluded(true, 95, "圣诞树"));
        AjaxResult yuyuan = app.verifyTree(PLAYER, SESSION, null, shot(1), 31.2236, 121.42308);   // 上海票,在愚园路拍
        assertTrue(yuyuan.isSuccess());
        assertEquals(Boolean.TRUE, data(yuyuan).get("pass"));
        assertEquals(Boolean.TRUE, XmasCardClaimApplication.inArea(9921601L, SH_LAT, SH_LNG), "愚园路的票在静安寺拍也算");
        assertEquals(Boolean.FALSE, XmasCardClaimApplication.inArea(9920001L, 22.2823, 114.1567), "上海票在香港拍不算");
    }

    @Test
    void 必须在本路线这一带拍_没定位或在区域外都不算() {
        when(vision.review(eq(PLAYER), anyString(), anyString()))
                .thenReturn(PhotoCheckVisionResult.concluded(true, 95, "圣诞树"));
        AjaxResult noLoc = app.verifyTree(PLAYER, SESSION, null, shot(1), null, null);
        assertFalse(noLoc.isSuccess());
        assertTrue(String.valueOf(noLoc.get("msg")).contains("定位"));
        AjaxResult far = app.verifyTree(PLAYER, SESSION, null, shot(1), 31.2304, 121.4737);   // 人民广场,约 3 km 外
        assertFalse(far.isSuccess());
        assertTrue(String.valueOf(far.get("msg")).contains("这一带"));
        verify(vision, never()).review(anyLong(), anyString(), anyString());
    }

    @Test
    void 非本人或未登录不可查询或核验() {
        assertFalse(app.trees(0L, SESSION).isSuccess());
        assertFalse(app.trees(OTHER, SESSION).isSuccess());
        assertFalse(app.verifyTree(OTHER, SESSION, 1, shot(1), SH_LAT, SH_LNG).isSuccess());
        assertFalse(app.issueTreeGift(OTHER, SESSION).isSuccess());
    }

    private void lightAllFive() {
        when(vision.review(eq(PLAYER), anyString(), anyString()))
                .thenReturn(PhotoCheckVisionResult.concluded(true, 95, "特征吻合"));
        for (int i = 1; i <= 5; i++) assertEquals(Boolean.TRUE, data(app.verifyTree(PLAYER, SESSION, i, shot(i), SH_LAT, SH_LNG)).get("pass"));
    }

    @Test
    void 普通圣诞卡码不能当千元礼品核销_礼品码核验时显示礼品类型() {
        String card = (String) data(app.issue(PLAYER, SESSION)).get("code");
        lightAllFive();
        String gift = (String) data(app.issueTreeGift(PLAYER, SESSION)).get("code");
        assertNotEquals(card, gift);

        AjaxResult cardCheck = app.verify(STAFF, card);
        assertTrue(cardCheck.isSuccess());
        assertEquals("CARD", data(cardCheck).get("gift"));

        AjaxResult giftCheck = app.verify(STAFF, gift);
        assertTrue(giftCheck.isSuccess());
        assertEquals("SH_TREE_GIFT", data(giftCheck).get("gift"));
        assertEquals(5, data(giftCheck).get("treesFound"));

        // 圣诞卡领过,不影响礼品单独核销一次
        when(audit.selectByDomainActionRequestForUpdate(anyString(), anyLong(), anyString(), anyString()))
                .thenAnswer(c -> stored.stream().filter(e -> e.getRequestId().equals(c.getArgument(3))).findFirst().orElse(null));
        assertTrue(app.redeem(STAFF, card).isSuccess());
        assertTrue(app.redeem(STAFF, gift).isSuccess());
        assertFalse(app.redeem(STAFF, gift).isSuccess());
        assertEquals(Boolean.TRUE, data(app.verify(STAFF, gift)).get("redeemed"));
    }

    @Test
    void 礼品码_核验时树数不足即作废() {
        lightAllFive();
        String gift = (String) data(app.issueTreeGift(PLAYER, SESSION)).get("code");
        stored.removeIf(e -> "xmas-sh-tree-5".equals(e.getRequestId()));
        assertFalse(app.verify(STAFF, gift).isSuccess());
    }

    @Test
    void 只认本人现场上传的照片_同一张不能点亮两棵() {
        when(vision.review(eq(PLAYER), anyString(), anyString()))
                .thenReturn(PhotoCheckVisionResult.concluded(true, 95, "特征吻合"));
        // 参考图 / 网图:不是本站上传 key
        AjaxResult ref = app.verifyTree(PLAYER, SESSION, 1,
                "https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/trees-sh/tree-1.png", SH_LAT, SH_LNG);
        assertFalse(ref.isSuccess());
        assertFalse(app.verifyTree(PLAYER, SESSION, 1, "https://example.com/tree.jpg", SH_LAT, SH_LNG).isSuccess());
        // 别人的上传
        ReflectionTestUtils.setField(app, "photoOwnerVerifier",
                (java.util.function.BiConsumer<String, Long>) (u, m) -> { throw new IllegalArgumentException("not mine"); });
        assertFalse(app.verifyTree(PLAYER, SESSION, 1, shot(1), SH_LAT, SH_LNG).isSuccess());
        ReflectionTestUtils.setField(app, "photoOwnerVerifier", (java.util.function.BiConsumer<String, Long>) (u, m) -> { });
        // 同一张照片换编号再交
        assertEquals(Boolean.TRUE, data(app.verifyTree(PLAYER, SESSION, 1, shot(1), SH_LAT, SH_LNG)).get("pass"));
        AjaxResult reuse = app.verifyTree(PLAYER, SESSION, 2, shot(1), SH_LAT, SH_LNG);
        assertEquals(Boolean.FALSE, data(reuse).get("pass"));
        assertEquals(1, data(reuse).get("found"));
        verify(vision, never()).review(eq(PLAYER), contains("example.com"), anyString());
    }

    @Test
    void 每个城市的圣诞颂歌都有5棵树_按各自区域核位置() {
        run.setTopicId(9920101L);
        CmsTopic hk = new CmsTopic();
        hk.setId(9920101L);
        hk.setName("圣诞颂歌 · 香港 · 中环");
        hk.setLookJson("{\"style\":\"STARDUST\",\"palette\":\"XMAS\"}");
        when(topics.selectCmsTopicById(9920101L)).thenReturn(hk);
        when(vision.review(eq(PLAYER), anyString(), anyString()))
                .thenReturn(PhotoCheckVisionResult.concluded(true, 95, "圣诞树"));
        assertTrue(app.trees(PLAYER, SESSION).isSuccess());
        assertFalse(app.verifyTree(PLAYER, SESSION, 1, shot(1), SH_LAT, SH_LNG).isSuccess(), "上海拍的不算香港中环");
        AjaxResult ok = app.verifyTree(PLAYER, SESSION, 1, shot(1), 22.2823, 114.1567);
        assertTrue(ok.isSuccess());
        assertEquals(Boolean.TRUE, data(ok).get("pass"));
    }

    @Test
    void 千元抽奖每人一次_第二局集齐只回已参加() {
        lightAllFive();
        String first = (String) data(app.issueTreeGift(PLAYER, SESSION)).get("code");
        assertNotNull(first);
        // 同一局重复取码:同一个码
        assertEquals(first, data(app.issueTreeGift(PLAYER, SESSION)).get("code"));

        // 同一人第二局,同样 5/5
        long second = SESSION + 1;
        TopicRouteSession run2 = new TopicRouteSession();
        run2.setId(second);
        run2.setMemberId(PLAYER);
        run2.setTopicId(TOPIC);
        run2.setStatus(TopicRouteSession.STATUS_COMPLETED);
        when(routes.selectAccessibleById(second, PLAYER)).thenReturn(run2);
        when(routes.selectById(second)).thenReturn(run2);
        List<BusinessAuditEvent> stored2 = new ArrayList<>();
        when(audit.selectByTarget(eq("ROUTE_SESSION"), eq(second))).thenAnswer(c -> {
            List<BusinessAuditEvent> all = new ArrayList<>(stored2);
            for (BusinessAuditEvent e : stored) if (Long.valueOf(second).equals(e.getDomainId())) all.add(e);
            return all;
        });
        for (int i = 1; i <= 5; i++) {
            BusinessAuditEvent e = new BusinessAuditEvent();
            e.setDomainType("XMAS_SH_TREE");
            e.setAction("XMAS_SH_TREE_PASS");
            e.setRequestId("xmas-sh-tree-" + i);
            e.setAfterJson("{\"treeIndex\":" + i + ",\"photo\":\"upload/" + String.format("%032x", 100 + i) + ".jpg\"}");
            stored2.add(e);
        }
        AjaxResult again = app.issueTreeGift(PLAYER, second);
        assertTrue(again.isSuccess());   // 每人一次抽奖机会:第二局回「已参加」+ 第一局那张凭证,不另发码
        assertEquals(Boolean.TRUE, data(again).get("alreadyEntered"));
        assertEquals(first, data(again).get("code"));
        // 就算有人拿到第二局签名的码,核验也不认
        String forged = XmasCardClaimCode.issueTreeGift(second, PLAYER, TOPIC, SECRET);
        assertFalse(app.verify(STAFF, forged).isSuccess());
        assertTrue(app.verify(STAFF, first).isSuccess());
    }

    /* ---------- 参数 xmas.draw.closedTopicIds:列出的主题不接受新的抽奖登记 ---------- */
    private static final long OTHER_TOPIC = 9920101L;

    private void closedTopics(String value) {
        com.chengyinhub.system.service.ISysConfigService config = mock(com.chengyinhub.system.service.ISysConfigService.class);
        when(config.selectConfigByKey("xmas.draw.closedTopicIds")).thenReturn(value);
        ReflectionTestUtils.setField(app, "configService", config);
    }

    private long countEntries() {
        return stored.stream().filter(e -> ("xmastree-gift-" + PLAYER).equals(e.getRequestId())).count();
    }

    /** 同一人的另一局,主题 topicId,已拍到 trees 棵 */
    private long otherRun(long topicId, int trees, boolean finished) {
        long id = SESSION + 7;
        TopicRouteSession r = new TopicRouteSession();
        r.setId(id);
        r.setMemberId(PLAYER);
        r.setTopicId(topicId);
        r.setStatus(finished ? TopicRouteSession.STATUS_COMPLETED : 0);
        when(routes.selectAccessibleById(id, PLAYER)).thenReturn(r);
        when(routes.selectById(id)).thenReturn(r);
        CmsTopic t = new CmsTopic();
        t.setId(topicId);
        t.setName("圣诞颂歌 · 路线 " + topicId);
        t.setLookJson("{\"style\":\"STARDUST\",\"palette\":\"XMAS\"}");
        when(topics.selectCmsTopicById(topicId)).thenReturn(t);
        List<BusinessAuditEvent> rows = new ArrayList<>();
        for (int i = 1; i <= trees; i++) {
            BusinessAuditEvent e = new BusinessAuditEvent();
            e.setDomainType("XMAS_SH_TREE");
            e.setAction("XMAS_SH_TREE_PASS");
            e.setRequestId("xmas-sh-tree-" + i);
            e.setAfterJson("{\"treeIndex\":" + i + ",\"photo\":\"upload/" + String.format("%032x", 200 + i) + ".jpg\"}");
            rows.add(e);
        }
        when(audit.selectByTarget(eq("ROUTE_SESSION"), eq(id))).thenReturn(rows);
        return id;
    }

    @Test
    void 关闭参数_缺省空白一个多个与乱填() {
        run.setStatus(0);   // 未走完:没关闭 → 走完全程;关闭 → 不参加抽奖
        String[][] cases = {
                {null, "走完全程"}, {"", "走完全程"}, {"  ", "走完全程"},
                {String.valueOf(TOPIC), "不参加抽奖"},
                {String.valueOf(OTHER_TOPIC), "走完全程"},
                {" 123 , " + OTHER_TOPIC + "，" + TOPIC + " ", "不参加抽奖"},
                {OTHER_TOPIC + " ,， 77", "走完全程"},
                {"abc, -" + TOPIC + ", 0, 1.5, " + TOPIC + "x, 99999999999999999999", "走完全程"},
                {"abc,,  " + TOPIC + " ,", "不参加抽奖"},
        };
        for (String[] c : cases) {
            closedTopics(c[0]);
            AjaxResult r = app.issueTreeGift(PLAYER, SESSION);
            assertFalse(r.isSuccess());
            assertTrue(String.valueOf(r.get("msg")).contains(c[1]), c[0] + " → " + r.get("msg"));
        }
        verify(audit, never()).insertBusinessAuditEvent(any());
    }

    @Test
    void 关闭主题_没登记过的人一律拒绝且不落行() {
        closedTopics(String.valueOf(TOPIC));
        for (boolean finished : new boolean[]{false, true}) {
            run.setStatus(finished ? TopicRouteSession.STATUS_COMPLETED : 0);
            AjaxResult r = app.issueTreeGift(PLAYER, SESSION);   // 0 棵
            assertEquals("这条路线不参加抽奖", r.get("msg"));
        }
        lightAllFive();
        for (boolean finished : new boolean[]{false, true}) {
            run.setStatus(finished ? TopicRouteSession.STATUS_COMPLETED : 0);
            AjaxResult r = app.issueTreeGift(PLAYER, SESSION);   // 5 棵
            assertFalse(r.isSuccess());
            assertEquals("这条路线不参加抽奖", r.get("msg"));
        }
        assertEquals(0, countEntries());
        verify(audit, never()).insertBusinessAuditEvent(argThat(e -> ("xmastree-gift-" + PLAYER).equals(e.getRequestId())));
    }

    @Test
    void 关闭主题_已登记过的人照旧拿回第一张码() {
        lightAllFive();
        AjaxResult before = app.issueTreeGift(PLAYER, SESSION);
        String first = (String) data(before).get("code");
        assertNotNull(first);

        closedTopics(TOPIC + "，" + OTHER_TOPIC);
        // 同一局
        AjaxResult same = app.issueTreeGift(PLAYER, SESSION);
        assertEquals(before, same);
        // 同主题另一局
        long again = otherRun(TOPIC, 5, true);
        AjaxResult sameTopic = app.issueTreeGift(PLAYER, again);
        assertTrue(sameTopic.isSuccess());
        assertEquals(Boolean.TRUE, data(sameTopic).get("alreadyEntered"));
        assertEquals(first, data(sameTopic).get("code"));
        assertEquals(1, countEntries());
    }

    @Test
    void 关闭主题_登记在未关闭主题上_换玩关闭主题照旧() {
        lightAllFive();
        String first = (String) data(app.issueTreeGift(PLAYER, SESSION)).get("code");
        long listed = otherRun(OTHER_TOPIC, 5, true);
        AjaxResult open = app.issueTreeGift(PLAYER, listed);   // 参数未设
        closedTopics(String.valueOf(OTHER_TOPIC));
        AjaxResult closed = app.issueTreeGift(PLAYER, listed);
        assertEquals(open, closed);
        assertEquals(Boolean.TRUE, data(closed).get("alreadyEntered"));
        assertEquals(first, data(closed).get("code"));
        // 未走完 / 树不够:照旧的提示
        otherRun(OTHER_TOPIC, 3, true);
        assertEquals("还差 2 棵圣诞树", app.issueTreeGift(PLAYER, listed).get("msg"));
        otherRun(OTHER_TOPIC, 5, false);
        assertEquals("走完全程后才能参加千元抽奖", app.issueTreeGift(PLAYER, listed).get("msg"));
        assertEquals(1, countEntries());
        assertTrue(app.verify(STAFF, first).isSuccess());
    }

    @Test
    void 未列出的主题_与不设参数完全一样() {
        lightAllFive();
        closedTopics(String.valueOf(OTHER_TOPIC));
        AjaxResult with = app.issueTreeGift(PLAYER, SESSION);
        assertTrue(with.isSuccess());
        assertEquals(1, countEntries());
        ReflectionTestUtils.setField(app, "configService", null);
        assertEquals(with, app.issueTreeGift(PLAYER, SESSION));
    }

    @Test
    void 读参数出错_不落新登记_回稍后再试() {
        lightAllFive();
        com.chengyinhub.system.service.ISysConfigService config = mock(com.chengyinhub.system.service.ISysConfigService.class);
        when(config.selectConfigByKey(anyString())).thenThrow(new IllegalStateException("down"));
        ReflectionTestUtils.setField(app, "configService", config);
        AjaxResult r = app.issueTreeGift(PLAYER, SESSION);
        assertFalse(r.isSuccess());
        assertEquals("抽奖登记暂时没成功，请稍后再试", r.get("msg"));
        assertEquals(0, countEntries());
        verify(audit, never()).insertBusinessAuditEvent(argThat(e -> ("xmastree-gift-" + PLAYER).equals(e.getRequestId())));
    }

    @Test
    void 关闭主题_已有码照常核验与核销() {
        lightAllFive();
        String gift = (String) data(app.issueTreeGift(PLAYER, SESSION)).get("code");
        String card = (String) data(app.issue(PLAYER, SESSION)).get("code");
        closedTopics(String.valueOf(TOPIC));
        assertTrue(app.issue(PLAYER, SESSION).isSuccess());
        assertEquals(card, data(app.issue(PLAYER, SESSION)).get("code"));
        AjaxResult check = app.verify(STAFF, gift);
        assertTrue(check.isSuccess());
        assertEquals("SH_TREE_GIFT", data(check).get("gift"));
        when(audit.selectByDomainActionRequestForUpdate(anyString(), anyLong(), anyString(), anyString()))
                .thenAnswer(c -> stored.stream().filter(e -> e.getRequestId().equals(c.getArgument(3))).findFirst().orElse(null));
        assertTrue(app.redeem(STAFF, gift).isSuccess());
        assertTrue(app.redeem(STAFF, card).isSuccess());
        assertEquals(Boolean.TRUE, data(app.verify(STAFF, gift)).get("redeemed"));
    }
}
