package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.GameRuntimeSession;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.GameRuntimeSessionMapper;
import com.chengyinhub.business.mapper.PlayAttemptLogMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.ai.LlmClient;
import com.chengyinhub.business.service.ai.AiGatewayService;
import com.chengyinhub.business.service.ai.PhotoCheckIntentService;
import com.chengyinhub.business.service.ai.OpenAiCompatibleLlmClient;
import com.chengyinhub.business.service.ai.PhotoCheckVisionService;
import com.chengyinhub.business.service.support.AdvancedGameClock;
import com.chengyinhub.business.service.support.AdvancedGameRandom;
import com.chengyinhub.common.config.RuoYiConfig;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * 预制人生 photoCheck 拍照审核的运行期契约(2026-09-17 改版:服务端真视觉判定)。
 *
 * <p>硬负控(三条都要真打回/真降级,不能静默放过):
 * ① 模型说不过 → passed=false 且 tries+1;
 * ② key 未注入 → degraded=true,绝不能变成通过;
 * ③ 模型回非 JSON → 同②。
 * 另加:payload 里的 score 字段对判定毫无影响(收到也不读)。
 *
 * <p>测试用真 PhotoCheckVisionService + 假 LlmClient 走完整条判定链,
 * 只有 HTTP 出口被替换 —— 降级分支是生产代码跑的,不是 mock 演的。
 */
class PlayKitPhotoCheckRuntimeTest {

    private static final long MEMBER_ID = 7L;
    private static final long ACTIVITY_ID = 9L;
    private static final long TOPIC_ID = 19L;
    private static final long NODE_ID = 29L;
    private static final long TEMPLATE_ID = 39L;
    private static final long SESSION_ID = 51L;

    private GameRuntimeSessionMapper sessionMapper;
    private PlayAttemptLogMapper attemptMapper;
    private GameRuntimeSession session;
    private AdvancedGameRuntimeServiceImpl service;
    private PhotoCheckVisionService visionService;
    private AiGatewayService quota;
    private PhotoCheckIntentService photoIntents;
    private Path profileDir;
    private String originalProfile;

    private static final String CHECK_CONFIG = "{\"schemaVersion\":1,\"photoCheck\":{\"enabled\":true,"
            + "\"title\":\"拍一张窗外\",\"shotNote\":\"把窗框也拍进去\","
            + "\"requirement\":\"画面里要能看见窗外的街景,窗框入镜\",\"minConfidence\":60,"
            + "\"maxTries\":3,\"fallback\":\"retake\",\"xp\":5}}";

