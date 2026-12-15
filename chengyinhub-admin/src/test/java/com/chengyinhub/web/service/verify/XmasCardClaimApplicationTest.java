package com.chengyinhub.web.service.verify;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.access.merchant.MerchantRoleCode;
import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiXmasCardController;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 圣诞卡领取码:签发幂等、签名防伪、只读核验、一局一次领取、商家权限门。全部 mock,不连库。 */
class XmasCardClaimApplicationTest {
    private static final String SECRET = "xmas-card-fixture-signing-value";
    private static final long PLAYER = 7001L, STAFF = 1001L, SESSION = 4242L, TOPIC = 9920001L;

    private TopicRouteSessionMapper routes;
    private CmsTopicMapper topics;
    private IMerchantAccessService access;
    private BusinessAuditEventMapper audit;
    private XmasCardClaimApplication app;
    private TopicRouteSession run;
    private CmsTopic topic;
    private final List<BusinessAuditEvent> stored = new ArrayList<>();

    @BeforeEach
    void setup() {
        routes = mock(TopicRouteSessionMapper.class);
        topics = mock(CmsTopicMapper.class);
        access = mock(IMerchantAccessService.class);
        audit = mock(BusinessAuditEventMapper.class);
        app = new XmasCardClaimApplication(routes, topics, access, audit, SECRET, "");
        run = new TopicRouteSession();
        run.setId(SESSION); run.setMemberId(PLAYER); run.setTopicId(TOPIC); run.setActivityId(0L);
        run.setStatus(TopicRouteSession.STATUS_COMPLETED);
        run.setCompletedAt(new Date(1765036800000L));   // 2025-12-07 00:00 +08:00
        topic = new CmsTopic();
        topic.setId(TOPIC);
        topic.setName("圣诞寻树 · 上海 · 南京西路 · 大树一条线");
        topic.setLookJson("{\"style\":\"STARDUST\",\"palette\":\"XMAS\"}");
        when(routes.selectAccessibleById(SESSION, PLAYER)).thenReturn(run);
        when(routes.selectById(SESSION)).thenReturn(run);
        when(topics.selectCmsTopicById(TOPIC)).thenReturn(topic);
        when(access.require(STAFF, MerchantPermission.VERIFY))
                .thenReturn(new MerchantAccessContext(STAFF, 11L, 9001L, MerchantRoleCode.MERCHANT_CHECKIN));
        stored.clear();
        when(audit.selectByTarget(eq("ROUTE_SESSION"), anyLong())).thenAnswer(c -> new ArrayList<>(stored));
        when(audit.selectByDomainActionRequestForUpdate(anyString(), anyLong(), anyString(), anyString()))
                .thenAnswer(c -> stored.stream().filter(e -> e.getRequestId().equals(c.getArgument(3))).findFirst().orElse(null));
        when(audit.insertBusinessAuditEvent(any())).thenAnswer(c -> {
            BusinessAuditEvent e = c.getArgument(0);
            if (stored.stream().anyMatch(s -> s.getRequestId().equals(e.getRequestId()))) throw new DuplicateKeyException("uk_business_audit_request");
            stored.add(e);
            return 1;
        });
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(AjaxResult r) { return (Map<String, Object>) r.get("data"); }

    private String issued() {
        AjaxResult r = app.issue(PLAYER, SESSION);
        assertTrue(r.isSuccess(), String.valueOf(r));
        return (String) data(r).get("code");
    }

    @Test
    void 签发_同一局恒得同一个码_且能解回局号() {
        String first = issued();
        assertEquals(first, issued(), "重发必须幂等");
        assertTrue(first.matches("[A-HJ-NP-Z2-9]{1,4}(-[A-HJ-NP-Z2-9]{4})+"), first);
        assertEquals(SESSION, XmasCardClaimCode.sessionIdOf(first));
        assertEquals(SESSION, XmasCardClaimCode.sessionIdOf(first.toLowerCase().replace("-", " ")), "大小写/空格不敏感");
        Map<String, Object> d = data(app.issue(PLAYER, SESSION));
        assertEquals(TOPIC, d.get("topicId"));
        assertEquals("上海", d.get("city"));
        assertEquals("南京西路 · 大树一条线", d.get("route"));
        assertEquals("2025-12-07", d.get("completedDate"));
        assertEquals(false, d.get("redeemed"));
    }

    @Test
    void 签发_没走完_不是本人_不是圣诞主题_都不给码() {
        run.setStatus(TopicRouteSession.STATUS_RUNNING);
        assertFalse(app.issue(PLAYER, SESSION).isSuccess(), "没通关不给");
        run.setStatus(TopicRouteSession.STATUS_ENDED);
        assertFalse(app.issue(PLAYER, SESSION).isSuccess(), "中途结束不给");
        run.setStatus(TopicRouteSession.STATUS_COMPLETED);
        assertFalse(app.issue(8888L, SESSION).isSuccess(), "别人的局查不到");
        assertFalse(app.issue(0L, SESSION).isSuccess(), "未登录");
        assertFalse(app.issue(PLAYER, null).isSuccess());
        topic.setLookJson("{\"style\":\"PAPER\",\"palette\":\"RED\"}");
        assertTrue(app.issue(PLAYER, SESSION).isSuccess(), "圣诞颂歌路线由主题 ID 识别，不依赖配色");
        long plainTopic = TOPIC + 1;
        topic.setId(plainTopic);
        run.setTopicId(plainTopic);
        when(topics.selectCmsTopicById(plainTopic)).thenReturn(topic);
        assertFalse(app.issue(PLAYER, SESSION).isSuccess(), "普通主题没有圣诞卡");
        topic.setCreateBy(XmasCardClaimApplication.SEED_MARK);
        assertTrue(app.issue(PLAYER, SESSION).isSuccess(), "looks 线接通前按种子标记认");
    }

    @Test
    void 核验_只读_回主题路线日期与是否已领_不回玩家身份() {
        String code = issued();
        AjaxResult r = app.verify(STAFF, code);
        assertTrue(r.isSuccess(), String.valueOf(r));
        Map<String, Object> d = data(r);
        assertEquals(false, d.get("redeemed"));
        assertEquals("南京西路 · 大树一条线", d.get("route"));
        assertFalse(d.containsKey("memberId"), "不回玩家身份");
        verify(audit, never()).insertBusinessAuditEvent(any());
    }

    @Test
    void 核验_伪造签名_改局号_乱码_一律无效() {
        String code = issued();
        char last = code.charAt(code.length() - 1);
        String tampered = code.substring(0, code.length() - 1) + (last == 'A' ? 'B' : 'A');
        assertFalse(app.verify(STAFF, tampered).isSuccess(), "签名错一位就无效");
        String otherSession = XmasCardClaimCode.issue(SESSION + 1, PLAYER, TOPIC, SECRET);
        when(routes.selectById(SESSION + 1)).thenReturn(null);
        assertFalse(app.verify(STAFF, otherSession).isSuccess(), "局不存在");
        String wrongKey = XmasCardClaimCode.issue(SESSION, PLAYER, TOPIC, "another-secret");
        assertFalse(app.verify(STAFF, wrongKey).isSuccess(), "别的密钥签的不算");
        assertFalse(app.verify(STAFF, "HELLO").isSuccess());
        assertFalse(app.verify(STAFF, "").isSuccess());
        assertFalse(app.verify(STAFF, null).isSuccess());
        assertFalse(app.verify(STAFF, "0O1I-ABCD-EFGH").isSuccess(), "易混字母不在字母表里");
    }

    @Test
    void 领取_一局一次_第二次明说已领并回原时间() {
        String code = issued();
        AjaxResult first = app.redeem(STAFF, code);
        assertTrue(first.isSuccess(), String.valueOf(first));
        assertEquals(true, data(first).get("redeemed"));
        ArgumentCaptor<BusinessAuditEvent> row = ArgumentCaptor.forClass(BusinessAuditEvent.class);
        verify(audit).insertBusinessAuditEvent(row.capture());
        BusinessAuditEvent e = row.getValue();
        assertEquals("XMAS_CARD", e.getDomainType());
        assertEquals(SESSION, e.getDomainId());
        assertEquals("XMAS_CARD_REDEEM", e.getAction());
        assertEquals("xmascard-redeem-" + SESSION, e.getRequestId());
        assertEquals(PLAYER, e.getRelationId());
        assertEquals(9001L, e.getOwnerMemberId());
        assertEquals(STAFF, e.getActorMemberId());
        assertTrue(e.getRequestId().length() <= 64);
        assertTrue(e.getDomainType().length() <= 16);

        AjaxResult second = app.redeem(STAFF, code);
        assertFalse(second.isSuccess(), "第二次不能再领");
        assertEquals(true, data(second).get("alreadyRedeemed"));
        assertNotNull(data(second).get("redeemedAt"));
        verify(audit, times(1)).insertBusinessAuditEvent(any());
        assertEquals(true, data(app.verify(STAFF, code)).get("redeemed"), "核验看得到已领");
        assertEquals(true, data(app.issue(PLAYER, SESSION)).get("redeemed"), "玩家重开卡也看得到已领");
    }

    @Test
    void 领取_并发后到者被唯一键挡下_按已领处理() {
        String code = issued();
        BusinessAuditEvent winner = new BusinessAuditEvent();
        winner.setRequestId("xmascard-redeem-" + SESSION); winner.setDomainType("XMAS_CARD");
        winner.setDomainId(SESSION); winner.setAction("XMAS_CARD_REDEEM"); winner.setCreateTime(new Date());
        // 先读时还没有,插入时撞唯一键(另一个店员先提交了)
        when(audit.selectByDomainActionRequestForUpdate(anyString(), anyLong(), anyString(), anyString()))
                .thenReturn(null).thenReturn(winner);
        when(audit.insertBusinessAuditEvent(any())).thenThrow(new DuplicateKeyException("uk_business_audit_request"));
        AjaxResult r = app.redeem(STAFF, code);
        assertFalse(r.isSuccess());
        assertEquals(true, data(r).get("alreadyRedeemed"));
    }

    @Test
    void 领取与核验_没有商家核销权限直接拒绝_不碰任何数据() {
        String code = issued();
        when(access.require(5555L, MerchantPermission.VERIFY)).thenThrow(new ServiceException("无核销权限"));
        assertThrows(ServiceException.class, () -> app.redeem(5555L, code));
        assertThrows(ServiceException.class, () -> app.verify(5555L, code));
        assertFalse(app.redeem(0L, code).isSuccess(), "未登录");
        verify(audit, never()).insertBusinessAuditEvent(any());
    }

    @Test
    void 领取_配置了门店名单时_名单外商家不能领() {
        app = new XmasCardClaimApplication(routes, topics, access, audit, SECRET, " 12, 13 ");
        String code = issued();
        assertFalse(app.redeem(STAFF, code).isSuccess(), "商家 11 不在名单 12,13 里");
        assertFalse(app.verify(STAFF, code).isSuccess());
        verify(audit, never()).insertBusinessAuditEvent(any());
        app = new XmasCardClaimApplication(routes, topics, access, audit, SECRET, "11");
        assertTrue(app.redeem(STAFF, code).isSuccess());
    }

    @Test
    void 控制器_身份只取登录态() {
        ApiXmasCardController anonymous = new ApiXmasCardController() {
            @Override public Long getAppUserId() { throw new ServiceException("未登录"); }
        };
        ReflectionTestUtils.setField(anonymous, "xmasCardClaimApplication", app);
        assertFalse(anonymous.claimCode(SESSION).isSuccess());
        assertFalse(anonymous.redeem(issued()).isSuccess());
        ApiXmasCardController player = new ApiXmasCardController() {
            @Override public Long getAppUserId() { return PLAYER; }
        };
        ReflectionTestUtils.setField(player, "xmasCardClaimApplication", app);
        assertEquals(issued(), data(player.claimCode(SESSION)).get("code"));
    }

    /* ---------- 全国的圣诞树(2026-12-13) ---------- */
    private com.chengyinhub.business.mapper.CmsTopicNodeMapper nodes() {
        com.chengyinhub.business.mapper.CmsTopicNodeMapper nodes = mock(com.chengyinhub.business.mapper.CmsTopicNodeMapper.class);
        com.chengyinhub.business.domain.CmsTopicNode tree = new com.chengyinhub.business.domain.CmsTopicNode();
        tree.setId(TOPIC + 20); tree.setTopicId(TOPIC);
        com.chengyinhub.business.domain.CmsTopicNode foreign = new com.chengyinhub.business.domain.CmsTopicNode();
        foreign.setId(555L); foreign.setTopicId(1L);
        when(nodes.selectCmsTopicNodeById(TOPIC + 20)).thenReturn(tree);
        when(nodes.selectCmsTopicNodeById(555L)).thenReturn(foreign);
        ReflectionTestUtils.setField(app, "nodeMapper", nodes);
        when(audit.countXmasTreesLit()).thenReturn(new java.util.HashMap<>(Map.of("total", 3L, "today", 1L)));
        when(audit.countXmasTreesLitByCity()).thenReturn(List.of(new java.util.HashMap<>(Map.of("cityCode", "310100", "lit", 3L))));
        when(audit.countXmasEndings()).thenReturn(List.of(new java.util.HashMap<>(Map.of("ending", "FUTURE", "n", 2L)), new java.util.HashMap<>(Map.of("ending", "PAST", "n", 1L))));
        return nodes;
    }

    @Test
    void lightTreeRecordsOncePerRunAndNodeAndReturnsPulse() {
        nodes();
        AjaxResult first = app.lightTree(PLAYER, SESSION, TOPIC + 20);
        assertEquals(200, first.get("code"));
        assertEquals(3L, data(first).get("trees"));
        assertEquals(2L, data(first).get("future"));
        assertEquals(200, app.lightTree(PLAYER, SESSION, TOPIC + 20).get("code"));   // 重进页面:不重复记,不报错
        assertEquals(1, stored.stream().filter(e -> "XMAS_TREE".equals(e.getDomainType())).count());
        BusinessAuditEvent lit = stored.get(0);
        assertEquals(SESSION, lit.getDomainId());
        assertEquals(TOPIC, lit.getRelationId());
        assertEquals(Long.valueOf(TOPIC + 20), lit.getTargetId());
    }

    @Test
    void lightTreeRefusesOtherRoutesNodesAndStrangersRuns() {
        nodes();
        assertEquals(500, app.lightTree(PLAYER, SESSION, 555L).get("code"));
        assertEquals(500, app.lightTree(8888L, SESSION, TOPIC + 20).get("code"));
        assertEquals(500, app.lightTree(0L, SESSION, TOPIC + 20).get("code"));
        assertTrue(stored.isEmpty());
    }

    @Test
    void endingAcceptsOnlyFutureOrPastOncePerRun() {
        nodes();
        assertEquals(500, app.recordEnding(PLAYER, SESSION, "maybe").get("code"));
        assertEquals(200, app.recordEnding(PLAYER, SESSION, "future").get("code"));
        assertEquals(200, app.recordEnding(PLAYER, SESSION, "past").get("code"));
        List<BusinessAuditEvent> endings = new ArrayList<>();
        stored.stream().filter(e -> "XMAS_ENDING".equals(e.getDomainType())).forEach(endings::add);
        assertEquals(1, endings.size());
        assertEquals("FUTURE", endings.get(0).getTargetType());
    }

    @Test
    void wishPassesContentSecurityAndReturnsAnotherCitysWish() {
        nodes();
        topic.setCityCode("310100");
        com.chengyinhub.business.service.IWxContentSecurityService sec = mock(com.chengyinhub.business.service.IWxContentSecurityService.class);
        ReflectionTestUtils.setField(app, "contentSecurity", sec);
        BusinessAuditEvent hk = new BusinessAuditEvent();
        hk.setTargetId(810000L); hk.setAfterJson("{\"text\":\"维港这边也亮了\"}");
        BusinessAuditEvent sh = new BusinessAuditEvent();
        sh.setTargetId(310100L); sh.setAfterJson("{\"text\":\"同城的一句\"}");
        when(audit.selectRecentXmasWishes(PLAYER)).thenReturn(List.of(sh, hk));
        AjaxResult ok = app.leaveWish(PLAYER, SESSION, "  圣诞快乐\n万斯  ");
        assertEquals(200, ok.get("code"));
        @SuppressWarnings("unchecked") Map<String, Object> got = (Map<String, Object>) data(ok).get("received");
        assertEquals("维港这边也亮了", got.get("text"));
        assertEquals("810000", got.get("cityCode"));
        BusinessAuditEvent saved = stored.stream().filter(e -> "XMAS_WISH".equals(e.getDomainType())).findFirst().orElseThrow();
        assertTrue(saved.getAfterJson().contains("圣诞快乐 万斯"));
        assertEquals(Long.valueOf(310100L), saved.getTargetId());

        when(sec.checkText(eq("违规的话"), any())).thenReturn("内容不合规");
        assertEquals("内容不合规", app.leaveWish(PLAYER, SESSION, "违规的话").get("msg"));
        assertEquals(500, app.leaveWish(PLAYER, SESSION, "   ").get("code"));
        assertEquals(500, app.leaveWish(PLAYER, SESSION, "一".repeat(41)).get("code"));
    }

    @Test
    void wishWithNobodyElseYetReturnsNoReceivedWish() {
        nodes();
        when(audit.selectRecentXmasWishes(PLAYER)).thenReturn(List.of());
        AjaxResult ok = app.leaveWish(PLAYER, SESSION, "第一句");
        assertEquals(200, ok.get("code"));
        assertNull(data(ok).get("received"));
    }

    /* ---------- 边走边拾 + 留一句(2026-12-14) ---------- */
    private void itemsWiring() {
        nodes();
        when(audit.selectByTarget(eq("XMAS_ITEM"), anyLong())).thenAnswer(c -> {
            List<BusinessAuditEvent> out = new ArrayList<>();
            stored.stream().filter(e -> "XMAS_ITEM".equals(e.getTargetType()) && e.getTargetId().equals(c.getArgument(1))).forEach(out::add);
            return out;
        });
        when(audit.selectByDomainActionRequest(anyString(), anyLong(), anyString(), anyString()))
                .thenAnswer(c -> stored.stream().filter(e -> e.getDomainType().equals(c.getArgument(0)) && e.getDomainId().equals(c.getArgument(1))
                        && e.getRequestId().equals(c.getArgument(3))).findFirst().orElse(null));
    }

    @Test
    void itemsPlanIsStoredOnceAndSameOnResume() {
        itemsWiring();
        run.setStatus(TopicRouteSession.STATUS_RUNNING);
        AjaxResult first = app.items(PLAYER, SESSION);
        assertEquals(200, first.get("code"));
        Object plan = data(first).get("plan");
        assertEquals(1, stored.stream().filter(e -> "XMAS_ITEM_PLAN".equals(e.getAction())).count());
        AjaxResult again = app.items(PLAYER, SESSION);
        assertEquals(String.valueOf(plan), String.valueOf(data(again).get("plan")));
        assertEquals(1, stored.stream().filter(e -> "XMAS_ITEM_PLAN".equals(e.getAction())).count());
        assertEquals(6, ((List<?>) data(first).get("items")).size());
        assertEquals(6, data(first).get("left"));
    }

    @Test
    void itemsRefuseStrangersRun() {
        itemsWiring();
        assertEquals(500, app.items(8888L, SESSION).get("code"));
        assertEquals(500, app.itemEvent(8888L, SESSION, "tile", "found", "").get("code"));
        assertTrue(stored.isEmpty());
    }

    @Test
    @SuppressWarnings("unchecked")
    void droppedItemStillCountsAsFoundAndKeyCannotBeDropped() {
        itemsWiring();
        run.setStatus(TopicRouteSession.STATUS_RUNNING);
        app.items(PLAYER, SESSION);   // 先有排程
        assertEquals(200, app.itemEvent(PLAYER, SESSION, "candle", "found", "南京西路").get("code"));
        AjaxResult drop = app.itemEvent(PLAYER, SESSION, "tile", "drop", "愚园路");
        assertEquals(200, drop.get("code"));
        assertEquals(List.of("candle"), data(drop).get("bag"));
        assertEquals(List.of("tile"), data(drop).get("dropped"));
        assertEquals(4, data(drop).get("left"));
        assertEquals(200, app.itemEvent(PLAYER, SESSION, "candle", "found", "别处").get("code"));   // 重复:不改第一次的地点
        List<Map<String, Object>> found = (List<Map<String, Object>>) data(app.items(PLAYER, SESSION)).get("found");
        assertEquals("tile", found.get(0).get("id"));
        assertEquals("南京西路", found.get(1).get("place"));
        assertEquals("库房钥匙不能丢", app.itemEvent(PLAYER, SESSION, "key", "drop", "").get("msg"));
        assertEquals(500, app.itemEvent(PLAYER, SESSION, "sword", "found", "").get("code"));
        assertEquals(500, app.itemEvent(PLAYER, SESSION, "tile", "steal", "").get("code"));
    }

    @Test
    void onlyOpenIsAcceptedWithAKeyOnAFinishedRun() {
        itemsWiring();
        run.setStatus(TopicRouteSession.STATUS_RUNNING);
        app.items(PLAYER, SESSION);   // 开局时排程已存
        run.setStatus(TopicRouteSession.STATUS_COMPLETED);
        AjaxResult before = app.items(PLAYER, SESSION);
        assertEquals(Boolean.FALSE, data(before).get("key"));
        assertFalse(data(before).containsKey("keyEnd"));
        assertEquals("这一局还没有拾到库房钥匙", app.itemEvent(PLAYER, SESSION, "key", "open", "").get("msg"));
        run.setStatus(TopicRouteSession.STATUS_RUNNING);   // 拾得只在局内记
        assertEquals(200, app.itemEvent(PLAYER, SESSION, "key", "found", "常德路").get("code"));
        assertEquals("走完全程才能打开库房的门", app.itemEvent(PLAYER, SESSION, "key", "open", "").get("msg"));
        run.setStatus(TopicRouteSession.STATUS_COMPLETED);
        assertFalse(app.itemEvent(PLAYER, SESSION, "key", "pass", "").isSuccess());
        assertEquals(0, stored.stream().filter(e -> "XMAS_ITEM_DOOR".equals(e.getAction())).count());
        AjaxResult open = app.itemEvent(PLAYER, SESSION, "key", "open", "");
        assertEquals(200, open.get("code"));
        assertEquals("open", data(open).get("door"));
        assertFalse(data(open).containsKey("keyEnd"));
        assertEquals("open", data(app.itemEvent(PLAYER, SESSION, "key", "open", "")).get("door"));
        assertEquals("open", data(app.items(PLAYER, SESSION)).get("door"));
        assertEquals(1, stored.stream().filter(e -> "XMAS_ITEM_DOOR".equals(e.getAction())).count());
        assertEquals(500, app.itemEvent(PLAYER, SESSION, "tile", "open", "").get("code"));   // 只有钥匙能开门
        assertEquals(500, app.itemEvent(8888L, SESSION, "key", "open", "").get("code"));     // 别人的局
    }

    @Test
    void legacyPassIsReadOnlyAndDoesNotReturnAnEnding() {
        itemsWiring();
        run.setStatus(TopicRouteSession.STATUS_RUNNING);
        app.items(PLAYER, SESSION);
        assertTrue(app.itemEvent(PLAYER, SESSION, "key", "found", "").isSuccess());
        run.setStatus(TopicRouteSession.STATUS_COMPLETED);
        BusinessAuditEvent old = new BusinessAuditEvent();
        old.setDomainType("XMAS_ITEM");
        old.setDomainId(SESSION);
        old.setTargetType("XMAS_ITEM");
        old.setTargetId(SESSION);
        old.setAction("XMAS_ITEM_DOOR");
        old.setRequestId("xmasitem-door");
        old.setAfterJson("{\"item\":\"key\",\"door\":\"pass\"}");
        stored.add(old);
        Map<String, Object> resumed = data(app.items(PLAYER, SESSION));
        assertEquals("pass", resumed.get("door"));
        assertFalse(resumed.containsKey("keyEnd"));
        assertEquals("pass", data(app.itemEvent(PLAYER, SESSION, "key", "open", "")).get("door"));
        assertEquals(1, stored.stream().filter(e -> "XMAS_ITEM_DOOR".equals(e.getAction())).count());
    }

    @Test
    void messageToStrangerThatFailsTextCheckStaysPrivate() {
        itemsWiring();
        com.chengyinhub.business.service.IWxContentSecurityService sec = mock(com.chengyinhub.business.service.IWxContentSecurityService.class);
        ReflectionTestUtils.setField(app, "contentSecurity", sec);
        when(sec.checkText(eq("不太好的话"), any())).thenReturn("内容不合规");
        when(audit.selectRecentXmasWishes(PLAYER)).thenReturn(List.of());
        AjaxResult r = app.leaveWish(PLAYER, SESSION, "不太好的话", "other", null);
        assertEquals(200, r.get("code"));
        assertEquals(false, data(r).get("public"));
        assertTrue(stored.get(stored.size() - 1).getAfterJson().contains("\"public\":false"));
        assertEquals("这一局已经在树下留过一句了", app.leaveWish(PLAYER, SESSION, "再来一句", "other", null).get("msg"));
    }

    @Test
    void busyContentCheckIsAnErrorNotSilentlyPrivate() {
        itemsWiring();
        com.chengyinhub.business.service.IWxContentSecurityService sec = mock(com.chengyinhub.business.service.IWxContentSecurityService.class);
        ReflectionTestUtils.setField(app, "contentSecurity", sec);
        when(sec.checkText(anyString(), any())).thenReturn(com.chengyinhub.business.service.IWxContentSecurityService.MSG_BUSY);
        assertEquals(500, app.leaveWish(PLAYER, SESSION, "圣诞快乐", "other", null).get("code"));
        assertTrue(stored.stream().noneMatch(e -> "XMAS_WISH".equals(e.getDomainType())));
    }

    @Test
    void photoMustBeOwnUploadAndStrangerPhotoGoesToMediaReview() {
        itemsWiring();
        String url = "https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/0123456789abcdef0123456789abcdef.jpg?Expires=1&Signature=x";
        ReflectionTestUtils.setField(app, "photoOwnerVerifier", (java.util.function.BiConsumer<String, Long>) (u, m) -> {
            if (m != PLAYER) throw new IllegalArgumentException("not owner");
        });
        com.chengyinhub.business.service.impl.AppMediaAssetService media = mock(com.chengyinhub.business.service.impl.AppMediaAssetService.class);
        when(media.stage(PLAYER, "upload/0123456789abcdef0123456789abcdef.jpg")).thenReturn(new java.util.HashMap<>(Map.of("assetId", 77L)));
        ReflectionTestUtils.setField(app, "mediaAssets", media);
        when(audit.selectRecentXmasWishes(PLAYER)).thenReturn(List.of());
        assertEquals("这张照片不是你这一局拍的", app.leaveWish(PLAYER, SESSION, "", "other", "https://evil.example/x.jpg").get("msg"));
        assertEquals(200, app.leaveWish(PLAYER, SESSION, "", "other", url).get("code"));
        assertTrue(stored.get(stored.size() - 1).getAfterJson().contains("\"asset\":77"));
        assertEquals(500, app.leaveWish(PLAYER, SESSION, "", "self", "").get("code"));   // 什么都没写
    }

    @Test
    void wishesListHidesPrivateAndUnapprovedPhotos() {
        itemsWiring();
        com.chengyinhub.business.service.impl.AppMediaAssetService media = mock(com.chengyinhub.business.service.impl.AppMediaAssetService.class);
        when(media.approvedUrl(1L)).thenReturn("https://signed/ok.jpg");
        when(media.approvedUrl(2L)).thenThrow(new ServiceException("媒体尚未审核通过"));
        ReflectionTestUtils.setField(app, "mediaAssets", media);
        BusinessAuditEvent a = new BusinessAuditEvent(); a.setTargetId(110000L); a.setAfterJson("{\"text\":\"北京的一句\",\"public\":true,\"asset\":1}");
        BusinessAuditEvent b = new BusinessAuditEvent(); b.setTargetId(440100L); b.setAfterJson("{\"text\":\"没过审\",\"public\":false}");
        BusinessAuditEvent c = new BusinessAuditEvent(); c.setTargetId(510100L); c.setAfterJson("{\"text\":\"\",\"public\":true,\"asset\":2}");
        BusinessAuditEvent d = new BusinessAuditEvent(); d.setTargetId(440300L); d.setAfterJson("{\"text\":\"旧弹窗的话\"}");
        BusinessAuditEvent mine = new BusinessAuditEvent(); mine.setTargetId(310100L); mine.setActorMemberId(PLAYER); mine.setAfterJson("{\"text\":\"我自己的\",\"public\":true}");
        when(audit.selectRecentXmasWishes(0L)).thenReturn(List.of(mine, a, b, c, d));
        @SuppressWarnings("unchecked") List<Map<String, Object>> list = (List<Map<String, Object>>) data(app.wishes(PLAYER, SESSION)).get("list");
        assertEquals(2, list.size());
        assertEquals("https://signed/ok.jpg", list.get(0).get("photo"));
        assertEquals("旧弹窗的话", list.get(1).get("text"));
        assertFalse(list.get(1).containsKey("photo"));
        assertEquals(500, app.wishes(8888L, SESSION).get("code"));
    }

    @Test
    void noteToSelfOpensNextDecember() {
        itemsWiring();
        AjaxResult r = app.leaveWish(PLAYER, SESSION, "明年也来走一次", "self", null);
        assertEquals(200, r.get("code"));
        BusinessAuditEvent note = stored.get(stored.size() - 1);
        assertEquals("XMAS_NOTE", note.getDomainType());
        assertEquals(Long.valueOf(PLAYER), note.getTargetId());
        when(audit.selectByTarget(eq("XMAS_NOTE"), eq(PLAYER))).thenAnswer(c -> new ArrayList<>(List.of(note)));
        assertEquals(0, ((List<?>) data(app.notes(PLAYER)).get("list")).size());   // 今年还看不到
        note.setCreateTime(new Date(System.currentTimeMillis() - 800L * 24 * 3600 * 1000));
        assertEquals(1, ((List<?>) data(app.notes(PLAYER)).get("list")).size());
        java.util.Calendar cal = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("Asia/Shanghai"));
        cal.setTime(XmasCardClaimApplication.noteVisibleFrom(new Date(1797251622047L)));   // 2026-12-14 留 → 2027-12-01
        assertEquals(2027, cal.get(java.util.Calendar.YEAR));
        assertEquals(java.util.Calendar.DECEMBER, cal.get(java.util.Calendar.MONTH));
        assertEquals(1, cal.get(java.util.Calendar.DAY_OF_MONTH));
    }

