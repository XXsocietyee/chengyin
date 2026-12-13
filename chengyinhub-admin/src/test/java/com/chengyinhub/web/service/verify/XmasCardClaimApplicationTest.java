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

    /* ---------- 玩家自己的话 + 明年的今天(Lane D,2026-12-14) ---------- */
    private com.chengyinhub.business.service.IPlayJourneyStoryService story(List<Map<String, Object>> notes) {
        com.chengyinhub.business.service.IPlayJourneyStoryService story = mock(com.chengyinhub.business.service.IPlayJourneyStoryService.class);
        when(story.notesOf(eq(PLAYER), any())).thenReturn(notes);
        ReflectionTestUtils.setField(app, "storyService", story);
        return story;
    }

    private static Map<String, Object> note(String title, String text) {
        Map<String, Object> n = new java.util.LinkedHashMap<>();
        n.put("title", title); n.put("text", text);
        return n;
    }

    @Test
    void promiseKeepsOncePerRunWithoutCopyingTheTextAndRemindIsSeparate() {
        story(List.of(note("写给小时候的自己", "别怕"), note("给明年的约定", "明年带爸妈来看树")));
        AjaxResult kept = app.keepPromise(PLAYER, SESSION, false);
        assertEquals(200, kept.get("code"));
        assertEquals("2026-12-07", data(kept).get("due"));   // 2025-12-07 走完 → 明年的今天
        assertEquals(false, data(kept).get("remind"));
        assertEquals(200, app.keepPromise(PLAYER, SESSION, false).get("code"));   // 重进收尾页:不重复记
        AjaxResult remind = app.keepPromise(PLAYER, SESSION, true);
        assertEquals(true, data(remind).get("remind"));
        assertEquals(1, stored.stream().filter(e -> "XMAS_PROMISE_KEPT".equals(e.getAction())).count());
        assertEquals(1, stored.stream().filter(e -> "XMAS_REMIND".equals(e.getAction())).count());
        for (BusinessAuditEvent e : stored) {
            assertEquals("XMAS_PROMISE", e.getDomainType());
            assertEquals(SESSION, e.getDomainId());
            assertEquals(Long.valueOf(PLAYER), e.getOwnerMemberId());
            assertFalse(e.getAfterJson().contains("明年带爸妈"), "正文只在留言站结果里,不复制进审计表");
        }
        assertEquals(true, data(app.keepPromise(PLAYER, SESSION, false)).get("remind"));   // 订过之后再进来仍是已订
    }

    @Test
    void promiseRefusesStrangersUnfinishedRunsAndRunsWithoutWords() {
        story(List.of(note("给明年的约定", "明年再来")));
        assertEquals(500, app.keepPromise(0L, SESSION, true).get("code"));
        assertEquals(500, app.keepPromise(8888L, SESSION, true).get("code"));
        run.setStatus(TopicRouteSession.STATUS_COMPLETED + 1);
        assertEquals(500, app.keepPromise(PLAYER, SESSION, true).get("code"));
        run.setStatus(TopicRouteSession.STATUS_COMPLETED);
        story(List.of());
        assertEquals("这一局还没有写下的话", app.keepPromise(PLAYER, SESSION, true).get("msg"));
        assertTrue(stored.isEmpty());
    }

    @Test
    void promisesListsOnlyMyOwnXmasRunsWithTheirNotes() {
        story(List.of(note("给明年的约定", "明年带爸妈来看树")));
        BusinessAuditEvent mine = new BusinessAuditEvent();
        mine.setDomainId(SESSION);
        BusinessAuditEvent foreign = new BusinessAuditEvent();
        foreign.setDomainId(9999L);   // 别人的局:selectAccessibleById 对我返回 null
        when(audit.selectXmasPromises(PLAYER)).thenReturn(List.of(mine, foreign));
        AjaxResult r = app.promises(PLAYER);
        assertEquals(200, r.get("code"));
        @SuppressWarnings("unchecked") List<Map<String, Object>> list = (List<Map<String, Object>>) r.get("data");
        assertEquals(1, list.size());
        assertEquals(SESSION, list.get(0).get("routeSessionId"));
        assertEquals("2025-12-07", list.get(0).get("date"));
        assertEquals("上海", list.get(0).get("city"));
        @SuppressWarnings("unchecked") List<Map<String, Object>> notes = (List<Map<String, Object>>) list.get(0).get("notes");
        assertEquals("明年带爸妈来看树", notes.get(0).get("text"));
        assertEquals(500, app.promises(0L).get("code"));
    }

    @Test
    void remindTaskClaimsOnceThenSendsAndSkipsWhenTemplateMissing() {
        com.chengyinhub.business.service.IWxSubscribeMsgService wx = mock(com.chengyinhub.business.service.IWxSubscribeMsgService.class);
        com.chengyinhub.business.task.XmasPromiseRemindTask task = new com.chengyinhub.business.task.XmasPromiseRemindTask(audit, wx);
        BusinessAuditEvent due = new BusinessAuditEvent();
        due.setDomainType("XMAS_PROMISE"); due.setDomainId(SESSION); due.setOwnerMemberId(PLAYER); due.setRelationId(TOPIC); due.setAction("XMAS_REMIND");
        when(audit.selectDueXmasReminders()).thenReturn(List.of(due));

        when(wx.isXmasPromiseReady()).thenReturn(false);
        task.run();
        verify(audit, never()).selectDueXmasReminders();
        assertTrue(stored.isEmpty(), "没配模板:不领取、不消耗");

        when(wx.isXmasPromiseReady()).thenReturn(true);
        when(wx.notifyXmasPromise(eq(PLAYER), anyString())).thenReturn(true);
        task.run();
        task.run();   // 重跑 / 并发:唯一键挡下,只发一次
        verify(wx, times(1)).notifyXmasPromise(eq(PLAYER), anyString());
        assertEquals(1, stored.stream().filter(e -> "XMAS_REMIND_SENT".equals(e.getAction())).count());
    }
}