    @BeforeEach
    void setUp() throws Exception {
        // 图片用真本机文件:photoCheck 现在把站内路径读成本地文件再转 base64,单测不联网
        profileDir = Files.createTempDirectory("playkit-photo-check");
        originalProfile = RuoYiConfig.getProfile();
        new RuoYiConfig().setProfile(profileDir.toString());
        File uploadDir = profileDir.resolve("upload").toFile();
        assertTrue(uploadDir.mkdirs());
        Files.createDirectories(profileDir.resolve("upload/2026/10/12"));
        Files.write(profileDir.resolve("upload/2026/10/12/0123456789abcdef0123456789abcdef.jpg"), jpeg(2, 2));

        sessionMapper = mock(GameRuntimeSessionMapper.class);
        attemptMapper = mock(PlayAttemptLogMapper.class);
        CmsTopicNodeMapper nodeMapper = mock(CmsTopicNodeMapper.class);
        CmsActivityMapper activityMapper = mock(CmsActivityMapper.class);
        PlayTeamMapper teamMapper = mock(PlayTeamMapper.class);

        service = new AdvancedGameRuntimeServiceImpl();
        AdvancedActionTestFixtures.transactions(service);
        ReflectionTestUtils.setField(service, "sessionMapper", sessionMapper);
        ReflectionTestUtils.setField(service, "nodeMapper", nodeMapper);
        ReflectionTestUtils.setField(service, "templateMapper", mock(CmsMemberTemplateMapper.class));
        ReflectionTestUtils.setField(service, "activityMapper", activityMapper);
        com.chengyinhub.business.domain.CmsActivity activity = new com.chengyinhub.business.domain.CmsActivity();
        activity.setId(ACTIVITY_ID);
        activity.setTopicId(TOPIC_ID);
        when(activityMapper.selectCmsActivityById(ACTIVITY_ID)).thenReturn(activity);
        ReflectionTestUtils.setField(service, "registrationMapper", mock(CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(service, "teamMapper", teamMapper);
        ReflectionTestUtils.setField(service, "attemptMapper", attemptMapper);
        ReflectionTestUtils.setField(service, "clock", (AdvancedGameClock) Date::new);
        ReflectionTestUtils.setField(service, "random", (AdvancedGameRandom) bound -> 0);

        visionService = spy(new PhotoCheckVisionService());
        quota = mock(AiGatewayService.class);
        when(quota.consumeQuota(MEMBER_ID, "photo_check")).thenReturn("reservation");
        ReflectionTestUtils.setField(visionService, "aiGatewayService", quota);
        org.springframework.test.util.ReflectionTestUtils.setField(visionService, "consentGuard", org.mockito.Mockito.mock(com.chengyinhub.business.service.ConsentGuard.class));
        com.chengyinhub.business.mapper.AppMediaAssetMapper reviewedImages = mock(com.chengyinhub.business.mapper.AppMediaAssetMapper.class);
        when(reviewedImages.selectByObjectKey("/profile/upload/2026/10/12/0123456789abcdef0123456789abcdef.jpg")).thenReturn(Map.of(
                "id", 101L, "memberId", MEMBER_ID, "ownerType", "APP", "reviewState", "APPROVED",
                "mediaType", "IMAGE", "storageType", "LOCAL", "objectKey", "/profile/upload/2026/10/12/0123456789abcdef0123456789abcdef.jpg"));
        com.chengyinhub.business.service.support.AppMediaReferenceGuard reviewedMedia = new com.chengyinhub.business.service.support.AppMediaReferenceGuard();
        ReflectionTestUtils.setField(reviewedMedia, "mapper", reviewedImages);
        ReflectionTestUtils.setField(visionService, "mediaReferences", reviewedMedia);
        photoIntents = AdvancedActionTestFixtures.photos(service, command -> visionService.review(
                command.memberId(), command.imageReference(), command.requirement()));

        CmsTopicNode node = new CmsTopicNode();
        node.setId(NODE_ID);
        node.setTopicId(TOPIC_ID);
        node.setTemplateId(TEMPLATE_ID);
        when(nodeMapper.selectCmsTopicNodeById(NODE_ID)).thenReturn(node);
        com.chengyinhub.business.service.support.CurrentPlayTestFixtures.installOn(service);
    }

    @AfterEach
    void tearDown() {
        new RuoYiConfig().setProfile(originalProfile);
        deleteRecursively(profileDir.toFile());
    }

    // ==================== 负控①:模型判不过必须真被打回 ====================

    @Test
    void 负控_模型判不过必须真被打回且计次() {
        session = running(CHECK_CONFIG);
        arm();
        modelSays("{\"pass\":false,\"confidence\":92,\"reason\":\"画面里只有一堵墙,没有窗外街景\"}");

        Map<String, Object> view = act("photo-low-1");
        Map<?, ?> kit = kit(view);
        assertEquals(false, kit.get("passed"), "模型说不过就不能被放过:" + view);
        assertEquals(1, kit.get("tries"), "打回必须计次");
        assertEquals(0, view.get("score"), "没过不给分");
        assertEquals(false, kit.get("degraded"), "这是拿到了真结论,不是降级");
        assertEquals(92, kit.get("lastConfidence"));
        assertTrue(String.valueOf(kit.get("lastReason")).contains("没有窗外街景"),
                "不过要告诉玩家为什么:" + kit);

        modelSays("{\"pass\":false,\"confidence\":80,\"reason\":\"还是没拍到\"}");
        Map<String, Object> second = act("photo-low-2");
        assertEquals(false, kit(second).get("passed"));
        assertEquals(2, kit(second).get("tries"), "再不过继续计次");
    }

    @Test
    void 负控_模型说pass但置信度低于阈值不算过() {
        session = running(CHECK_CONFIG);
        arm();
        modelSays("{\"pass\":true,\"confidence\":30,\"reason\":\"有点看不清\"}");

        Map<String, Object> view = act("photo-conf-1");
        Map<?, ?> kit = kit(view);
        assertEquals(false, kit.get("passed"), "置信度不足不能放行:" + view);
        assertEquals(1, kit.get("tries"));
        assertEquals(0, view.get("score"));
        assertEquals(false, kit.get("degraded"));
    }

    // ==================== 负控②:key 未注入 ====================

    @Test
    void 负控_key未注入必须走降级且绝不能变成通过() {
        session = running(CHECK_CONFIG);
        arm();
        modelHasNoKey();

        Map<String, Object> view = act("photo-nokey-1");
        Map<?, ?> kit = kit(view);
        assertEquals(false, kit.get("passed"), "拿不到结论不能当通过:" + view);
        assertEquals(true, kit.get("degraded"), "key 未注入必须标降级");
        assertEquals(true, kit.get("flagged"), "降级必须留痕");
        // 业主 1221(review backend #7):审核通道降级不是玩家的错,不占重拍机会
        assertEquals(0, kit.get("tries"));
        assertEquals(0, view.get("score"), "降级不给分");
        assertFalse(String.valueOf(kit.get("lastReason")).isEmpty(), "降级也要给玩家一个理由:" + kit);

        Map<String, Object> second = act("photo-nokey-2");
        assertEquals(false, kit(second).get("passed"), "降级后重拍仍不能被假装放过");
        assertEquals(0, kit(second).get("tries"));
    }

    /* R11 g1 F3:审核通道一直不可用时,重拍机会用完就放玩家往下走 —— 不判通过、不给分、奖励封顶 */
    @Test
    void 降级且重拍机会用完时放行往下走_不算核验也不给分() {
        session = running(CHECK_CONFIG);
        arm();
        modelHasNoKey();
        act("photo-down-1");
        act("photo-down-2");
        Map<String, Object> third = act("photo-down-3");
        Map<?, ?> kit = kit(third);
        assertEquals(0, kit.get("tries"), "三次都是审核通道降级,不占玩家的重拍机会(业主 1221 #7)");
        assertEquals(true, kit.get("passed"), "第三次仍降级:机会用完就放行,不留死路:" + third);
        assertEquals(true, kit.get("degraded"), "放行的这张仍是没审过的");
        assertEquals(0, third.get("score"), "降级放行不给分");
        assertFalse(AdvancedGameRuntimeServiceImpl.untrustedCompletionEvidence(
                new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(java.util.Collections.singletonMap("photoCheck", java.util.Collections.singletonMap("enabled", true))),
                new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(java.util.Collections.singletonMap("photoCheck", java.util.Collections.singletonMap("verdict", "DEGRADED")))).isEmpty(),
                "降级放行的完成证据不可信 ⇒ 奖励封顶到探索值与徽章");
    }

    // ==================== 负控③:模型回非 JSON ====================

    @Test
    void 负控_模型回非JSON必须同样降级_不能变成通过() {
        session = running(CHECK_CONFIG);
        arm();
        modelSays("抱歉,这张照片我无法判断。");

        Map<String, Object> view = act("photo-badjson-1");
        Map<?, ?> kit = kit(view);
        assertEquals(false, kit.get("passed"), "解析不了不能当通过:" + view);
        assertEquals(true, kit.get("degraded"));
        assertEquals(true, kit.get("flagged"));
        assertEquals(0, kit.get("tries"));
        assertEquals(0, view.get("score"));
    }

    @Test
    void 负控_模型JSON缺pass字段也算拿不到结论() {
        session = running(CHECK_CONFIG);
        arm();
        modelSays("{\"confidence\":88,\"reason\":\"看起来还行\"}");

        Map<String, Object> view = act("photo-nofield-1");
        assertEquals(false, kit(view).get("passed"), "字段不全不能猜成通过:" + view);
        assertEquals(true, kit(view).get("degraded"));
    }

    @Test
    void 降级且兜底为pass时才放行_且不给分() {
        String config = CHECK_CONFIG.replace("\"fallback\":\"retake\"", "\"fallback\":\"pass\"");
        session = running(config);
        arm();
        modelHasNoKey();

        Map<String, Object> view = act("photo-deg-pass-1");
        Map<?, ?> kit = kit(view);
        assertEquals(true, kit.get("passed"), "兜底 pass 至少让节点可完成:" + view);
        assertEquals(true, kit.get("degraded"), "放行也改变不了没拿到结论的事实");
        assertEquals(true, kit.get("flagged"), "被放过的痕迹商家要看得到");
        assertEquals(0, view.get("score"), "降级放行不等于达标,不给分");
    }

    // ==================== score 后门 ====================

    @Test
    void 负控_客户端score字段对判定毫无影响() {
        session = running(CHECK_CONFIG);
        arm();
        // 模型明说不过:客户端报满分 100 也照样打回
        modelSays("{\"pass\":false,\"confidence\":99,\"reason\":\"没拍到窗外\"}");
        Map<String, Object> rejected = actWithScore("photo-score-1", "100");
        assertEquals(false, kit(rejected).get("passed"), "score 不能覆盖模型结论:" + rejected);
        assertEquals(0, rejected.get("score"));

        // 模型说通过:客户端报 0 也照样通过
        modelSays("{\"pass\":true,\"confidence\":88,\"reason\":\"拍到了\"}");
        Map<String, Object> accepted = actWithScore("photo-score-2", "0");
        assertEquals(true, kit(accepted).get("passed"), "score 不能拖累模型结论:" + accepted);

        // score 不能替代照片:只带 score 不带 imageUrl 必须拒
        session = running(CHECK_CONFIG);
        arm();
        Map<String, Object> onlyScore = new HashMap<>();
        onlyScore.put("score", "100");
        when(attemptMapper.selectByIdempotencyKey("photo-score-3")).thenReturn(null);
        clearInvocations(quota, visionService, photoIntents, sessionMapper, attemptMapper);
        AdvancedActionTestFixtures.assertPhotoNotExecuted(
                () -> service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "photo-score-3",
                        "SUBMIT_PHOTO_CHECK", onlyScore), "照片地址不能为空且最多 512 字");
        assertEquals("{}", session.getStateJson());
        assertEquals(0, session.getVersion());
        assertEquals(0, session.getScore());
        assertNoNewPhotoEffects();
    }

    // ==================== 2026-12-07 AI 参考分投影(客户端读 photoCheck.aiScore,缺失即不出分) ====================

    @Test
    void AI参考分_模型判过时投影置信度与理由() {
        session = running(CHECK_CONFIG);
        arm();
        modelSays("{\"pass\":true,\"confidence\":86,\"reason\":\"窗框和街景都在画面里\"}");

        Map<?, ?> kit = kit(act("photo-ai-1"));
        Map<?, ?> ai = (Map<?, ?>) kit.get("aiScore");
        assertTrue(ai != null, "模型真给了「拍到了」就要有参考分:" + kit);
        assertEquals(86, ai.get("score"));
        assertTrue(String.valueOf(ai.get("comment")).contains("窗框"));
        assertEquals("最终以商家审核为准", ai.get("note"));
    }

    @Test
    void AI参考分_模型说没拍到不给分_不把否定置信度当分数() {
        session = running(CHECK_CONFIG);
        arm();
        modelSays("{\"pass\":false,\"confidence\":92,\"reason\":\"只有一堵墙\"}");

        Map<?, ?> kit = kit(act("photo-ai-no-1"));
        assertFalse(kit.containsKey("aiScore"), "否定结论的 92 不是 92 分:" + kit);
    }

    @Test
    void AI参考分_降级与未提交都不给分() {
        session = running(CHECK_CONFIG);
        arm();
        modelHasNoKey();
        Map<?, ?> kit = kit(act("photo-ai-degraded-1"));
        assertFalse(kit.containsKey("aiScore"), "拿不到结论不造占位分:" + kit);

        com.fasterxml.jackson.databind.node.ObjectNode untouched = new com.fasterxml.jackson.databind.ObjectMapper().createObjectNode();
        assertEquals(null, AdvancedGameRuntimeServiceImpl.photoAiScore(untouched), "还没拍过不出分");
        assertEquals(null, AdvancedGameRuntimeServiceImpl.photoAiScore(null));
    }

    @Test
    void AI参考分_老会话没有lastModelPass时只认verdict_PASS() {
        com.fasterxml.jackson.databind.ObjectMapper json = new com.fasterxml.jackson.databind.ObjectMapper();
        com.fasterxml.jackson.databind.node.ObjectNode legacyPass = json.createObjectNode()
                .put("tries", 1).put("degraded", false).put("verdict", "PASS").put("lastConfidence", 77).put("lastReason", "拍到了");
        assertEquals(77, AdvancedGameRuntimeServiceImpl.photoAiScore(legacyPass).get("score"));
        com.fasterxml.jackson.databind.node.ObjectNode legacyReject = json.createObjectNode()
                .put("tries", 1).put("degraded", false).put("lastConfidence", 77).put("lastReason", "没拍到");
        assertEquals(null, AdvancedGameRuntimeServiceImpl.photoAiScore(legacyReject));
    }

    // ==================== 通过 / 兜底 / 降级后恢复 ====================

    @Test
    void 模型判过且置信度达标才通过并给分() {
        session = running(CHECK_CONFIG);
        arm();
        modelSays("{\"pass\":true,\"confidence\":80,\"reason\":\"能看到窗外街景和窗框\"}");

        Map<String, Object> view = act("photo-hit-1");
        Map<?, ?> kit = kit(view);
        assertEquals(true, kit.get("passed"));
        assertEquals(5, view.get("score"), "达标给分");
        assertEquals(80, kit.get("lastConfidence"));
        assertEquals(false, kit.get("degraded"));
        assertTrue(String.valueOf(kit.get("lastReason")).contains("窗框"));

        verify(quota).consumeQuota(MEMBER_ID, "photo_check");
        verify(visionService).review(anyLong(), anyString(), anyString());
        String committedState = session.getStateJson();
        Integer committedVersion = session.getVersion();
        clearInvocations(quota, visionService, photoIntents, sessionMapper, attemptMapper);
        AdvancedActionTestFixtures.assertPhotoNotExecuted(() -> act("photo-hit-2"), "这一张已经过了");
        assertEquals(committedState, session.getStateJson());
        assertEquals(committedVersion, session.getVersion());
        assertEquals(5, session.getScore());
        assertNoNewPhotoEffects();
    }

    /** 拍物成卡(立体藏品卡契约 §2.4):mode / cardTitle / cardStyle 必须投影进 kit。
     *  漏一个键不报错、不打日志 —— 组件收到空值,静默退回普通拍照审核,玩家等不到那张卡。 */
    @Test
    void 卡片三字段投影进kit() {
        String card = CHECK_CONFIG.replace("\"fallback\":\"retake\"",
                "\"fallback\":\"retake\",\"mode\":\"CARD\",\"cardTitle\":\"一枚弹壳\",\"cardStyle\":\"plain\"");
        session = running(card);
        arm();
        modelSays("{\"pass\":true,\"confidence\":88,\"reason\":\"拍到了一件金属的东西\"}");

        Map<?, ?> kit = kit(act("photo-card-1"));
        assertEquals("CARD", kit.get("mode"));
        assertEquals("一枚弹壳", kit.get("cardTitle"));
        assertEquals("plain", kit.get("cardStyle"));
        assertEquals(true, kit.get("passed"), "投影卡片字段不改判定:该过还是过");
    }

    /** 负控:老模板(配置里没有 mode)的回包必须与今天逐字相同 —— 一个键都不许多。 */
    @Test
    void 负控_老模板不投影卡片键回包不变() {
        session = running(CHECK_CONFIG);
        arm();
        modelSays("{\"pass\":true,\"confidence\":88,\"reason\":\"拍到了\"}");

        Map<?, ?> kit = kit(act("photo-legacy-1"));
        assertFalse(kit.containsKey("mode"), "空 mode 也下发 = 客户端要替老模板猜玩法:" + kit);
        assertFalse(kit.containsKey("cardTitle"), "同上:" + kit);
        assertFalse(kit.containsKey("cardStyle"), "同上:" + kit);
    }

    @Test
    void 不过时兜底为retake则次数用尽也不放过() {
        session = running(CHECK_CONFIG);
        arm();
        modelSays("{\"pass\":false,\"confidence\":90,\"reason\":\"不满足\"}");

        act("photo-r-1");
        act("photo-r-2");
        Map<String, Object> third = act("photo-r-3");

        Map<?, ?> kit = kit(third);
        assertEquals(3, kit.get("tries"));
        assertEquals(false, kit.get("passed"), "fallback=retake 时次数用尽也不能放行");
        // review-1221 #8:不放行,但够 maxTries 次后放开「不拍照，继续」,不再无限重拍
        assertEquals(true, kit.get("allowSkip"), "重拍够次数后必须给出跳过");
        assertEquals(true, kit.get("canSkip"));
    }

    @Test
    void 重拍够次数前不放开跳过() {
        session = running(CHECK_CONFIG);
        arm();
        modelSays("{\"pass\":false,\"confidence\":90,\"reason\":\"不满足\"}");
        act("photo-u-1");
        Map<?, ?> kit = kit(act("photo-u-2"));
        assertEquals(false, kit.get("allowSkip"));
        assertEquals(false, kit.get("canSkip"));
    }

    @Test
    void 重拍够次数后已同意照片处理也能不拍继续() {
        session = running(CHECK_CONFIG);
        arm();
        consentGranted(true);
        modelSays("{\"pass\":false,\"confidence\":90,\"reason\":\"不满足\"}");
        act("photo-s-1");
        act("photo-s-2");
        act("photo-s-3");
        Map<String, Object> payload = new HashMap<>();
        payload.put("textConfirmed", true);
        when(attemptMapper.selectByIdempotencyKey("photo-s-skip")).thenReturn(null);
        Map<?, ?> kit = kit(service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "photo-s-skip", "SUBMIT_PHOTO_RECORD", payload));
        assertEquals(true, kit.get("passed"));
        assertEquals(false, kit.get("photoVerified"), "跳过不算核验");
    }

