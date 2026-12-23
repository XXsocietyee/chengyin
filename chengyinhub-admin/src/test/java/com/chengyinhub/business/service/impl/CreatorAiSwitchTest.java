package com.chengyinhub.business.service.impl;

import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;

import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.dto.ai.AiChapterOverviewReq;
import com.chengyinhub.business.domain.dto.ai.AiClubDesignReq;
import com.chengyinhub.business.domain.dto.ai.AiMerchantPlanReq;
import com.chengyinhub.business.domain.dto.ai.AiMerchantTaskSuggestReq;
import com.chengyinhub.business.domain.dto.ai.AiNodeGenReq;
import com.chengyinhub.business.domain.dto.ai.AiSafetyPrecheckReq;
import com.chengyinhub.business.domain.dto.ai.AiTemplateFillReq;
import com.chengyinhub.business.domain.dto.ai.AiThemeDraftExecuteReq;
import com.chengyinhub.business.domain.dto.ai.AiThemeDraftPrepareReq;
import com.chengyinhub.business.domain.dto.ai.AiThemeDraftReq;
import com.chengyinhub.business.domain.vo.ai.AiMerchantInsightResp;
import com.chengyinhub.business.domain.vo.ai.AiSafetyPrecheckResp;
import com.chengyinhub.business.domain.vo.ai.AiThemeDraftIntentState;
import com.chengyinhub.business.domain.vo.ai.AiThemeDraftIntentView;
import com.chengyinhub.business.domain.vo.ai.MerchantInsightResp;
import com.chengyinhub.business.mapper.AiMerchantMatchSnapshotMapper;
import com.chengyinhub.business.mapper.AiThemeDraftIntentMapper;
import com.chengyinhub.business.mapper.ApiAiMapper;
import com.chengyinhub.business.mapper.MerchantInsightMapper;
import com.chengyinhub.business.service.IAiCreatorService;
import com.chengyinhub.business.service.IAiTopicPlanService;
import com.chengyinhub.business.service.IRoleService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.ai.AiGatewayService;
import com.chengyinhub.business.service.ai.AiServiceException;
import com.chengyinhub.business.service.ai.AiThemeDraftPlan;
import com.chengyinhub.business.service.ai.AiThemeDraftPlanRejectedException;
import com.chengyinhub.system.service.ISysConfigService;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * feature.flag.creatorAi:读取口径(缺省/空 = 开)、关时每条文本助手路径都不碰模型/额度/候选/写库,
 * 店铺参谋数字保留且隐藏缓存建议、发布预检只跑内容安全、草稿意图原样保留,以及不覆盖的链路不读此键。
 */
class CreatorAiSwitchTest {

    private static final Long MEMBER_ID = 1001L;

    private ISysConfigService config;
    private CreatorAiSwitch creatorAi;

    @BeforeEach
    void setUp() {
        config = mock(ISysConfigService.class);
        creatorAi = new CreatorAiSwitch();
        ReflectionTestUtils.setField(creatorAi, "configService", config);
    }

    private void value(String v) {
        when(config.selectConfigByKey(CreatorAiSwitch.CONFIG_KEY)).thenReturn(v);
    }

    // ---- 读取口径 ----

    @Test
    void missingBlankTrueAndOneAreOn() {
        for (String v : new String[] { null, "", "   ", "true", "TRUE", "1" }) {
            value(v);
            assertTrue(creatorAi.isOn(), "value=" + v);
        }
    }

    @Test
    void explicitFalseOrZeroIsOff() {
        for (String v : new String[] { "false", "0", "off" }) {
            value(v);
            assertFalse(creatorAi.isOn(), "value=" + v);
            AiServiceException e = assertThrows(AiServiceException.class, creatorAi::requireOn);
            assertEquals(CreatorAiSwitch.OFF_MESSAGE, e.getMessage());
        }
    }

    @Test
    void readFailureIsOn() {
        when(config.selectConfigByKey(CreatorAiSwitch.CONFIG_KEY)).thenThrow(new IllegalStateException("redis down"));
        assertTrue(creatorAi.isOn());
    }

    @Test
    void offMessageIsOneShortSentence() {
        assertTrue(CreatorAiSwitch.OFF_MESSAGE.length() <= 16);
        assertEquals("feature.flag.creatorAi", CreatorAiSwitch.CONFIG_KEY);
    }

    // ---- AiCreatorServiceImpl:关时拒绝且不碰网关/额度 ----

