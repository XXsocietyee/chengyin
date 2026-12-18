package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.creator.CreatorTemplateService;
import com.chengyinhub.business.creator.MiniTemplateCompiler;
import com.chengyinhub.business.creator.MiniTemplateRequest;
import com.chengyinhub.business.creator.WalkSaveRequest;
import com.chengyinhub.business.creator.domain.CreatorTemplateLineage;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.dto.CmsTemplatePublishRequest;
import com.chengyinhub.business.domain.dto.CreatorProfileApplyDTO;
import com.chengyinhub.business.domain.dto.TopicCreateDTO;
import com.chengyinhub.business.domain.dto.TopicUpdateDTO;
import com.chengyinhub.business.domain.vo.TopicBundleSubmitResultVO;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.ICreatorCenterService;
import com.chengyinhub.business.service.support.TopicLocationContract;
import com.chengyinhub.common.annotation.Anonymous;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.ip.IpUtils;
import com.chengyinhub.system.service.ISysConfigService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * P3 创作者中心接口 + be-creators(bet ⑤)迷你模板 / 以走代编。合同:docs/api/mini-template.md。
 *
 * <p>迷你模板不另立发布器:本控制器只把紧凑载荷编译({@link MiniTemplateCompiler})后,
 * 原样调用既有的节点玩法草稿口与 V2 主题建题/改题口,内容安全、额度、封面、审核与修订全由原链路裁决;
 * 成功后才记录血缘。新接口全部挂在 {@code feature.flag.miniTemplate}(默认关)之后。
 */
@RestController
@Tag(name = "P3创作者中心")
@RequestMapping("/api/creator")
public class ApiCreatorCenterController extends BaseController {

    static final String FLAG_KEY = "feature.flag.miniTemplate";

    @Autowired
    private ICreatorCenterService creatorCenterService;

    @Autowired
    private ISysConfigService configService;

    @Autowired
    private CreatorTemplateService creatorTemplateService;

    @Autowired
    private ICmsTopicService cmsTopicService;

    /** 既有节点玩法草稿口(同一内容安全闸)。 */
    @Autowired
    private ApiTemplateController templateController;

    /** 既有 V2 主题建题/改题口(额度、封面、内容安全、审核、修订)。 */
    @Autowired
    private ApiTopicController topicController;

    @Operation(summary = "创作者中心")
    @PostMapping("/center")
    public AjaxResult center() {
        Long memberId;
        try {
            memberId = getAppUserId();
        } catch (Exception e) {
            return error("请先登录");
        }
        return success(creatorCenterService.getCenter(memberId));
    }

    @Operation(summary = "申请成为创作者")
    @PostMapping("/apply")
    public AjaxResult apply(CreatorProfileApplyDTO request) {
        Long memberId;
        try {
            memberId = getAppUserId();
        } catch (Exception e) {
            return error("请先登录");
        }
        return success(creatorCenterService.apply(memberId, request));
    }

    // ───────────────────────── 迷你模板 ─────────────────────────

    @Operation(summary = "迷你模板校验(不写库)")
    @PostMapping("/mini-template/validate")
    public AjaxResult miniValidate(@RequestBody(required = false) MiniTemplateRequest request) {
        return guarded(memberId -> {
            List<Map<String, Object>> issues = issueMaps(MiniTemplateCompiler.validate(request));
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("valid", issues.isEmpty());
            data.put("issues", issues);
            return success(data);
        });
    }

    @Operation(summary = "迷你模板保存/提交审核(经既有发布链)")
    @PostMapping("/mini-template/submit")
    public AjaxResult miniSubmit(@RequestBody(required = false) MiniTemplateRequest request) {
        return guarded(memberId -> {
            List<Map<String, Object>> issues = issueMaps(MiniTemplateCompiler.validate(request));
            if (!issues.isEmpty()) {
                return new AjaxResult(400, String.valueOf(issues.get(0).get("message")),
                        Collections.singletonMap("issues", issues));
            }
            if (request.getRequestId() == null || request.getRequestId().isBlank()) {
                return new AjaxResult(400, "缺少 requestId");
            }
            if (request.getTopicId() != null) creatorTemplateService.requireOwnMini(memberId, request.getTopicId());
            creatorTemplateService.requireOwnWalkForSubmit(memberId, request.getTrackDraftId());
            String requestId = request.getRequestId().trim();
            if (!requestId.matches("[A-Za-z0-9._:-]{8,64}")) return new AjaxResult(400, "requestId 不合法");
            request.setRequestId(requestId);
            if (request.getTopicId() == null) {
                // 同号重放:血缘行 uk(member_id, request_id) 是幂等真源,命中即回原结果,不再建题。
                CreatorTemplateLineage prior = creatorTemplateService.lineageByRequest(memberId, requestId);
                if (prior != null) return success(replayed(prior));
            }
            // 草稿口 → V2 建题 → 城市 → 血缘在同一事务;任一步非 200 或血缘唯一键冲突都整体回滚。
            return creatorTemplateService.inWriteTransaction(() -> submitOnce(memberId, request));
        });
    }