    /* ---------- 审查修复(2026-12-14) ---------- */
    @Test
    void itemEventRejectsItemsOutsideThePlanOrAfterTheRun() {
        itemsWiring();
        run.setStatus(TopicRouteSession.STATUS_RUNNING);
        assertEquals("这一局没有这件东西", app.itemEvent(PLAYER, SESSION, "tile", "found", "").get("msg"));   // 还没有排程
        app.items(PLAYER, SESSION);
        assertEquals(200, app.itemEvent(PLAYER, SESSION, "tile", "drop", "").get("code"));
        run.setStatus(TopicRouteSession.STATUS_COMPLETED);
        assertEquals(200, app.itemEvent(PLAYER, SESSION, "candle", "found", "").get("code"));   // 通关后补齐照收
        assertEquals("这一局已经结束了", app.itemEvent(PLAYER, SESSION, "scarf", "drop", "").get("msg"));   // 新的丢下只在局内
        assertEquals(200, app.itemEvent(PLAYER, SESSION, "tile", "drop", "").get("code"));   // 已记过的丢下:幂等
        assertEquals("参数缺失", app.itemEvent(PLAYER, SESSION, "sword", "found", "").get("msg"));   // 目录外的照旧拒
    }

    @Test
    void keyFoundAfterTheLastStopStillOpensTheDoor() {
        itemsWiring();
        run.setStatus(TopicRouteSession.STATUS_RUNNING);
        app.items(PLAYER, SESSION);
        run.setStatus(TopicRouteSession.STATUS_COMPLETED);   // 先走完最后一站,结局前补齐才弹钥匙
        assertEquals(200, app.itemEvent(PLAYER, SESSION, "key", "found", "常德路").get("code"));
        AjaxResult open = app.itemEvent(PLAYER, SESSION, "key", "open", "");
        assertEquals(200, open.get("code"));
        assertEquals("open", data(open).get("door"));
    }