    private AiGatewayService gateway;
    private IAiTopicPlanService topicPlan;
    private IWxContentSecurityService contentSecurity;
    @SuppressWarnings("rawtypes")
    private RedisTemplate redis;

    private AiCreatorServiceImpl creatorService(boolean on) {
        value(on ? null : "false");
        gateway = mock(AiGatewayService.class);
        topicPlan = mock(IAiTopicPlanService.class);
        contentSecurity = mock(IWxContentSecurityService.class);
        redis = mock(RedisTemplate.class);
        IRoleService roles = mock(IRoleService.class);
        IUmsMemberService members = mock(IUmsMemberService.class);
        UmsMember member = new UmsMember();
        member.setId(MEMBER_ID);
        when(members.selectUmsMemberById(MEMBER_ID)).thenReturn(member);
        when(roles.resolveRole(any(UmsMember.class))).thenReturn("club");
        AiCreatorServiceImpl s = new AiCreatorServiceImpl();
        ReflectionTestUtils.setField(s, "aiTopicPlanService", topicPlan);
        ReflectionTestUtils.setField(s, "gateway", gateway);
        ReflectionTestUtils.setField(s, "roleService", roles);
        ReflectionTestUtils.setField(s, "umsMemberService", members);
        ReflectionTestUtils.setField(s, "wxContentSecurityService", contentSecurity);
        ReflectionTestUtils.setField(s, "redisTemplate", redis);
        ReflectionTestUtils.setField(s, "creatorAi", creatorAi);
        return s;
    }

    @Test
    void everyCoveredCreatorMethodRefusesWithoutGatewayOrQuota() {
        AiCreatorServiceImpl s = creatorService(false);
        AiTemplateFillReq fill = new AiTemplateFillReq();
        fill.setShopName("店");
        List<org.junit.jupiter.api.function.Executable> calls = Arrays.asList(
                () -> s.merchantPlan(new AiMerchantPlanReq(), MEMBER_ID),
                () -> s.themeDraft(new AiThemeDraftReq(), MEMBER_ID),
                () -> s.nodeGenerate(new AiNodeGenReq(), MEMBER_ID),
                () -> s.templateFill(fill, MEMBER_ID),
                () -> s.chapterOverview(new AiChapterOverviewReq(), MEMBER_ID),
                () -> s.merchantTaskSuggest(new AiMerchantTaskSuggestReq(), MEMBER_ID),
                () -> s.clubDesign(new AiClubDesignReq(), MEMBER_ID),
                () -> s.merchantInsight("{}", MEMBER_ID));
        for (org.junit.jupiter.api.function.Executable call : calls) {
            AiServiceException e = assertThrows(AiServiceException.class, call);
            assertEquals(CreatorAiSwitch.OFF_MESSAGE, e.getMessage());
        }
        verifyNoInteractions(gateway, topicPlan, redis);
    }

    @Test
    void themeDraftPlanningAndPreparedExecutionDoNotReachGateway() {
        AiCreatorServiceImpl s = creatorService(false);
        assertThrows(AiThemeDraftPlanRejectedException.class,
                () -> s.planThemeDraft(MEMBER_ID, "0123456789abcdef0123456789abcdef"));
        AiThemeDraftPlan plan = new AiThemeDraftPlan(MEMBER_ID, "club", "gen", "20261222", "c",
                "0123456789abcdef0123456789abcdef", "r", "x", "h1", "h2", Instant.now().plusSeconds(600));
        AiThemeDraftPlanRejectedException e = assertThrows(AiThemeDraftPlanRejectedException.class,
                () -> s.themeDraftPrepared(new AiThemeDraftReq(), MEMBER_ID, plan));
        assertEquals(AiThemeDraftPlanRejectedException.Code.CHECK_UNAVAILABLE, e.getCode());
        verifyNoInteractions(gateway, redis);
    }

    @Test
    void themeDraftQuotaStillAnswersWhenOff() {
        AiCreatorServiceImpl s = creatorService(false);
        when(gateway.dailyQuota("theme_draft")).thenReturn(20);
        when(gateway.remainingQuota(MEMBER_ID, "theme_draft")).thenReturn(7);
        assertEquals(Integer.valueOf(7), s.themeDraftQuota(MEMBER_ID).getRemaining());
        verify(gateway, never()).generate(any(), any(), any(), any(), any());
    }

    // ---- 发布预检:不拦发布,内容安全照旧 ----

