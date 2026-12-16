package com.chengyinhub.web.service.verify;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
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
    private static final long PLAYER = 8001L, OTHER = 9002L, SESSION = 5151L, TOPIC = 9920001L;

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
        when(topics.selectCmsTopicById(TOPIC)).thenReturn(topic);
        stored.clear();
        when(audit.selectByTarget(eq("ROUTE_SESSION"), eq(SESSION))).thenAnswer(c -> new ArrayList<>(stored));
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
        when(vision.review(eq(PLAYER), eq("https://oss/wrong.jpg"), anyString()))
                .thenReturn(PhotoCheckVisionResult.concluded(false, 20, "画面中没有圣诞树"));
        AjaxResult wrong = app.verifyTree(PLAYER, SESSION, 1, "https://oss/wrong.jpg");
        assertTrue(wrong.isSuccess());
        assertEquals(Boolean.FALSE, data(wrong).get("pass"));
        assertEquals(0, data(wrong).get("found"));

        // 3. 未集齐时拒绝发千元礼品码
        AjaxResult blocked = app.issueTreeGift(PLAYER, SESSION);
        assertFalse(blocked.isSuccess());
        assertTrue(String.valueOf(blocked.get("msg")).contains("还差 5 棵"));

        // 4. 5 棵全部拍对（重复提交幂等）
        when(vision.review(eq(PLAYER), startsWith("https://oss/ok-"), anyString()))
                .thenReturn(PhotoCheckVisionResult.concluded(true, 95, "特征吻合"));
        for (int i = 1; i <= 5; i++) {
            AjaxResult ok = app.verifyTree(PLAYER, SESSION, i, "https://oss/ok-" + i + ".jpg");
            assertTrue(ok.isSuccess());
            assertEquals(Boolean.TRUE, data(ok).get("pass"));
            assertEquals(i, data(ok).get("found"));
        }
        // 重复提交第 1 棵仍为 5/5
        AjaxResult dup = app.verifyTree(PLAYER, SESSION, 1, "https://oss/ok-1b.jpg");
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
        when(vision.review(eq(PLAYER), eq("https://oss/auto-3.jpg"), contains("TREE_3")))
                .thenReturn(PhotoCheckVisionResult.concluded(true, 92, "TREE_3 经典深绿小鼓圣诞树"));
        AjaxResult ok = app.verifyTree(PLAYER, SESSION, null, "https://oss/auto-3.jpg");
        assertTrue(ok.isSuccess());
        assertEquals(Boolean.TRUE, data(ok).get("pass"));
        assertEquals(3, data(ok).get("treeIndex"));
        assertEquals(1, data(ok).get("found"));
    }

    @Test
    void 非本人或未登录不可查询或核验() {
        assertFalse(app.trees(0L, SESSION).isSuccess());
        assertFalse(app.trees(OTHER, SESSION).isSuccess());
        assertFalse(app.verifyTree(OTHER, SESSION, 1, "https://oss/ok.jpg").isSuccess());
        assertFalse(app.issueTreeGift(OTHER, SESSION).isSuccess());
    }
}