    /** 一次完整提交:各站玩法草稿 → V2 主题 → 城市 → 血缘。在回执事务内执行,任何一步失败整体回滚。 */
    AjaxResult submitOnce(Long memberId, MiniTemplateRequest request) {
        List<Long> templateIds = new ArrayList<>();
        List<Map<String, Object>> stopsOut = new ArrayList<>();
        for (int i = 0; i < request.getStops().size(); i++) {
            CmsTemplatePublishRequest stopTemplate = MiniTemplateCompiler.compileStopTemplate(request, i);
            AjaxResult saved = templateController.draft(stopTemplate);
            Long templateId = ok(saved) ? Convert.toLong(saved.get(AjaxResult.DATA_TAG), null) : null;
            if (templateId == null || templateId <= 0) return stageError(saved, "TEMPLATE", i);
            templateIds.add(templateId);
            Map<String, Object> stop = new LinkedHashMap<>();
            stop.put("index", i);
            stop.put("templateId", templateId);
            stopsOut.add(stop);
        }
        TopicCreateDTO dto = MiniTemplateCompiler.compileTopic(request, templateIds);
        AjaxResult topicResult = dto instanceof TopicUpdateDTO
                ? topicController.updateTopicV2((TopicUpdateDTO) dto)
                : topicController.createTopicV2(dto);
        if (!ok(topicResult)) return stageError(topicResult, "TOPIC", null);
        Object topicData = topicResult.get(AjaxResult.DATA_TAG);
        Long topicId;
        String reviewState = null;
        boolean published = false;
        if (topicData instanceof TopicBundleSubmitResultVO) {
            TopicBundleSubmitResultVO vo = (TopicBundleSubmitResultVO) topicData;
            topicId = vo.getTopicId();
            reviewState = vo.getReviewState();
            published = vo.isPublished();
        } else if (topicData instanceof Map) {
            topicId = Convert.toLong(((Map<?, ?>) topicData).get("topicId"), null);
        } else {
            topicId = Convert.toLong(topicData, null);
        }
        if (topicId == null || topicId <= 0) return stageError(topicResult, "TOPIC", null);
        applyCityCode(topicId, request.getCityCode());
        CreatorTemplateLineage lineage = creatorTemplateService.recordMiniTemplate(memberId, topicId, request);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("topicId", topicId);
        data.put("mode", MiniTemplateCompiler.mode(request));
        data.put("message", topicResult.get(AjaxResult.MSG_TAG));
        data.put("reviewState", MiniTemplateCompiler.MODE_DRAFT.equals(MiniTemplateCompiler.mode(request))
                ? "DRAFT" : reviewState);
        data.put("published", published);
        data.put("stops", stopsOut);
        data.put("lineage", CreatorTemplateService.lineageView(lineage));
        return success(data);
    }

    /** 主题请求没有城市字段;城市是迷你模板的显式事实,按既有 adcode 合同写回(只在变化时写)。 */
    private void applyCityCode(Long topicId, String rawCityCode) {
        String cityCode = TopicLocationContract.cityCode(rawCityCode, "cityCode");
        if (cityCode == null) return;
        CmsTopic current = cmsTopicService.selectCmsTopicById(topicId);
        if (current == null || cityCode.equals(current.getCityCode())) return;
        CmsTopic patch = new CmsTopic();
        patch.setId(topicId);
        patch.setCityCode(cityCode);
        if (cmsTopicService.updateCmsTopic(patch) != 1) throw new IllegalStateException("城市保存失败");
    }