    @Test
    void wishesAreCachedAndPhotosResolvedOnlyForTheListedFew() {
        itemsWiring();
        com.chengyinhub.business.service.impl.AppMediaAssetService media = mock(com.chengyinhub.business.service.impl.AppMediaAssetService.class);
        when(media.approvedUrl(anyLong())).thenReturn("https://signed/p.jpg");
        ReflectionTestUtils.setField(app, "mediaAssets", media);
        List<BusinessAuditEvent> rows = new ArrayList<>();
        for (int i = 0; i < 60; i++) { BusinessAuditEvent e = new BusinessAuditEvent(); e.setActorMemberId(100L + i); e.setAfterJson("{\"text\":\"第" + i + "句\",\"public\":true,\"asset\":" + i + "}"); rows.add(e); }
        when(audit.selectRecentXmasWishes(0L)).thenReturn(rows);
        assertEquals(20, ((List<?>) data(app.wishes(PLAYER, SESSION)).get("list")).size());
        app.wishes(PLAYER, SESSION);
        verify(audit, times(1)).selectRecentXmasWishes(0L);
        verify(media, times(21)).approvedUrl(anyLong());
    }

    @Test
    void photoCheckOutageAsksToRetryAndPrivatePhotoIsNotSentToReview() {
        itemsWiring();
        String url = "https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/0123456789abcdef0123456789abcdef.jpg?Expires=1&Signature=x";
        ReflectionTestUtils.setField(app, "photoOwnerVerifier", (java.util.function.BiConsumer<String, Long>) (u, m) -> { throw new IllegalStateException("oss down"); });
        assertEquals("照片暂时核对不了，稍后再试", app.leaveWish(PLAYER, SESSION, "", "other", url).get("msg"));
        ReflectionTestUtils.setField(app, "photoOwnerVerifier", (java.util.function.BiConsumer<String, Long>) (u, m) -> { });
        com.chengyinhub.business.service.impl.AppMediaAssetService media = mock(com.chengyinhub.business.service.impl.AppMediaAssetService.class);
        ReflectionTestUtils.setField(app, "mediaAssets", media);
        com.chengyinhub.business.service.IWxContentSecurityService sec = mock(com.chengyinhub.business.service.IWxContentSecurityService.class);
        when(sec.checkText(anyString(), any())).thenReturn("内容不合规");
        ReflectionTestUtils.setField(app, "contentSecurity", sec);
        when(audit.selectRecentXmasWishes(anyLong())).thenReturn(List.of());
        assertEquals(200, app.leaveWish(PLAYER, SESSION, "不合规的话", "other", url).get("code"));
        verify(media, never()).stage(anyLong(), anyString());
        assertTrue(stored.get(stored.size() - 1).getAfterJson().contains("\"key\""));
    }