    private static AiSafetyPrecheckReq precheckReq() {
        AiSafetyPrecheckReq req = new AiSafetyPrecheckReq();
        req.setTitle("城市夜游");
        req.setNodes(Collections.emptyList());
        return req;
    }

    @Test
    void precheckOffWithoutContentErrorPasses() {
        AiCreatorServiceImpl s = creatorService(false);
        when(contentSecurity.checkText(anyString(), any())).thenReturn(null);
        AiSafetyPrecheckResp resp = s.safetyPrecheck(precheckReq(), MEMBER_ID);
        assertTrue(resp.isPass());
        assertTrue(resp.getIssues().isEmpty());
        assertNull(resp.getTraceId());
        verify(contentSecurity, times(1)).checkText(anyString(), any());
        verifyNoInteractions(gateway);
    }

    @Test
    void precheckOffContentErrorStillBlocks() {
        AiCreatorServiceImpl s = creatorService(false);
        when(contentSecurity.checkText(anyString(), any())).thenReturn("包含违规内容");
        AiSafetyPrecheckResp resp = s.safetyPrecheck(precheckReq(), MEMBER_ID);
        assertFalse(resp.isPass());
        assertEquals(1, resp.getIssues().size());
        assertEquals("error", resp.getIssues().get(0).getLevel());
        assertEquals("content_security", resp.getIssues().get(0).getType());
        assertEquals("包含违规内容", resp.getIssues().get(0).getMessage());
        verifyNoInteractions(gateway);
    }

    // ---- 商家组题:候选查询、网关、快照均不发生 ----

    @Test
    void merchantPlanServiceRefusesBeforeCandidateQueryOrSnapshot() {
        value("0");
        AiTopicPlanServiceImpl plan = new AiTopicPlanServiceImpl();
        ApiAiMapper apiAiMapper = mock(ApiAiMapper.class);
        AiMerchantMatchSnapshotMapper snapshots = mock(AiMerchantMatchSnapshotMapper.class);
        AiGatewayService planGateway = mock(AiGatewayService.class);
        ReflectionTestUtils.setField(plan, "apiAiMapper", apiAiMapper);
        ReflectionTestUtils.setField(plan, "snapshotMapper", snapshots);
        ReflectionTestUtils.setField(plan, "gateway", planGateway);
        ReflectionTestUtils.setField(plan, "creatorAi", creatorAi);
        AiMerchantPlanReq req = new AiMerchantPlanReq();
        req.setIdea("夜游");
        req.setLat(31.2);
        req.setLng(121.4);
        AiServiceException e = assertThrows(AiServiceException.class, () -> plan.generate(req, MEMBER_ID));
        assertEquals(CreatorAiSwitch.OFF_MESSAGE, e.getMessage());
        verifyNoInteractions(apiAiMapper, snapshots, planGateway);
    }

    // ---- 主题草稿:准备/执行拒绝且不读不写意图;回读照常 ----

    private AiThemeDraftIntentMapper intents;
    private IAiCreatorService draftCreator;

    @SuppressWarnings("unchecked")
    private AiThemeDraftRequestService draftService(boolean on) {
        value(on ? "" : "false");
        AiThemeDraftRequestService s = new AiThemeDraftRequestService();
        intents = mock(AiThemeDraftIntentMapper.class);
        draftCreator = mock(IAiCreatorService.class);
        redis = mock(RedisTemplate.class);
        ReflectionTestUtils.setField(s, "aiCreatorService", draftCreator);
        ReflectionTestUtils.setField(s, "redisTemplate", redis);
        ReflectionTestUtils.setField(s, "intentMapper", intents);
        ReflectionTestUtils.setField(s, "transactionManager", mock(PlatformTransactionManager.class));
        ReflectionTestUtils.setField(s, "intentEnabled", true);
        ReflectionTestUtils.setField(s, "creatorAi", creatorAi);
        return s;
    }

    @Test
    void draftExecuteLeavesPreparedIntentUntouched() {
        AiThemeDraftRequestService s = draftService(false);
        AiThemeDraftRequestService.IntentRejectedException e = assertThrows(
                AiThemeDraftRequestService.IntentRejectedException.class,
                () -> s.execute(MEMBER_ID, new AiThemeDraftExecuteReq("td2_0123456789abcdef0123456789abcdef")));
        assertEquals(Integer.valueOf(503), e.getCode());
        assertEquals("AI_DRAFT_DISABLED", e.getErrorCode());
        // 没有任何意图读、认领或完成写:PREPARED 原样、额度未动、模型未调。
        verifyNoInteractions(intents, draftCreator, redis);
    }

