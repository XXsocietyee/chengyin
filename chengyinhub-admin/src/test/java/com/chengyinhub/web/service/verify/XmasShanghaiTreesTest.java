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
    void 拍照核验_拍对点亮_拍错拒绝_5棵集齐才发千元礼品码() {
        // 1. 初始 0/5
        AjaxResult init = app.trees(PLAYER, SESSION);
        assertTrue(init.isSuccess());
        assertEquals(0, data(init).get("found"));
        assertEquals(5, data(init).get("left"));

        // 2. 拍错不落账
        when(vision.review(eq(PLAYER), eq(shot(99)), anyString()))
                .thenReturn(PhotoCheckVisionResult.concluded(false, 20, "画面中没有圣诞树"));
        AjaxResult wrong = app.verifyTree(PLAYER, SESSION, 1, shot(99));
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
            AjaxResult ok = app.verifyTree(PLAYER, SESSION, i, shot(i));
            assertTrue(ok.isSuccess());
            assertEquals(Boolean.TRUE, data(ok).get("pass"));
            assertEquals(i, data(ok).get("found"));
        }
        // 重复提交第 1 棵仍为 5/5
        AjaxResult dup = app.verifyTree(PLAYER, SESSION, 1, shot(11));
        assertTrue(dup.isSuccess());
        assertEquals(5, data(dup).get("found"));

        // 5. 5/5 集齐后签发千元礼品领取码
        AjaxResult gift = app.issueTreeGift(PLAYER, SESSION);
        assertTrue(gift.isSuccess(), String.valueOf(gift));
        assertNotNull(data(gift).get("code"));
        assertEquals(5, data(gift).get("treesFound"));
    }

    @Test
    void 相机自由拍_不传编号也能自动识别并点亮对应圣诞树() {
        when(vision.review(eq(PLAYER), eq(shot(3)), contains("TREE_3")))
                .thenReturn(PhotoCheckVisionResult.concluded(true, 92, "TREE_3 经典深绿小鼓圣诞树"));
        AjaxResult ok = app.verifyTree(PLAYER, SESSION, null, shot(3));
        assertTrue(ok.isSuccess());
        assertEquals(Boolean.TRUE, data(ok).get("pass"));
        assertEquals(3, data(ok).get("treeIndex"));
        assertEquals(1, data(ok).get("found"));
    }

    @Test
    void 非本人或未登录不可查询或核验() {
        assertFalse(app.trees(0L, SESSION).isSuccess());
        assertFalse(app.trees(OTHER, SESSION).isSuccess());
        assertFalse(app.verifyTree(OTHER, SESSION, 1, shot(1)).isSuccess());
        assertFalse(app.issueTreeGift(OTHER, SESSION).isSuccess());
    }

    private void lightAllFive() {
        when(vision.review(eq(PLAYER), anyString(), anyString()))
                .thenReturn(PhotoCheckVisionResult.concluded(true, 95, "特征吻合"));
        for (int i = 1; i <= 5; i++) assertEquals(Boolean.TRUE, data(app.verifyTree(PLAYER, SESSION, i, shot(i))).get("pass"));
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
                "https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/trees-sh/tree-1.png");
        assertFalse(ref.isSuccess());
        assertFalse(app.verifyTree(PLAYER, SESSION, 1, "https://example.com/tree.jpg").isSuccess());
        // 别人的上传
        ReflectionTestUtils.setField(app, "photoOwnerVerifier",
                (java.util.function.BiConsumer<String, Long>) (u, m) -> { throw new IllegalArgumentException("not mine"); });
        assertFalse(app.verifyTree(PLAYER, SESSION, 1, shot(1)).isSuccess());
        ReflectionTestUtils.setField(app, "photoOwnerVerifier", (java.util.function.BiConsumer<String, Long>) (u, m) -> { });
        // 同一张照片换编号再交
        assertEquals(Boolean.TRUE, data(app.verifyTree(PLAYER, SESSION, 1, shot(1))).get("pass"));
        AjaxResult reuse = app.verifyTree(PLAYER, SESSION, 2, shot(1));
        assertEquals(Boolean.FALSE, data(reuse).get("pass"));
        assertEquals(1, data(reuse).get("found"));
        verify(vision, never()).review(eq(PLAYER), contains("example.com"), anyString());
    }

    @Test
    void 别的城市的圣诞颂歌没有5棵树支线() {
        run.setTopicId(9920101L);
        CmsTopic bj = new CmsTopic();
        bj.setId(9920101L);
        bj.setName("圣诞颂歌 · 北京 · 三里屯");
        when(topics.selectCmsTopicById(9920101L)).thenReturn(bj);
        assertFalse(app.trees(PLAYER, SESSION).isSuccess());
        assertFalse(app.verifyTree(PLAYER, SESSION, 1, shot(1)).isSuccess());
        assertFalse(app.issueTreeGift(PLAYER, SESSION).isSuccess());
    }

    @Test
    void 千元礼品每人限一份_第二局集齐也取不到码() {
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
        assertFalse(again.isSuccess());
        assertTrue(String.valueOf(again.get("msg")).contains("每人限领一份"));
        // 就算有人拿到第二局签名的码,核验也不认
        String forged = XmasCardClaimCode.issueTreeGift(second, PLAYER, TOPIC, SECRET);
        assertFalse(app.verify(STAFF, forged).isSuccess());
        assertTrue(app.verify(STAFF, first).isSuccess());
    }
}