    @Test
    void 兜底为pass时次数用尽才放过并打标() {
        String config = CHECK_CONFIG.replace("\"fallback\":\"retake\"", "\"fallback\":\"pass\"");
        session = running(config);
        arm();
        modelSays("{\"pass\":false,\"confidence\":85,\"reason\":\"不满足\"}");

        act("photo-p-1");
        act("photo-p-2");
        Map<String, Object> third = act("photo-p-3");

        Map<?, ?> kit = kit(third);
        assertEquals(true, kit.get("passed"));
        assertEquals(true, kit.get("flagged"), "被放过的必须打标,商家事后看得见");
        assertEquals(false, kit.get("degraded"), "这次拿到了结论,只是不达标");
        assertEquals(0, third.get("score"), "被放过不等于达标,不给分");
    }

    @Test
    void 降级后再拿到真结论_degraded清掉而flagged留痕() {
        session = running(CHECK_CONFIG);
        arm();
        modelHasNoKey();
        assertEquals(true, kit(act("photo-mix-1")).get("degraded"));

        modelSays("{\"pass\":true,\"confidence\":90,\"reason\":\"拍到了\"}");
        Map<String, Object> second = act("photo-mix-2");
        assertEquals(true, kit(second).get("passed"));
        assertEquals(false, kit(second).get("degraded"), "这一次拿到了真结论");
        assertEquals(true, kit(second).get("flagged"), "曾经的降级痕迹仍要给商家看");
        assertEquals(5, second.get("score"));
    }