    @Test
    void draftPrepareRefusesWithoutRowsOrQuota() {
        AiThemeDraftRequestService s = draftService(false);
        AiThemeDraftRequestService.IntentRejectedException e = assertThrows(
                AiThemeDraftRequestService.IntentRejectedException.class,
                () -> s.prepare(MEMBER_ID, new AiThemeDraftPrepareReq(
                        "7c9e6679-7425-40de-944b-e07fc1f90ae7", "夜游", 1, null)));
        assertEquals("AI_DRAFT_DISABLED", e.getErrorCode());
        verifyNoInteractions(intents, draftCreator, redis);
    }

    @Test
    void draftReadsStillWorkWhenOff() {
        AiThemeDraftRequestService s = draftService(false);
        when(intents.selectRecovery(MEMBER_ID, null)).thenReturn(new ArrayList<>());
        assertTrue(s.readRecovery(MEMBER_ID, null).isEmpty());
        AiThemeDraftIntentView view = s.readPrepared(MEMBER_ID, "7c9e6679-7425-40de-944b-e07fc1f90ae7");
        assertEquals(AiThemeDraftIntentState.UNKNOWN, view.state());
        verify(intents).selectRecovery(MEMBER_ID, null);
        verifyNoInteractions(draftCreator);
    }

    // ---- 店铺参谋:数字保留,建议隐藏,缓存不删,重开即回 ----

    private MerchantInsightServiceImpl insightService;
    private IAiCreatorService insightAi;
    private ValueOperations<Object, Object> cacheOps;
    private RedisTemplate<Object, Object> insightRedis;

    @SuppressWarnings("unchecked")
    private void insightSetUp() {
        insightService = new MerchantInsightServiceImpl();
        MerchantInsightMapper mapper = mock(MerchantInsightMapper.class);
        insightAi = mock(IAiCreatorService.class);
        insightRedis = mock(RedisTemplate.class);
        cacheOps = mock(ValueOperations.class);
        when(insightRedis.opsForValue()).thenReturn(cacheOps);
        com.chengyinhub.business.service.ICmsTopicService topics =
                mock(com.chengyinhub.business.service.ICmsTopicService.class);
        com.chengyinhub.business.domain.CmsTopic t = new com.chengyinhub.business.domain.CmsTopic();
        t.setId(101L);
        t.setName("秋日探店季");
        when(topics.selectCmsTopicList(any())).thenReturn(new ArrayList<>(Arrays.asList(t)));
        com.chengyinhub.business.service.ITopicContentPublisherProjectionService projection =
                mock(com.chengyinhub.business.service.ITopicContentPublisherProjectionService.class);
        when(projection.project(any())).thenAnswer(call -> call.getArgument(0));
        ReflectionTestUtils.setField(insightService, "merchantInsightMapper", mapper);
        ReflectionTestUtils.setField(insightService, "aiCreatorService", insightAi);
        ReflectionTestUtils.setField(insightService, "redisTemplate", insightRedis);
        ReflectionTestUtils.setField(insightService, "mmsMerchantMapper",
                mock(com.chengyinhub.business.mapper.MmsMerchantMapper.class));
        ReflectionTestUtils.setField(insightService, "metricsAnalyticsMapper",
                mock(com.chengyinhub.business.mapper.MerchantMarketingAnalyticsMapper.class));
        ReflectionTestUtils.setField(insightService, "cmsTopicService", topics);
        ReflectionTestUtils.setField(insightService, "merchantLeadService",
                mock(com.chengyinhub.business.service.IMerchantLeadService.class));
        ReflectionTestUtils.setField(insightService, "topicContentPublisherProjectionService", projection);
        ReflectionTestUtils.setField(insightService, "creatorAi", creatorAi);
        when(mapper.selectVisitFacts(eq(MEMBER_ID), any(Date.class))).thenReturn(Collections.emptyList());
        when(mapper.selectCrowdFacts(eq(MEMBER_ID), any(Date.class))).thenReturn(Collections.emptyList());
        when(mapper.selectSupplyFacts(MEMBER_ID)).thenReturn(Collections.emptyList());
        when(mapper.selectVisitorEvents(MEMBER_ID)).thenReturn(Collections.emptyList());
        AiMerchantInsightResp ai = new AiMerchantInsightResp();
        ai.setSummary("AI总结");
        AiMerchantInsightResp.InsightPick pick = new AiMerchantInsightResp.InsightPick();
        pick.setId(101L);
        pick.setReason("AI理由");
        ai.setRecommendedTopics(Collections.singletonList(pick));
        when(insightAi.merchantInsight(anyString(), anyLong())).thenReturn(ai);
    }