    @Test
    void photoFromAnotherRunIsRefused() {
        itemsWiring();
        String url = "https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/0123456789abcdef0123456789abcdef.jpg";
        ReflectionTestUtils.setField(app, "photoOwnerVerifier", (java.util.function.BiConsumer<String, Long>) (u, m) -> { });
        com.chengyinhub.business.service.IPlayerNodeProgressService progress = mock(com.chengyinhub.business.service.IPlayerNodeProgressService.class);
        com.chengyinhub.business.domain.PlayerNodeProgress other = new com.chengyinhub.business.domain.PlayerNodeProgress();
        other.setPicUrl("https://x/upload/ffffffffffffffffffffffffffffffff.jpg");
        when(progress.selectPlayerNodeProgressList(any())).thenReturn(List.of(other));
        ReflectionTestUtils.setField(app, "progressService", progress);
        assertEquals("这张照片不是你这一局拍的", app.leaveWish(PLAYER, SESSION, "", "self", url).get("msg"));
    }

    @Test
    void concurrentPublicPhotoIsStagedOnce() {
        itemsWiring();
        String url = "https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/0123456789abcdef0123456789abcdef.jpg";
        ReflectionTestUtils.setField(app, "photoOwnerVerifier", (java.util.function.BiConsumer<String, Long>) (u, m) -> { });
        com.chengyinhub.business.service.impl.AppMediaAssetService media = mock(com.chengyinhub.business.service.impl.AppMediaAssetService.class);
        when(media.stage(anyLong(), anyString())).thenReturn(new java.util.HashMap<>(Map.of("assetId", 9L)));
        ReflectionTestUtils.setField(app, "mediaAssets", media);
        BusinessAuditEvent claimed = new BusinessAuditEvent();   // 另一个请求已经占了这一行
        claimed.setDomainType("XMAS_NOTE"); claimed.setDomainId(SESSION); claimed.setRequestId("xmaswish-photo-" + SESSION);
        stored.add(claimed);
        assertEquals("这一局已经在树下留过一句了", app.leaveWish(PLAYER, SESSION, "", "other", url).get("msg"));
        verify(media, never()).stage(anyLong(), anyString());
    }