    // ==================== 取景轮廓(2026-09-22 现场感三件套 S1) ====================

    @Test
    void 取景轮廓开局就下发_不必等passed() {
        // 玩家得先看见框才对得上 —— 这两个字段是题面，与 requirement 同档，不能等过了才给
        session = running(withFrame("\"frameUrl\":\"/profile/upload/outline.png\",\"frameOpacity\":60"));
        arm();
        modelSays("{\"pass\":false,\"confidence\":50,\"reason\":\"没对上\"}");

        Map<?, ?> kit = kit(act("photo-frame-1"));
        assertEquals("/profile/upload/outline.png", kit.get("frameUrl"), "没过也要有框:" + kit);
        assertEquals(60, kit.get("frameOpacity"));
    }

    @Test
    void 未配取景轮廓时下发形状与今天逐字相同() {
        // 商家没配 → 客户端拿到的 photoCheck 一个键都不多，走原来的 chooseMedia 那条路
        session = running(CHECK_CONFIG);
        arm();
        modelSays("{\"pass\":false,\"confidence\":50,\"reason\":\"没拍到\"}");

        Map<?, ?> kit = kit(act("photo-noframe-1"));
        assertFalse(kit.containsKey("frameUrl"), "没配就不该出现这个键:" + kit);
        assertFalse(kit.containsKey("frameOpacity"), "同上:" + kit);
    }

    @Test
    void 存量快照里的越界不透明度下发前夹回0至100() {
        // 会话存的是配置快照，可能出自加校验之前的老主题，运行期再兜一层
        session = running(withFrame("\"frameUrl\":\"/profile/upload/outline.png\",\"frameOpacity\":999"));
        arm();
        modelSays("{\"pass\":false,\"confidence\":50,\"reason\":\"没对上\"}");
        assertEquals(100, kit(act("photo-frame-2")).get("frameOpacity"));

        session = running(withFrame("\"frameUrl\":\"/profile/upload/outline.png\",\"frameOpacity\":-20"));
        arm();
        modelSays("{\"pass\":false,\"confidence\":50,\"reason\":\"没对上\"}");
        assertEquals(0, kit(act("photo-frame-3")).get("frameOpacity"));
    }

    @Test
    void 只配轮廓不配不透明度时按缺省四成下发() {
        session = running(withFrame("\"frameUrl\":\"/profile/upload/outline.png\""));
        arm();
        modelSays("{\"pass\":false,\"confidence\":50,\"reason\":\"没对上\"}");
        assertEquals(40, kit(act("photo-frame-4")).get("frameOpacity"));
    }

    // ==================== CG-ALL-12:只记录(RECORD)模式 ====================

    private static final String RECORD_CONFIG = CHECK_CONFIG.replace("\"xp\":5", "\"xp\":5,\"mode\":\"RECORD\"");