    @Test
    void insightOffKeepsFiguresWithoutModelOrCache() {
        insightSetUp();
        value("false");
        when(cacheOps.get(anyString())).thenReturn(null);
        MerchantInsightResp resp = insightService.insight(MEMBER_ID);
        assertNotNull(resp.getFacts());
        assertNotNull(resp.getTrends());
        assertNotNull(resp.getRecentVisitors());
        assertNull(resp.getAi());
        assertEquals(CreatorAiSwitch.OFF_MESSAGE, resp.getAiError());
        assertEquals(1, resp.getRecommendedTopics().size());
        assertNull(resp.getRecommendedTopics().get(0).get("reason"));
        verifyNoInteractions(insightAi);
        verify(cacheOps, never()).set(any(), any(), anyLong(), any(TimeUnit.class));
    }

    @Test
    void insightOffHidesCachedAdviceAndOnAgainShowsIt() {
        insightSetUp();
        value(null);
        when(cacheOps.get(anyString())).thenReturn(null);
        MerchantInsightResp first = insightService.insight(MEMBER_ID);
        assertEquals("AI理由", first.getRecommendedTopics().get(0).get("reason"));
        ArgumentCaptor<Object> cached = ArgumentCaptor.forClass(Object.class);
        verify(cacheOps).set(anyString(), cached.capture(), anyLong(), eq(TimeUnit.SECONDS));
        when(cacheOps.get(anyString())).thenReturn(cached.getValue());

        value("0");
        MerchantInsightResp off = insightService.insight(MEMBER_ID);
        assertNotNull(off.getFacts());
        assertNotNull(off.getTrends());
        assertNull(off.getAi());
        assertEquals(CreatorAiSwitch.OFF_MESSAGE, off.getAiError());
        assertEquals(1, off.getRecommendedTopics().size());
        assertNull(off.getRecommendedTopics().get(0).get("reason"));
        verify(insightRedis, never()).delete(any(Object.class));

        value("true");
        MerchantInsightResp on = insightService.insight(MEMBER_ID);
        assertNotNull(on.getAi());
        assertNull(on.getAiError());
        assertEquals("AI理由", on.getRecommendedTopics().get(0).get("reason"));
        verify(insightAi, times(1)).merchantInsight(anyString(), anyLong());
        verify(cacheOps, times(1)).set(any(), any(), anyLong(), any(TimeUnit.class));
    }

    // ---- 不覆盖:拍照识别、门店角色对话/语音不依赖也不读此键 ----

    @Test
    void photoCheckAndShopChatDoNotReadTheKey() throws Exception {
        Class<?>[] untouched = {
                com.chengyinhub.business.service.ai.PhotoCheckVisionService.class,
                com.chengyinhub.business.service.ai.PhotoCheckIntentService.class,
                com.chengyinhub.business.service.ai.SpeechToTextService.class,
                NpcChatService.class,
                NpcAsrIntentService.class,
                com.chengyinhub.web.controller.api.NpcFeatureFlags.class };
        for (Class<?> type : untouched) {
            for (Class<?> c = type; c != null && c != Object.class; c = c.getSuperclass()) {
                for (Field f : c.getDeclaredFields()) {
                    assertFalse(CreatorAiSwitch.class.isAssignableFrom(f.getType()), type + "." + f.getName());
                }
            }
            String source = source(type);
            assertFalse(source.contains("creatorAi") || source.contains("CreatorAiSwitch"), type.getName());
        }
    }

    private static String source(Class<?> type) throws Exception {
        String rel = type.getName().replace('.', '/') + ".java";
        for (String module : new String[] { "chengyinhub-system", "chengyinhub-admin" }) {
            for (Path base : new Path[] { Path.of(module), Path.of("..", module) }) {
                Path p = base.resolve("src/main/java").resolve(rel);
                if (Files.exists(p)) return Files.readString(p, StandardCharsets.UTF_8);
            }
        }
        throw new AssertionError("source not found: " + rel);
    }
}