    @Test
    void noteWrittenInJanuaryOpensThatDecember() {
        java.util.Calendar cal = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("Asia/Shanghai"));
        cal.clear(); cal.set(2027, java.util.Calendar.JANUARY, 3, 12, 0, 0);
        java.util.Calendar open = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("Asia/Shanghai"));
        open.setTime(XmasCardClaimApplication.noteVisibleFrom(cal.getTime()));
        assertEquals(2027, open.get(java.util.Calendar.YEAR));
        assertEquals(java.util.Calendar.DECEMBER, open.get(java.util.Calendar.MONTH));
    }

    @Test
    void carolIdBlockCountsAsXmasEvenWithoutLookOrSeedMark() {
        CmsTopic t = new CmsTopic();
        t.setId(9921501L);
        assertTrue(XmasCardClaimApplication.isXmasTopic(t));
        t.setId(9921502L);
        assertFalse(XmasCardClaimApplication.isXmasTopic(t));
    }

    @Test
    void finishedRunWithoutAPlanGetsNoPlanInsteadOfALateOne() {
        itemsWiring();   // 夹具的局是已通关(1.03 走完的人)
        AjaxResult r = app.items(PLAYER, SESSION);
        assertEquals(200, r.get("code"));
        assertNull(data(r).get("plan"));
        assertTrue(stored.stream().noneMatch(e -> "XMAS_ITEM_PLAN".equals(e.getAction())));
    }
}