    @Test
    void 只记录_拒绝相机文字确认即完成且不调模型不走同意() {
        session = running(RECORD_CONFIG);
        arm();
        Map<String, Object> payload = new HashMap<>();
        payload.put("textConfirmed", true);
        when(attemptMapper.selectByIdempotencyKey("record-text-1")).thenReturn(null);
        Map<String, Object> view = service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "record-text-1",
                "SUBMIT_PHOTO_RECORD", payload);
        Map<?, ?> kit = kit(view);
        assertEquals(true, kit.get("passed"), "文字确认即记为完成:" + view);
        assertEquals("RECORDED", kit.get("verdict"));
        assertEquals(true, kit.get("textConfirmed"));
        assertEquals(false, kit.get("photoVerified"), "只记录不是核验，奖励口径不放宽");
        verifyNoInteractions(quota);
        verify(visionService, never()).review(anyLong(), anyString(), anyString());
        verify(photoIntents, never()).prepare(any());
    }

    @Test
    void 只记录_交本人照片即完成并核对上传归属() {
        session = running(RECORD_CONFIG);
        arm();
        java.util.List<String> verified = new java.util.ArrayList<>();
        ReflectionTestUtils.setField(service, "photoEvidenceVerifier",
                (java.util.function.BiConsumer<String, Long>) (url, member) -> verified.add(member + ":" + url));
        Map<String, Object> payload = new HashMap<>();
        payload.put("imageUrl", "/profile/upload/2026/10/12/0123456789abcdef0123456789abcdef.jpg");
        when(attemptMapper.selectByIdempotencyKey("record-photo-1")).thenReturn(null);
        Map<String, Object> view = service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "record-photo-1",
                "SUBMIT_PHOTO_RECORD", payload);
        Map<?, ?> kit = kit(view);
        assertEquals(true, kit.get("passed"));
        assertEquals(false, kit.get("textConfirmed"));
        assertFalse(kit.containsKey("finishByArrive"), "交了照片的不给到达收尾标记");
        assertEquals("/profile/upload/2026/10/12/0123456789abcdef0123456789abcdef.jpg", kit.get("lastUrl"));
        assertEquals(java.util.List.of(MEMBER_ID + ":/profile/upload/2026/10/12/0123456789abcdef0123456789abcdef.jpg"), verified);
        verifyNoInteractions(quota);
    }

    @Test
    void 只记录_既没照片也没确认不能完成() {
        session = running(RECORD_CONFIG);
        arm();
        when(attemptMapper.selectByIdempotencyKey("record-empty-1")).thenReturn(null);
        org.junit.jupiter.api.Assertions.assertThrows(IllegalArgumentException.class, () -> service.act(MEMBER_ID,
                SESSION_ID, session.getVersion(), "record-empty-1", "SUBMIT_PHOTO_RECORD", new HashMap<>()));
        verify(sessionMapper, never()).updateStateCas(any());
    }

    @Test
    void 只记录站拒绝走模型审核_审核站拒绝只记录() {
        session = running(RECORD_CONFIG);
        arm();
        modelSays("{\"pass\":true,\"confidence\":99,\"reason\":\"ok\"}");
        org.junit.jupiter.api.Assertions.assertThrows(RuntimeException.class, () -> act("record-model-1"));
        assertNoNewPhotoEffects();

        session = running(CHECK_CONFIG);
        arm();
        Map<String, Object> payload = new HashMap<>();
        payload.put("imageUrl", "/profile/upload/2026/10/12/0123456789abcdef0123456789abcdef.jpg");
        when(attemptMapper.selectByIdempotencyKey("check-record-1")).thenReturn(null);
        org.junit.jupiter.api.Assertions.assertThrows(IllegalArgumentException.class, () -> service.act(MEMBER_ID,
                SESSION_ID, session.getVersion(), "check-record-1", "SUBMIT_PHOTO_RECORD", payload));
    }

    @Test
    void 审核站_拒绝照片处理同意后文字确认即完成且不算核验() {
        session = running(CHECK_CONFIG);
        arm();
        when(photoIntents.requiresAgreement()).thenReturn(true);
        Map<String, Object> payload = new HashMap<>();
        payload.put("textConfirmed", true);
        when(attemptMapper.selectByIdempotencyKey("check-text-1")).thenReturn(null);
        Map<String, Object> view = service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "check-text-1",
                "SUBMIT_PHOTO_RECORD", payload);
        Map<?, ?> kit = kit(view);
        assertEquals(true, kit.get("passed"), "拒了同意也能往下走:" + view);
        assertEquals(true, kit.get("textConfirmed"));
        assertEquals(true, kit.get("finishByArrive"), "端上据此改用到达收尾");
        assertEquals(false, kit.get("photoVerified"), "没拍照不算核验");
        verifyNoInteractions(quota);
        verify(visionService, never()).review(anyLong(), anyString(), anyString());
        verify(photoIntents, never()).prepare(any());
    }

    /** review-1221 #16:本人已同意照片模型处理、作者也没允许跳过 —— 「拒绝同意」不成立,审核站不收不拍继续。 */
    @Test
    void 审核站_已同意照片处理且不允许跳过时不收不拍继续() {
        session = running(CHECK_CONFIG);
        arm();
        when(photoIntents.requiresAgreement()).thenReturn(true);
        consentGranted(true);
        Map<String, Object> payload = new HashMap<>();
        payload.put("textConfirmed", true);
        when(attemptMapper.selectByIdempotencyKey("check-text-2")).thenReturn(null);
        IllegalArgumentException refused = org.junit.jupiter.api.Assertions.assertThrows(IllegalArgumentException.class,
                () -> service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "check-text-2", "SUBMIT_PHOTO_RECORD", payload));
        assertEquals("这一站需要拍照", refused.getMessage());
    }

    @Test
    void 审核站_没有AI时文字确认即完成且不算核验() {
        session = running(CHECK_CONFIG);
        arm();
        when(photoIntents.requiresAgreement()).thenReturn(false);
        consentGranted(true);
        Map<String, Object> payload = new HashMap<>();
        payload.put("textConfirmed", true);
        when(attemptMapper.selectByIdempotencyKey("check-text-no-ai")).thenReturn(null);
        Map<String, Object> view = service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "check-text-no-ai",
                "SUBMIT_PHOTO_RECORD", payload);
        Map<?, ?> kit = kit(view);
        assertEquals(true, kit.get("passed"), "没有 AI 时也能文字确认继续:" + view);
        assertEquals(true, kit.get("textConfirmed"));
        assertEquals(true, kit.get("finishByArrive"), "端上据此改用到达收尾");
        assertEquals(false, kit.get("photoVerified"), "没拍照不算核验");
        verifyNoInteractions(quota);
        verify(visionService, never()).review(anyLong(), anyString(), anyString());
        verify(photoIntents, never()).prepare(any());
    }

    @Test
    void 审核站_作者允许跳过时已同意也能不拍继续() {
        session = running(CHECK_CONFIG.replace("\"xp\":5", "\"xp\":5,\"allowSkip\":true"));
        arm();
        consentGranted(true);
        Map<String, Object> payload = new HashMap<>();
        payload.put("textConfirmed", true);
        when(attemptMapper.selectByIdempotencyKey("check-text-3")).thenReturn(null);
        Map<?, ?> kit = kit(service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "check-text-3", "SUBMIT_PHOTO_RECORD", payload));
        assertEquals(true, kit.get("passed"));
    }

    /** review-1221 #5:冻结配置里没有 allowSkip 键时按模板现行配置补;冻结里写了 false 的不动。 */
    @Test
    void 冻结配置缺allowSkip时按模板现行配置补上() {
        CmsMemberTemplateMapper templates = mock(CmsMemberTemplateMapper.class);
        ReflectionTestUtils.setField(service, "templateMapper", templates);
        com.chengyinhub.business.domain.CmsMemberTemplate live = new com.chengyinhub.business.domain.CmsMemberTemplate();
        live.setAdvancedConfigJson(CHECK_CONFIG.replace("\"xp\":5", "\"xp\":5,\"allowSkip\":true"));
        when(templates.selectCmsMemberTemplateById(TEMPLATE_ID)).thenReturn(live);
        String adopted = service.adoptLiveAllowSkip(CHECK_CONFIG, TEMPLATE_ID);
        org.junit.jupiter.api.Assertions.assertTrue(adopted.contains("\"allowSkip\":true"), adopted);
        String explicitNo = CHECK_CONFIG.replace("\"xp\":5", "\"xp\":5,\"allowSkip\":false");
        assertEquals(explicitNo, service.adoptLiveAllowSkip(explicitNo, TEMPLATE_ID), "作者在冻结里明确写了 false 不改");
        live.setAdvancedConfigJson(CHECK_CONFIG);
        assertEquals(CHECK_CONFIG, service.adoptLiveAllowSkip(CHECK_CONFIG, TEMPLATE_ID), "现行也没允许就不补");
    }

    private void consentGranted(boolean granted) {
        com.chengyinhub.business.service.ConsentGuard guard = mock(com.chengyinhub.business.service.ConsentGuard.class);
        when(guard.hasCurrentAgreement(MEMBER_ID, "photo_model_processing", "object_photo")).thenReturn(granted);
        ReflectionTestUtils.setField(service, "consentGuard", guard);
    }

    // ==================== 留念证据步:拍照与主玩法同开(2026-11-23 实走 14 站没存) ====================

    private static final String OUTCOME_RULES = ",\"outcomeRules\":{\"version\":1,\"pass\":{\"reply\":\"继续\"},\"fail\":{\"reply\":\"再看看\"}}";
    private static final String COMBINED_CONFIG = "{\"schemaVersion\":1,\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"ABC\"},"
            + "\"photoCheck\":{\"enabled\":true,\"title\":\"留个念\",\"mode\":\"RECORD\",\"fallback\":\"pass\",\"xp\":5}" + OUTCOME_RULES + "}";
    private static final String RECORD_ONLY_RULES_CONFIG = "{\"schemaVersion\":1,"
            + "\"photoCheck\":{\"enabled\":true,\"title\":\"留个念\",\"mode\":\"RECORD\",\"fallback\":\"pass\",\"xp\":5}" + OUTCOME_RULES + "}";

    @Test
    void 同开站_主玩法答对即通关_不等留念() {
        session = running(COMBINED_CONFIG);
        arm();
        Map<String, Object> view = answerQa("combined-qa-1");
        assertEquals("COMPLETED", view.get("status"), "主玩法答对就结算通过:" + view);
        assertEquals(true, view.get("readyForBase"), "留念不是通关条件");
        assertEquals(false, kit(view).get("passed"), "还没留念");
        verify(sessionMapper, never()).updateFeedbackStateCas(any());
    }

    @Test
    void 同开站_主玩法过后文字确认留念单独存下并回执() {
        session = running(COMBINED_CONFIG);
        arm();
        when(sessionMapper.updateFeedbackStateCas(any())).thenReturn(1);
        answerQa("combined-qa-2");
        com.fasterxml.jackson.databind.JsonNode decisionBefore = decision();
        assertEquals("PASS", decisionBefore.path("outcome").asText());
        int versionBefore = session.getVersion();
        clearInvocations(attemptMapper);

        Map<String, Object> payload = new HashMap<>();
        payload.put("textConfirmed", true);
        when(attemptMapper.selectByIdempotencyKey("combined-text-1")).thenReturn(null);
        Map<String, Object> view = service.act(MEMBER_ID, SESSION_ID, versionBefore, "combined-text-1",
                "SUBMIT_PHOTO_RECORD", payload);

        Map<?, ?> kit = kit(view);
        assertEquals(true, kit.get("passed"), "文字确认要存下:" + view);
        assertEquals("RECORDED", kit.get("verdict"));
        assertEquals(true, kit.get("textConfirmed"), "回执要说明没拍照");
        assertFalse(kit.containsKey("lastUrl"), "没拍就不能有照片");
        assertEquals(false, kit.get("photoVerified"));
        assertEquals("COMPLETED", view.get("status"), "主玩法的通过不变");
        assertEquals(versionBefore + 1, ((Number) view.get("version")).intValue());
        assertEquals(decisionBefore, decision(), "主玩法结算原样保留");
        verify(sessionMapper).updateFeedbackStateCas(session);
        verify(attemptMapper).insertPlayAttemptLog(any());
        verifyNoInteractions(quota);
    }

    @Test
    void 同开站_主玩法过后交照片也单独存下并核对上传归属() {
        session = running(COMBINED_CONFIG);
        arm();
        when(sessionMapper.updateFeedbackStateCas(any())).thenReturn(1);
        java.util.List<String> verified = new java.util.ArrayList<>();
        ReflectionTestUtils.setField(service, "photoEvidenceVerifier",
                (java.util.function.BiConsumer<String, Long>) (url, member) -> verified.add(member + ":" + url));
        answerQa("combined-qa-3");
        Map<String, Object> payload = new HashMap<>();
        payload.put("imageUrl", "/profile/upload/2026/10/12/0123456789abcdef0123456789abcdef.jpg");
        when(attemptMapper.selectByIdempotencyKey("combined-photo-1")).thenReturn(null);
        Map<String, Object> view = service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "combined-photo-1",
                "SUBMIT_PHOTO_RECORD", payload);
        Map<?, ?> kit = kit(view);
        assertEquals(true, kit.get("passed"));
        assertEquals(false, kit.get("textConfirmed"));
        assertEquals("/profile/upload/2026/10/12/0123456789abcdef0123456789abcdef.jpg", kit.get("lastUrl"));
        assertEquals(java.util.List.of(MEMBER_ID + ":/profile/upload/2026/10/12/0123456789abcdef0123456789abcdef.jpg"), verified);
        assertEquals("COMPLETED", view.get("status"));
    }

    @Test
    void 同开站_留念过期版本不写_存过一次不能再存() {
        session = running(COMBINED_CONFIG);
        arm();
        when(sessionMapper.updateFeedbackStateCas(any())).thenReturn(1);
        answerQa("combined-qa-4");
        Map<String, Object> payload = new HashMap<>();
        payload.put("textConfirmed", true);
        int stale = session.getVersion() - 1;
        when(attemptMapper.selectByIdempotencyKey(anyString())).thenReturn(null);
        org.junit.jupiter.api.Assertions.assertThrows(RuntimeException.class, () -> service.act(MEMBER_ID, SESSION_ID,
                stale, "combined-stale-1", "SUBMIT_PHOTO_RECORD", payload));
        verify(sessionMapper, never()).updateFeedbackStateCas(any());

        service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "combined-text-2", "SUBMIT_PHOTO_RECORD", payload);
        org.junit.jupiter.api.Assertions.assertThrows(IllegalStateException.class, () -> service.act(MEMBER_ID, SESSION_ID,
                session.getVersion(), "combined-text-3", "SUBMIT_PHOTO_RECORD", payload));
        verify(sessionMapper, org.mockito.Mockito.times(1)).updateFeedbackStateCas(any());
    }

    @Test
    void 同开站_先留念再答题仍由主玩法结算() {
        session = running(COMBINED_CONFIG);
        arm();
        Map<String, Object> payload = new HashMap<>();
        payload.put("textConfirmed", true);
        when(attemptMapper.selectByIdempotencyKey("combined-first-1")).thenReturn(null);
        Map<String, Object> first = service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "combined-first-1",
                "SUBMIT_PHOTO_RECORD", payload);
        assertEquals("RUNNING", first.get("status"), "证据步不结算");
        assertEquals(true, kit(first).get("passed"));
        Map<String, Object> view = answerQa("combined-qa-5");
        assertEquals("COMPLETED", view.get("status"));
        assertEquals(true, kit(view).get("passed"));
        verify(sessionMapper, never()).updateFeedbackStateCas(any());
    }

    @Test
    void 单开只记录站_文字确认照旧结算通过_完成后不走留念补存() {
        session = running(RECORD_ONLY_RULES_CONFIG);
        arm();
        Map<String, Object> payload = new HashMap<>();
        payload.put("textConfirmed", true);
        when(attemptMapper.selectByIdempotencyKey(anyString())).thenReturn(null);
        Map<String, Object> view = service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "solo-text-1",
                "SUBMIT_PHOTO_RECORD", payload);
        assertEquals("COMPLETED", view.get("status"), "单开拍照仍是主玩法,文字确认就结算:" + view);
        assertEquals(true, kit(view).get("passed"));
        assertEquals(true, kit(view).get("textConfirmed"));
        assertTrue(session.getStateJson().contains("\"outcome\":\"PASS\""));
        clearInvocations(attemptMapper);
        Map<String, Object> again = service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "solo-text-2",
                "SUBMIT_PHOTO_RECORD", payload);
        assertEquals("COMPLETED", again.get("status"));
        verify(sessionMapper, never()).updateFeedbackStateCas(any());
        verify(attemptMapper, never()).insertPlayAttemptLog(any());
    }

    // ==================== routes16(2026-12-19 真机):按结果分支的拍照站 ====================

    /** 线上 34 个拍照站的形状:outcomeRules v1 + fallback=pass + maxTries=3 + allowSkip。 */
    private static final String R5_PASS_CONFIG = CHECK_CONFIG.replace("\"fallback\":\"retake\"", "\"fallback\":\"pass\",\"allowSkip\":true")
            .replaceFirst("}}$", "}" + OUTCOME_RULES + "}");
    private static final String R5_RETAKE_CONFIG = CHECK_CONFIG.replaceFirst("}}$", "}" + OUTCOME_RULES + "}");

    /* N1:以前第一次没过就 REJECT,整站判没过、通过那句(下一条线索)丢了。机会没用完要留在本站重拍。 */
    @Test
    void 结果分支站_没过但还有机会时留在本站重拍_用完后兜底放行并按通过结算() {
        session = running(R5_PASS_CONFIG);
        arm();
        armR5Evidence();
        modelSays("{\"pass\":false,\"confidence\":90,\"reason\":\"没拍到庙门\"}");

        Map<String, Object> first = act("r5-retry-1");
        assertEquals("RUNNING", first.get("status"), "还有两次机会,不结算:" + first);
        assertEquals(false, kit(first).get("passed"));
        assertEquals("RETRY", kit(first).get("verdict"));
        assertEquals(1, kit(first).get("tries"));
        assertTrue(decision().isMissingNode(), "没结算就不写 gameplayDecision");
        assertFalse(first.containsKey("outcomeFeedback"), "还没判出结果,作者的话一个字都不给");

        assertEquals("RUNNING", act("r5-retry-2").get("status"));
        Map<String, Object> third = act("r5-retry-3");
        Map<?, ?> kit = kit(third);
        assertEquals(true, kit.get("passed"), "机会用完 + fallback=pass:兜底放行:" + third);
        assertEquals("FALLBACK_PASS", kit.get("verdict"));
        assertEquals(true, kit.get("flagged"));
        assertEquals(false, kit.get("photoVerified"), "兜底放行不算核验");
        assertEquals(0, third.get("score"), "兜底放行不发 xp");
        assertEquals("COMPLETED", third.get("status"));
        assertEquals("PASS", decision().path("outcome").asText(), "走作者写的「通过之后」");
        assertEquals("继续", ((Map<?, ?>) third.get("outcomeFeedback")).get("reply"));
        assertEquals(3, r5EvidenceChecks.size(), "每一次重拍都是新动作,各自核对上传归属,不被上一次的结果卡住");
    }

    /* K1:全黑照片 / 审核超时第一次就被放行。降级也要等机会用完。 */
    @Test
    void 结果分支站_第一次降级不放行_机会用完才兜底放行() {
        session = running(R5_PASS_CONFIG);
        arm();
        armR5Evidence();
        modelHasNoKey();

        Map<String, Object> first = act("r5-degraded-1");
        assertEquals(false, kit(first).get("passed"), "第一次降级不能就算过:" + first);
        assertEquals(true, kit(first).get("degraded"));
        assertEquals("RUNNING", first.get("status"));
        assertTrue(decision().isMissingNode());

        act("r5-degraded-2");
        Map<String, Object> third = act("r5-degraded-3");
        assertEquals(true, kit(third).get("passed"));
        assertEquals("FALLBACK_PASS", kit(third).get("verdict"));
        assertEquals("COMPLETED", third.get("status"));
        assertEquals("PASS", decision().path("outcome").asText());
    }

    @Test
    void 结果分支站_兜底不是pass时机会用完才判没过() {
        session = running(R5_RETAKE_CONFIG);
        arm();
        armR5Evidence();
        modelSays("{\"pass\":false,\"confidence\":90,\"reason\":\"不满足\"}");
        assertEquals("RUNNING", act("r5-reject-1").get("status"));
        assertEquals("RUNNING", act("r5-reject-2").get("status"));
        Map<String, Object> third = act("r5-reject-3");
        assertEquals("REJECT", kit(third).get("verdict"));
        assertEquals(false, kit(third).get("passed"));
        assertEquals("FAILED", third.get("status"));
        assertEquals("FAIL", decision().path("outcome").asText());
    }

    @Test
    void 结果分支站_还有机会时拍过就按通过结算() {
        session = running(R5_PASS_CONFIG);
        arm();
        armR5Evidence();
        modelSays("{\"pass\":false,\"confidence\":90,\"reason\":\"偏了\"}");
        act("r5-then-pass-1");
        modelSays("{\"pass\":true,\"confidence\":90,\"reason\":\"拍到了\"}");
        Map<String, Object> second = act("r5-then-pass-2");
        assertEquals("PASS", kit(second).get("verdict"));
        assertEquals("COMPLETED", second.get("status"));
        assertEquals("PASS", decision().path("outcome").asText());
    }

    /* K1/N8:作者勾了 allowSkip(fail 文案写着「或跳过」),不拍照也能当场跳过,并摆出作者写的通过那句。 */
    @Test
    void 作者允许跳过的拍照站_不拍照当场跳过_0分并摆通过那句() {
        session = running(R5_PASS_CONFIG);
        arm();
        when(attemptMapper.selectByIdempotencyKey(anyString())).thenReturn(null);
        Map<?, ?> before = kit(service.state(MEMBER_ID, SESSION_ID));
        assertEquals(true, before.get("allowSkip"));
        assertEquals(true, before.get("canSkip"), "作者允许:不用先拍失败");

        Map<String, Object> payload = new HashMap<>();
        payload.put("game", "photoCheck");
        Map<String, Object> view = service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "photo-skip-1",
                "SKIP_SENSOR_STATION", payload);
        Map<?, ?> kit = kit(view);
        assertEquals("COMPLETED", view.get("status"), "跳过即走完这一站:" + view);
        assertEquals(false, kit.get("canSkip"), "跳过之后不再许跳");
        assertTrue(session.getStateJson().contains("\"skipped\":true"), session.getStateJson());
        assertEquals(false, kit.get("photoVerified"));
        assertEquals(0, view.get("score"), "跳过不发 xp");
        assertEquals(true, view.get("readyForBase"));
        assertEquals("SKIPPED", decision().path("outcome").asText(), "结算仍是跳过");
        Map<?, ?> feedback = (Map<?, ?>) view.get("outcomeFeedback");
        assertEquals("PASS", feedback.get("outcome"), "作者授权的跳过摆通过那句(去路),不是「这一站已跳过」");
        assertEquals("继续", feedback.get("reply"));
        assertEquals(true, feedback.get("skipped"));
        assertTrue(session.getStateJson().contains("\"skipVia\":\"AUTHOR\""), session.getStateJson());
        verifyNoInteractions(quota);
        verify(visionService, never()).review(anyLong(), anyString(), anyString());
        verify(photoIntents, never()).prepare(any());
    }

    @Test
    void 作者没允许跳过的拍照站_不能跳() {
        session = running(R5_RETAKE_CONFIG);
        arm();
        when(attemptMapper.selectByIdempotencyKey(anyString())).thenReturn(null);
        assertEquals(false, kit(service.state(MEMBER_ID, SESSION_ID)).get("canSkip"));
        assertEquals(false, kit(service.state(MEMBER_ID, SESSION_ID)).get("allowSkip"));
        Map<String, Object> payload = new HashMap<>();
        payload.put("game", "photoCheck");
        org.junit.jupiter.api.Assertions.assertThrows(IllegalStateException.class, () -> service.act(MEMBER_ID, SESSION_ID,
                session.getVersion(), "photo-skip-off", "SKIP_SENSOR_STATION", payload));
        verify(sessionMapper, never()).updateStateCas(any());
    }

    /** 拍照只是另一个主玩法之后的证据步时不许跳:跳过会把主玩法一起结算掉。 */
    @Test
    void 证据步拍照不能跳过() {
        session = running(COMBINED_CONFIG.replace("\"mode\":\"RECORD\",", "\"mode\":\"RECORD\",\"allowSkip\":true,"));
        arm();
        when(attemptMapper.selectByIdempotencyKey(anyString())).thenReturn(null);
        assertEquals(false, kit(service.state(MEMBER_ID, SESSION_ID)).get("canSkip"));
        Map<String, Object> payload = new HashMap<>();
        payload.put("game", "photoCheck");
        org.junit.jupiter.api.Assertions.assertThrows(IllegalStateException.class, () -> service.act(MEMBER_ID, SESSION_ID,
                session.getVersion(), "evidence-skip", "SKIP_SENSOR_STATION", payload));
    }

    /* 所有路线:审核站(含按结果分支的站)拒了照片处理同意,文字确认「不拍照，继续」照常结算通过。 */
    @Test
    void 结果分支审核站_文字确认不拍照继续即按通过结算() {
        session = running(R5_PASS_CONFIG);
        arm();
        Map<String, Object> payload = new HashMap<>();
        payload.put("textConfirmed", true);
        when(attemptMapper.selectByIdempotencyKey("r5-text-1")).thenReturn(null);
        Map<String, Object> view = service.act(MEMBER_ID, SESSION_ID, session.getVersion(), "r5-text-1",
                "SUBMIT_PHOTO_RECORD", payload);
        assertEquals("COMPLETED", view.get("status"), "" + view);
        assertEquals(true, kit(view).get("textConfirmed"));
        assertEquals(false, kit(view).get("photoVerified"));
        assertEquals("PASS", decision().path("outcome").asText());
        verifyNoInteractions(quota);
    }

    private com.fasterxml.jackson.databind.JsonNode decision() {
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().readTree(session.getStateJson()).path("gameplayDecision");
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private Map<String, Object> answerQa(String key) {
        when(attemptMapper.selectByIdempotencyKey(key)).thenReturn(null);
        Map<String, Object> payload = new HashMap<>();
        payload.put("input", "abc");
        return service.act(MEMBER_ID, SESSION_ID, session.getVersion(), key, "SUBMIT_QA", payload);
    }

    // ==================== 脚手架 ====================

    /** 往 CHECK_CONFIG 的 photoCheck 段里追加取景轮廓字段，其余真值不动。 */
    private static String withFrame(String frameFields) {
        return CHECK_CONFIG.replace("\"minConfidence\":60", frameFields + ",\"minConfidence\":60");
    }

    private void assertNoNewPhotoEffects() {
        verifyNoInteractions(quota);
        verify(visionService, never()).review(anyLong(), anyString(), anyString());
        verify(photoIntents, never()).prepare(any());
        verify(photoIntents, never()).executeOnce(anyLong(), anyLong(), anyString());
        verify(photoIntents, never()).markApplied(anyLong(), anyString(), anyLong());
        verify(sessionMapper, never()).updateStateCas(any());
        verify(attemptMapper, never()).insertPlayAttemptLog(any());
    }

    /**
     * 按结果分支的站交照片前,actPhoto 先在任何事务之外核对上传归属(photoEvidenceVerifier,生产里是 OSS HEAD)。
     * 单测没有 OSS 环境:换成只记账的核对,并断言每一次提交都真核过(与 AdvancedGameRuntimeServiceImplTest 的 r5 拍照同口径)。
     */
    private final java.util.List<String> r5EvidenceChecks = new java.util.ArrayList<>();

    private void armR5Evidence() {
        ReflectionTestUtils.setField(service, "photoEvidenceVerifier",
                (java.util.function.BiConsumer<String, Long>) (url, member) -> {
                    assertEquals(MEMBER_ID, member);
                    r5EvidenceChecks.add(url);
                });
    }

    private void arm() {
        when(sessionMapper.selectAccessibleById(SESSION_ID, MEMBER_ID)).thenReturn(session);
        when(sessionMapper.updateStateCas(any())).thenReturn(1);
    }

    /** 假视觉模型:chatVision 直接回固定文本,不碰 HTTP。 */
    private void modelSays(String answer) {
        ReflectionTestUtils.setField(visionService, "visionClient", new LlmClient() {
            @Override
            public String name() {
                return "stub";
            }

            @Override
            public String chat(String systemPrompt, String userPrompt) {
                throw new UnsupportedOperationException("photoCheck 只能走视觉通道");
            }

            @Override
            public String chatVision(String systemPrompt, String imageUrl, String userPrompt) {
                return answer;
            }
        });
    }

    /** 真 OpenAiCompatibleLlmClient + 空 key:调用在发 HTTP 之前就抛「未配置 apiKey」。 */
    private void modelHasNoKey() {
        ReflectionTestUtils.setField(visionService, "visionClient",
                new OpenAiCompatibleLlmClient("vision", "https://dashscope.aliyuncs.com/compatible-mode/v1",
                        "", "qwen-vl-max", true, 3000));
    }

    private Map<String, Object> act(String key) {
        return submit(key, new HashMap<>());
    }

    private Map<String, Object> actWithScore(String key, String score) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("score", score);
        return submit(key, payload);
    }

    private Map<String, Object> submit(String key, Map<String, Object> payload) {
        when(attemptMapper.selectByIdempotencyKey(key)).thenReturn(null);
        payload.put("imageUrl", "/profile/upload/2026/10/12/0123456789abcdef0123456789abcdef.jpg");
        return service.act(MEMBER_ID, SESSION_ID, session.getVersion(), key, "SUBMIT_PHOTO_CHECK", payload);
    }

    private Map<?, ?> kit(Map<String, Object> view) {
        return (Map<?, ?>) ((Map<?, ?>) view.get("playKit")).get("photoCheck");
    }

    private GameRuntimeSession running(String config) {
        GameRuntimeSession fresh = new GameRuntimeSession();
        fresh.setId(SESSION_ID);
        fresh.setActivityId(ACTIVITY_ID);
        fresh.setTopicId(TOPIC_ID);
        fresh.setNodeId(NODE_ID);
        fresh.setTemplateId(TEMPLATE_ID);
        fresh.setOwnerType(GameRuntimeSession.OWNER_PLAYER);
        fresh.setOwnerId(MEMBER_ID);
        fresh.setConfigSnapshotJson(config);
        fresh.setStateJson("{}");
        fresh.setStatus(GameRuntimeSession.STATUS_RUNNING);
        fresh.setVersion(0);
        fresh.setScore(0);
        fresh.setStartedAt(new Date());
        return fresh;
    }

    private static byte[] jpeg(int width, int height) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB), "jpeg", out);
        return out.toByteArray();
    }

    private static void deleteRecursively(File file) {
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) {
                deleteRecursively(child);
            }
        }
        file.delete();
    }
}