    @Operation(summary = "迷你模板复刻开关(仅作者)")
    @PostMapping("/mini-template/allow-forks")
    public AjaxResult miniAllowForks(@RequestBody(required = false) Map<String, Object> body) {
        return guarded(memberId -> {
            Long topicId = Convert.toLong(body == null ? null : body.get("topicId"), null);
            Object allow = body == null ? null : body.get("allowForks");
            if (topicId == null || topicId <= 0 || !(allow instanceof Boolean)) {
                return new AjaxResult(400, "缺少 topicId 或 allowForks");
            }
            return success(creatorTemplateService.setAllowForks(memberId, topicId, (Boolean) allow));
        });
    }

    // ───────────────────────── 以走代编 ─────────────────────────

    @Operation(summary = "以走代编定位授权(独立同意/撤回)")
    @PostMapping("/walk/consent")
    public AjaxResult walkConsent(@RequestBody(required = false) Map<String, Object> body, HttpServletRequest http) {
        return guarded(memberId -> success(creatorTemplateService.recordWalkConsent(memberId,
                body == null ? null : String.valueOf(body.get("event")),
                body == null || body.get("requestId") == null ? null : String.valueOf(body.get("requestId")),
                IpUtils.getIpAddr(http))));
    }

    @Operation(summary = "以走代编定位授权状态")
    @PostMapping("/walk/consent-status")
    public AjaxResult walkConsentStatus() {
        return guarded(memberId -> success(creatorTemplateService.walkConsentStatus(memberId)));
    }

    @Operation(summary = "保存一次行走(服务端抽稀)")
    @PostMapping("/walk/save")
    public AjaxResult walkSave(@RequestBody(required = false) WalkSaveRequest request) {
        return guarded(memberId -> {
            if (request == null) return new AjaxResult(400, "请求体不能为空");
            return success(creatorTemplateService.saveWalk(memberId, request));
        });
    }

    @Operation(summary = "我的行走草稿")
    @PostMapping("/walk/list")
    public AjaxResult walkList() {
        return guarded(memberId -> success(creatorTemplateService.listWalks(memberId)));
    }

    @Operation(summary = "行走草稿详情(含抽稀折线)")
    @PostMapping("/walk/detail")
    public AjaxResult walkDetail(@RequestBody(required = false) Map<String, Object> body) {
        return guarded(memberId -> success(creatorTemplateService.walkDetail(memberId, trackDraftId(body))));
    }

    @Operation(summary = "删除行走草稿(清空几何)")
    @PostMapping("/walk/delete")
    public AjaxResult walkDelete(@RequestBody(required = false) Map<String, Object> body) {
        return guarded(memberId -> {
            creatorTemplateService.deleteWalk(memberId, trackDraftId(body));
            return success();
        });
    }

    @Operation(summary = "行走 → 迷你模板预填(不写库)")
    @PostMapping("/walk/to-mini")
    public AjaxResult walkToMini(@RequestBody(required = false) Map<String, Object> body) {
        return guarded(memberId -> success(creatorTemplateService.walkToMini(memberId, trackDraftId(body))));
    }

    // ───────────────────────── 复刻与署名 ─────────────────────────

    @Operation(summary = "复刻迷你模板到我的城市(经既有采用复制链)")
    @PostMapping("/fork")
    public AjaxResult fork(@RequestBody(required = false) Map<String, Object> body) {
        return guarded(memberId -> {
            Long sourceTopicId = Convert.toLong(body == null ? null : body.get("sourceTopicId"), null);
            String targetCityCode = body == null || body.get("targetCityCode") == null
                    ? null : String.valueOf(body.get("targetCityCode"));
            String requestId = body == null || body.get("requestId") == null ? null : String.valueOf(body.get("requestId")).trim();
            if (requestId == null || requestId.isEmpty()) return new AjaxResult(400, "缺少 requestId");
            if (!requestId.matches("[A-Za-z0-9._:-]{8,64}")) return new AjaxResult(400, "requestId 不合法");
            CreatorTemplateLineage prior = creatorTemplateService.lineageByRequest(memberId, requestId);
            if (prior != null) return success(replayed(prior));
            return success(creatorTemplateService.fork(memberId, sourceTopicId, targetCityCode, requestId));
        });
    }

    @Operation(summary = "署名链与运行城市(游客可读已发布)")
    @Anonymous
    @PostMapping("/fork/credits")
    public AjaxResult forkCredits(@RequestBody(required = false) Map<String, Object> body) {
        return guardedViewer(viewer -> success(creatorTemplateService.credits(viewer,
                Convert.toLong(body == null ? null : body.get("topicId"), null))));
    }

    // ───────────────────────── 创作者页 ─────────────────────────

    @Operation(summary = "创作者页统计(游客可读公开数)")
    @Anonymous
    @PostMapping("/stats")
    public AjaxResult stats(@RequestBody(required = false) Map<String, Object> body) {
        return guardedViewer(viewer -> {
            Long memberId = Convert.toLong(body == null ? null : body.get("memberId"), null);
            if (memberId == null) {
                if (viewer == null) return new AjaxResult(401, "请先登录");
                memberId = viewer;
            }
            return success(creatorTemplateService.stats(viewer, memberId));
        });
    }

    @Operation(summary = "我的模板 / 复刻自我")
    @PostMapping("/templates")
    public AjaxResult templates(@RequestBody(required = false) Map<String, Object> body) {
        return guarded(memberId -> success(creatorTemplateService.templates(memberId,
                body == null || body.get("tab") == null ? null : String.valueOf(body.get("tab")))));
    }

    // ───────────────────────── helpers ─────────────────────────

    interface MemberAction {
        AjaxResult run(Long memberId);
    }

    /** 开关 → 登录 → 业务;业务闸的 ServiceException 原样转成 code/msg,参数错转 400。 */
    AjaxResult guarded(MemberAction action) {
        if (!featureOn()) {
            return new AjaxResult(404, "功能未开放", Collections.singletonMap("feature", "miniTemplate"));
        }
        Long memberId;
        try {
            memberId = getAppUserId();
        } catch (Exception e) {
            return new AjaxResult(401, "请先登录");
        }
        if (memberId == null || memberId <= 0) return new AjaxResult(401, "请先登录");
        try {
            return action.run(memberId);
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        } catch (org.springframework.dao.DuplicateKeyException e) {
            return new AjaxResult(409, "原请求结果待确认，请稍后用同一 requestId 重试");
        } catch (IllegalArgumentException e) {
            return new AjaxResult(400, e.getMessage());
        }
    }

    /** 游客可读口:开关照旧生效;viewer 为 null 表示未登录,由业务层决定可见范围。 */
    AjaxResult guardedViewer(MemberAction action) {
        if (!featureOn()) {
            return new AjaxResult(404, "功能未开放", Collections.singletonMap("feature", "miniTemplate"));
        }
        Long viewer;
        try {
            viewer = getAppUserId();
        } catch (Exception e) {
            viewer = null;
        }
        if (viewer != null && viewer <= 0) viewer = null;
        try {
            return action.run(viewer);
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        } catch (org.springframework.dao.DuplicateKeyException e) {
            return new AjaxResult(409, "原请求结果待确认，请稍后用同一 requestId 重试");
        } catch (IllegalArgumentException e) {
            return new AjaxResult(400, e.getMessage());
        }
    }

    boolean featureOn() {
        try {
            return NpcFeatureFlags.flagOn(configService.selectConfigByKey(FLAG_KEY));
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** 同号重放的回包:原主题号与血缘,标记 replayed。 */
    static Map<String, Object> replayed(CreatorTemplateLineage prior) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("topicId", prior.getTopicId());
        data.put("replayed", true);
        data.put("lineage", CreatorTemplateService.lineageView(prior));
        return data;
    }

    private static Long trackDraftId(Map<String, Object> body) {
        return Convert.toLong(body == null ? null : body.get("trackDraftId"), null);
    }

    private static boolean ok(AjaxResult result) {
        return result != null && Integer.valueOf(200).equals(result.get(AjaxResult.CODE_TAG));
    }

    private static AjaxResult stageError(AjaxResult upstream, String stage, Integer stopIndex) {
        Object code = upstream == null ? null : upstream.get(AjaxResult.CODE_TAG);
        Object msg = upstream == null ? null : upstream.get(AjaxResult.MSG_TAG);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("stage", stage);
        if (stopIndex != null) data.put("stopIndex", stopIndex);
        int status = code instanceof Integer && (Integer) code != 200 ? (Integer) code : 500;
        return new AjaxResult(status, msg == null ? "保存失败，请稍后重试" : String.valueOf(msg), data);
    }

    private static List<Map<String, Object>> issueMaps(List<MiniTemplateCompiler.Issue> issues) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (MiniTemplateCompiler.Issue issue : issues) out.add(issue.toMap());
        return out;
    }
}
