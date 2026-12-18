package com.chengyinhub.business.creator;

import com.chengyinhub.business.creator.domain.CreatorTemplateLineage;
import com.chengyinhub.business.creator.mapper.CreatorTemplateLineageMapper;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.ConsentRecord;
import com.chengyinhub.business.domain.TrackDraft;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.vo.TopicContentRevisionView;
import com.chengyinhub.business.mapper.TrackDraftMapper;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.business.service.ITopicContentRevisionService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.support.TopicLocationContract;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.config.ComplianceProperties;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.geo.CoordSys;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import com.chengyinhub.common.utils.geo.Wgs84Point;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * be-creators 业务:以走代编草稿(复用 track_draft + consent_record)与迷你模板血缘(creator_template_lineage)。
 *
 * <p>内容发布不在这里:迷你模板经 {@link MiniTemplateCompiler} 编译后走既有 /api/template/draft 与
 * /api/topic/v2/create|update,本类只在既有链路成功后记录血缘。
 */
@Service
public class CreatorTemplateService {

    /** 以走代编的独立定位授权场景(consent_record.scene),与漫游定位授权互不替代。 */
    public static final String WALK_CONSENT_SCENE = "walk_record_location";
    static final String PRIVACY_DOC = "privacy_policy";
    public static final int MAX_WALK_STOPS = 5;

    private static final ObjectMapper JSON = new ObjectMapper();

    @Autowired
    private CreatorTemplateLineageMapper lineageMapper;

    @Autowired
    private TrackDraftMapper trackDraftMapper;

    @Autowired
    private IConsentRecordService consentRecordService;

    @Autowired
    private ComplianceProperties complianceProperties;

    @Autowired
    private ICmsTopicService cmsTopicService;

    @Autowired
    private ITopicContentRevisionService contentRevisionService;

    @Autowired
    private IUmsMemberService umsMemberService;

    /** 署名链最多回溯的层数(防环与防超长链)。 */
    public static final int MAX_CHAIN = 16;

    // ───────────────────────── 以走代编:独立定位授权 ─────────────────────────

    public Map<String, Object> walkConsentStatus(Long memberId) {
        String version = privacyVersion();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("agreed", consentRecordService.hasCurrentAgreement(memberId, PRIVACY_DOC, WALK_CONSENT_SCENE, version));
        data.put("docVersion", version);
        return data;
    }

    /** AGREE / REVOKE。REVOKE 在同一事务里清空本人全部以走代编几何。requestId 幂等由 consent_record 唯一键保证。 */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> recordWalkConsent(Long memberId, String event, String requestId, String ip) {
        String ev = event == null ? "" : event.trim().toUpperCase(Locale.ROOT);
        if (!"AGREE".equals(ev) && !"REVOKE".equals(ev)) {
            throw new ServiceException("event 只能是 AGREE / REVOKE", 400);
        }
        if (requestId == null || !requestId.matches("[A-Za-z0-9._:-]{8,64}")) {
            throw new ServiceException("requestId 不合法", 400);
        }
        String version = privacyVersion();
        consentRecordService.record(memberId, PRIVACY_DOC, version, WALK_CONSENT_SCENE, ev, requestId, ip);
        int purged = "REVOKE".equals(ev) ? trackDraftMapper.purgeWalkDraftsByMember(memberId) : 0;
        ConsentRecord latest = consentRecordService.latest(memberId, PRIVACY_DOC, WALK_CONSENT_SCENE);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("agreed", "AGREE".equals(ev));
        data.put("docVersion", version);
        data.put("occurredAt", isoUtc(latest == null ? new Date() : latest.getOccurredAt()));
        data.put("purgedDrafts", purged);
        return data;
    }

    // ───────────────────────── 以走代编:草稿 ─────────────────────────

    /** 保存一次行走。原始点只在内存里抽稀;落库的是 ≤500 点的 WGS-84 折线与 ≤5 个停靠点。 */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> saveWalk(Long memberId, WalkSaveRequest request) {
        if (request == null) throw new ServiceException("请求体不能为空", 400);
        if (!consentRecordService.hasCurrentAgreement(memberId, PRIVACY_DOC, WALK_CONSENT_SCENE, privacyVersion())) {
            throw new ServiceException("请先同意记录行走轨迹", 403);
        }
        CoordSys coordSys = MiniTemplateCompiler.coordSys(request.getCoordSystem());
        WalkTrackSimplifier.Result simplified;
        try {
            simplified = WalkTrackSimplifier.simplify(request.getPoints(), coordSys);
        } catch (IllegalArgumentException e) {
            throw new ServiceException(e.getMessage(), 400);
        }
        List<WalkSaveRequest.WalkStop> stops = request.getStops() == null
                ? Collections.<WalkSaveRequest.WalkStop>emptyList() : request.getStops();
        if (stops.size() > MAX_WALK_STOPS) throw new ServiceException("停靠点最多 5 个", 400);
        List<Map<String, Object>> waypoints = new ArrayList<>();
        for (int i = 0; i < stops.size(); i++) {
            WalkSaveRequest.WalkStop stop = stops.get(i);
            if (stop == null) throw new ServiceException("第 " + (i + 1) + " 个停靠点为空", 400);
            GeoCoordinates.Parsed parsed = GeoCoordinates.parse(stop.getLng(), stop.getLat(), coordSys);
            if (!parsed.clean()) throw new ServiceException("第 " + (i + 1) + " 个停靠点坐标无效", 400);
            Map<String, Object> w = new LinkedHashMap<>();
            w.put("lng", round7(parsed.point().lng()));
            w.put("lat", round7(parsed.point().lat()));
            w.put("name", limit(stop.getName(), 30));
            w.put("note", limit(stop.getNote(), 100));
            w.put("seq", i + 1);
            waypoints.add(w);
        }
        int duration = request.getDurationS() == null ? 0 : request.getDurationS();
        if (duration < 0 || duration > 86400) throw new ServiceException("用时不合法", 400);
        Date now = new Date();
        TrackDraft draft = new TrackDraft();
        draft.setMemberId(memberId);
        draft.setName(limit(request.getName(), 60));
        draft.setPolyline(writeJson(toPairs(simplified.getPoints())));
        draft.setDistanceM(simplified.getDistanceM());
        draft.setDurationS(duration);
        draft.setWaypointJson(writeJson(waypoints));
        draft.setCreatedAt(now);
        draft.setUpdatedAt(now);
        if (trackDraftMapper.insertWalkDraft(draft) != 1 || draft.getId() == null) {
            throw new IllegalStateException("行走草稿保存失败");
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("trackDraftId", draft.getId());
        data.put("pointCount", simplified.getInputCount());
        data.put("storedPointCount", simplified.getPoints().size());
        data.put("distanceM", simplified.getDistanceM());
        data.put("durationS", duration);
        data.put("stops", waypoints.size());
        return data;
    }

    public List<Map<String, Object>> listWalks(Long memberId) {
        List<Map<String, Object>> rows = new ArrayList<>();
        for (TrackDraft d : trackDraftMapper.selectWalkDraftsByMember(memberId)) {
            rows.add(walkRow(d));
        }
        return rows;
    }

    public Map<String, Object> walkDetail(Long memberId, Long id) {
        TrackDraft d = requireWalk(memberId, id);
        Map<String, Object> row = walkRow(d);
        row.put("coordSystem", "WGS84");
        row.put("polyline", readJson(d.getPolyline(), new TypeReference<List<List<Double>>>() { },
                Collections.<List<Double>>emptyList()));
        row.put("stops", readStops(d));
        return row;
    }

    /** 删除 = 清空几何与停靠点。已删再删仍返回成功(幂等),他人或不存在 → 403。 */
    @Transactional(rollbackFor = Exception.class)
    public void deleteWalk(Long memberId, Long id) {
        requireWalk(memberId, id);
        trackDraftMapper.purgeWalkDraft(id, memberId);
    }

    /** 行走 → 迷你模板预填(不写库)。 */
    public Map<String, Object> walkToMini(Long memberId, Long id) {
        TrackDraft d = requireWalk(memberId, id);
        List<Map<String, Object>> stops = new ArrayList<>();
        for (Map<String, Object> w : readStops(d)) {
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("name", w.get("name"));
            s.put("lng", w.get("lng"));
            s.put("lat", w.get("lat"));
            s.put("task", null);
            stops.add(s);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("trackDraftId", d.getId());
        data.put("coordSystem", "WGS84");
        data.put("title", d.getName());
        data.put("stops", stops);
        data.put("routeGeometry", readJson(d.getPolyline(), new TypeReference<List<List<Double>>>() { },
                Collections.<List<Double>>emptyList()));
        return data;
    }

    private TrackDraft requireWalk(Long memberId, Long id) {
        if (id == null || id <= 0) throw new ServiceException("缺少 trackDraftId", 400);
        TrackDraft d = trackDraftMapper.selectWalkDraft(id, memberId);
        if (d == null) throw new ServiceException("无权操作", 403);
        if (Integer.valueOf(2).equals(d.getStatus())) {
            // 已删除的行只对 delete 幂等;读取一律当作不存在。
            throw new ServiceException("草稿已删除", 404);
        }
        return d;
    }

    /** 迷你模板提交前的 trackDraftId 归属检查(必须是本人未删除的 WALK 行)。 */
    public void requireOwnWalkForSubmit(Long memberId, Long trackDraftId) {
        if (trackDraftId == null) return;
        requireWalk(memberId, trackDraftId);
    }

    // ───────────────────────── 迷你模板血缘 ─────────────────────────

    /** 同一会员同一 requestId 已写过的血缘行(幂等重放的真源);没有返回 null。 */
    public CreatorTemplateLineage lineageByRequest(Long memberId, String requestId) {
        if (memberId == null || requestId == null || requestId.isBlank()) return null;
        return lineageMapper.selectByMemberRequest(memberId, requestId);
    }

    /**
     * 把一次多步写(草稿口 → V2 建题 → 城市 → 血缘)放进同一事务:回包非 200 即整体回滚,
     * 抛出的异常(含血缘唯一键冲突)同样回滚。被调用的既有服务按 REQUIRED 传播加入本事务。
     */
    @Transactional(rollbackFor = Exception.class)
    public AjaxResult inWriteTransaction(java.util.function.Supplier<AjaxResult> write) {
        AjaxResult result = write.get();
        if (result == null || !Integer.valueOf(200).equals(result.get(AjaxResult.CODE_TAG))) {
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        }
        return result;
    }

    public CreatorTemplateLineage lineage(Long topicId) {
        return topicId == null ? null : lineageMapper.selectByTopicId(topicId);
    }

    /** 编辑/重提只允许本人的迷你模板,防止借迷你入口改写非迷你主题。 */
    public CreatorTemplateLineage requireOwnMini(Long memberId, Long topicId) {
        CreatorTemplateLineage row = lineage(topicId);
        if (row == null) throw new ServiceException("模板不存在", 404);
        if (!row.getMemberId().equals(memberId)) throw new ServiceException("无权操作", 403);
        return row;
    }

    /**
     * 既有链路建题/改题成功后记录血缘。新建写一行(BUILDER/WALK);编辑只更新开关与难度。
     * 同一事务里把来源行走草稿标成已转换。
     */
    @Transactional(rollbackFor = Exception.class)
    public CreatorTemplateLineage recordMiniTemplate(Long memberId, Long topicId, MiniTemplateRequest request) {
        CreatorTemplateLineage existing = lineageMapper.selectByTopicId(topicId);
        int allow = Boolean.FALSE.equals(request.getAllowForks()) ? 0 : 1;
        String difficulty = MiniTemplateCompiler.difficulty(request);
        if (existing != null) {
            if (!existing.getMemberId().equals(memberId)) throw new ServiceException("无权操作", 403);
            lineageMapper.updateAllowFork(topicId, memberId, allow);
            lineageMapper.updateDifficulty(topicId, memberId, difficulty);
            existing.setAllowFork(allow);
            existing.setDifficulty(difficulty);
        } else {
            Date now = new Date();
            existing = new CreatorTemplateLineage();
            existing.setTopicId(topicId);
            existing.setMemberId(memberId);
            existing.setOrigin(request.getTrackDraftId() != null
                    ? CreatorTemplateLineage.ORIGIN_WALK : CreatorTemplateLineage.ORIGIN_BUILDER);
            existing.setAllowFork(allow);
            existing.setDifficulty(difficulty);
            existing.setRootTopicId(topicId);
            existing.setDepth(0);
            existing.setTrackDraftId(request.getTrackDraftId());
            existing.setRequestId(request.getRequestId());
            existing.setCreateTime(now);
            existing.setUpdateTime(now);
            if (lineageMapper.insertLineage(existing) != 1) throw new IllegalStateException("迷你模板血缘保存失败");
        }
        if (request.getTrackDraftId() != null) {
            trackDraftMapper.markWalkDraftConverted(request.getTrackDraftId(), memberId);
        }
        return existing;
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> setAllowForks(Long memberId, Long topicId, boolean allow) {
        requireOwnMini(memberId, topicId);
        lineageMapper.updateAllowFork(topicId, memberId, allow ? 1 : 0);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("topicId", topicId);
        data.put("allowForks", allow);
        return data;
    }

    public static Map<String, Object> lineageView(CreatorTemplateLineage row) {
        Map<String, Object> m = new LinkedHashMap<>();
        if (row == null) return m;
        m.put("origin", row.getOrigin());
        m.put("allowForks", row.allowsFork());
        m.put("difficulty", row.getDifficulty());
        m.put("forkedFromTopicId", row.getForkedFromTopicId());
        m.put("forkedFromRevisionId", row.getForkedFromRevisionId());
        m.put("rootTopicId", row.getRootTopicId());
        m.put("depth", row.getDepth());
        return m;
    }

    // ───────────────────────── 复刻(经既有采用复制链) ─────────────────────────

    /**
     * 把迷你模板当前发布修订复制成调用者的草稿。复制本身是既有 {@code copyCmsTopic}(copyType=2:章节、节点、
     * 剧情;不带票种与合作者),并锁定 {@code sourceContentRevisionId} = 当前发布修订;作者封面与图集清空。
     */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> fork(Long memberId, Long sourceTopicId, String rawTargetCityCode, String requestId) {
        if (sourceTopicId == null || sourceTopicId <= 0) throw new ServiceException("缺少 sourceTopicId", 400);
        String targetCityCode;
        try {
            targetCityCode = TopicLocationContract.cityCode(rawTargetCityCode, "targetCityCode");
        } catch (IllegalArgumentException e) {
            throw new ServiceException("城市编码必须是 6 位 adcode", 400);
        }
        if (targetCityCode == null) throw new ServiceException("请选择要复刻到的城市", 400);
        CreatorTemplateLineage source = lineageMapper.selectByTopicId(sourceTopicId);
        CmsTopic topic = cmsTopicService.selectCmsTopicById(sourceTopicId);
        if (source == null || topic == null || Integer.valueOf(2).equals(topic.getDelFlag())
                || topic.getPublishedConfigVersion() == null || topic.getPublishedConfigVersion() <= 0L) {
            throw new ServiceException("模板不存在", 404);
        }
        if (memberId.equals(topic.getMemberId())) throw new ServiceException("不能复刻自己的模板", 400);
        if (!source.allowsFork()) throw new ServiceException("作者关闭了复刻", 403);
        TopicContentRevisionView revision = contentRevisionService.currentPublished(sourceTopicId);
        if (revision == null || revision.getId() == null) {
            throw new ServiceException("来源尚无可采用的真实发布修订", 400);
        }
        String intent = targetCityCode.equals(topic.getCityCode())
                ? TopicLocationContract.INTENT_SAME_CITY : TopicLocationContract.INTENT_NEW_CITY;
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("copyType", 2);
        params.put("memberId", memberId);
        params.put("bindingIntent", intent);
        params.put("targetCityCode", targetCityCode);
        params.put("sourceContentRevisionId", String.valueOf(revision.getId()));
        params.put("saveDraft", true);
        Long newTopicId;
        try {
            newTopicId = cmsTopicService.copyCmsTopic(sourceTopicId, params);
        } catch (IllegalArgumentException e) {
            throw new ServiceException(e.getMessage(), 400);
        }
        if (newTopicId == null || newTopicId <= 0) throw new IllegalStateException("复刻失败");
        // 复刻只带结构与文字:作者的封面/图集不跟随,复刻者提交前须上传自己的封面(既有封面闸会拦)。
        CmsTopic stripPhotos = new CmsTopic();
        stripPhotos.setId(newTopicId);
        stripPhotos.setImgUrl("");
        stripPhotos.setImgArr("");
        cmsTopicService.updateCmsTopic(stripPhotos);

        Date now = new Date();
        CreatorTemplateLineage row = new CreatorTemplateLineage();
        row.setTopicId(newTopicId);
        row.setMemberId(memberId);
        row.setOrigin(CreatorTemplateLineage.ORIGIN_FORK);
        row.setAllowFork(1);
        row.setDifficulty(source.getDifficulty());
        row.setForkedFromTopicId(sourceTopicId);
        row.setForkedFromRevisionId(revision.getId());
        row.setRootTopicId(source.getRootTopicId() == null ? sourceTopicId : source.getRootTopicId());
        row.setDepth((source.getDepth() == null ? 0 : source.getDepth()) + 1);
        row.setRequestId(requestId);
        row.setCreateTime(now);
        row.setUpdateTime(now);
        if (lineageMapper.insertLineage(row) != 1) throw new IllegalStateException("复刻血缘保存失败");

        CmsTopic created = cmsTopicService.selectCmsTopicById(newTopicId);
        Map<String, Object> contract = TopicLocationContract.summary(created == null ? null : created.getContentContractJson());
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("topicId", newTopicId);
        data.put("forkedFromTopicId", sourceTopicId);
        data.put("forkedFromRevisionId", revision.getId());
        data.put("rootTopicId", row.getRootTopicId());
        data.put("depth", row.getDepth());
        data.put("cityCode", created == null ? targetCityCode : created.getCityCode());
        data.put("bindingIntent", intent);
        data.put("pendingRebindSlotKeys", contract.get("pendingRebindSlotKeys"));
        return data;
    }

    /** 署名链 + 运行城市 + 复刻数。未发布的主题只对作者本人可见(viewer 可为 null = 游客)。 */
    public Map<String, Object> credits(Long viewerMemberId, Long topicId) {
        CreatorTemplateLineage self = topicId == null ? null : lineageMapper.selectByTopicId(topicId);
        CmsTopic topic = self == null ? null : cmsTopicService.selectCmsTopicById(topicId);
        boolean published = topic != null && !Integer.valueOf(2).equals(topic.getDelFlag())
                && topic.getPublishedConfigVersion() != null && topic.getPublishedConfigVersion() > 0L;
        boolean owner = topic != null && viewerMemberId != null && viewerMemberId.equals(topic.getMemberId());
        if (self == null || topic == null || Integer.valueOf(2).equals(topic.getDelFlag()) || (!published && !owner)) {
            throw new ServiceException("模板不存在", 404);
        }
        // 自下而上收集,最后反转成 root → … → 本主题。父节点的 revisionId = 子节点复刻时锁定的修订。
        List<Map<String, Object>> chain = new ArrayList<>();
        java.util.Set<Long> seen = new java.util.HashSet<>();
        CreatorTemplateLineage cursor = self;
        CmsTopic cursorTopic = topic;
        Long revisionUsedByChild = null;
        while (cursor != null && seen.add(cursor.getTopicId()) && chain.size() < MAX_CHAIN) {
            Map<String, Object> link;
            if (cursorTopic == null || Integer.valueOf(2).equals(cursorTopic.getDelFlag())) {
                // 上游已删除:保留匿名占位,署名链不因删除而断成「原创」。
                link = new LinkedHashMap<>();
                link.put("topicId", cursor.getTopicId());
                link.put("removed", true);
            } else {
                link = authorLink(cursorTopic);
            }
            link.put("revisionId", revisionUsedByChild);
            chain.add(link);
            Long parentId = cursor.getForkedFromTopicId();
            if (parentId == null) break;
            revisionUsedByChild = cursor.getForkedFromRevisionId();
            CreatorTemplateLineage parent = lineageMapper.selectByTopicId(parentId);
            if (parent == null) {
                Map<String, Object> gone = new LinkedHashMap<>();
                gone.put("topicId", parentId);
                gone.put("removed", true);
                gone.put("revisionId", revisionUsedByChild);
                chain.add(gone);
                break;
            }
            cursor = parent;
            cursorTopic = cmsTopicService.selectCmsTopicById(parentId);
        }
        java.util.Collections.reverse(chain);
        Long root = self.getRootTopicId() == null ? self.getTopicId() : self.getRootTopicId();
        List<Map<String, Object>> cities = new ArrayList<>();
        for (Map<String, Object> row : lineageMapper.selectFamilyCities(root)) {
            Long cityTopicId = Convert.toLong(row.get("topicId"), null);
            CmsTopic cityTopic = cityTopicId == null ? null : cmsTopicService.selectCmsTopicById(cityTopicId);
            Map<String, Object> city = new LinkedHashMap<>();
            city.put("cityCode", row.get("cityCode"));
            city.put("topicId", cityTopicId);
            UmsMember author = cityTopic == null || cityTopic.getMemberId() == null ? null
                    : umsMemberService.selectUmsMemberById(cityTopic.getMemberId());
            city.put("authorNickname", author == null ? null : author.getNickname());
            cities.add(city);
        }
        Map<String, Object> running = new LinkedHashMap<>();
        running.put("count", cities.size());
        running.put("cities", cities);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("topicId", topicId);
        data.put("allowForks", self.allowsFork());
        data.put("chain", chain);
        data.put("runningCities", running);
        data.put("forkCount", lineageMapper.countPublishedFamilyForks(root));
        return data;
    }

    private Map<String, Object> authorLink(CmsTopic topic) {
        Map<String, Object> link = new LinkedHashMap<>();
        link.put("topicId", topic.getId());
        UmsMember author = topic.getMemberId() == null ? null : umsMemberService.selectUmsMemberById(topic.getMemberId());
        link.put("authorMemberId", topic.getMemberId());
        link.put("authorNickname", author == null ? null : author.getNickname());
        link.put("authorAvatar", author == null ? null : author.getAvatar());
        link.put("cityCode", topic.getCityCode());
        return link;
    }

    // ───────────────────────── 创作者页 ─────────────────────────

    /** 公开数;viewer 是本人时多给含草稿的模板数。 */
    public Map<String, Object> stats(Long viewerMemberId, Long memberId) {
        if (memberId == null || memberId <= 0) throw new ServiceException("缺少 memberId", 400);
        Map<String, Object> counts = lineageMapper.selectMemberCounts(memberId);
        Map<String, Object> plays = lineageMapper.selectMemberPlayCounts(memberId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("memberId", memberId);
        long templates = number(counts, "templates");
        data.put("templates", templates);
        data.put("plays", number(plays, "plays"));
        data.put("completions", number(plays, "completions"));
        data.put("cities", number(counts, "cities"));
        data.put("forks", number(counts, "forks"));
        long withDrafts = number(counts, "templatesIncludingDrafts");
        if (memberId.equals(viewerMemberId)) data.put("templatesIncludingDrafts", withDrafts);
        data.put("isNewCreator", memberId.equals(viewerMemberId) ? withDrafts == 0 : templates == 0);
        return data;
    }

    /** MINE = 我的(含草稿与审核态);FORKED_FROM_ME = 他人已发布的复刻。只给本人。 */
    public List<Map<String, Object>> templates(Long memberId, String tab) {
        String t = tab == null ? "MINE" : tab.trim().toUpperCase(Locale.ROOT);
        List<Map<String, Object>> rows;
        if ("MINE".equals(t)) rows = lineageMapper.selectMemberTemplates(memberId);
        else if ("FORKED_FROM_ME".equals(t)) rows = lineageMapper.selectPublishedForksOfMember(memberId);
        else throw new ServiceException("tab 只能是 MINE / FORKED_FROM_ME", 400);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : rows) out.add(templateRow(row));
        return out;
    }

    static Map<String, Object> templateRow(Map<String, Object> row) {
        long pcv = Convert.toLong(row.get("publishedConfigVersion"), 0L);
        int status = Convert.toInt(row.get("status"), 0);
        boolean draft = Convert.toInt(row.get("isDraft"), 0) == 1;
        String reviewState = draft ? "DRAFT" : status == 2 ? "REJECTED" : pcv > 0 && status == 1 ? "PUBLISHED" : "PENDING";
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("topicId", Convert.toLong(row.get("topicId"), null));
        m.put("title", row.get("title"));
        m.put("cityCode", row.get("cityCode"));
        m.put("coverUrl", row.get("coverUrl"));
        m.put("origin", row.get("origin"));
        m.put("allowForks", Convert.toInt(row.get("allowFork"), 1) != 0);
        m.put("reviewState", reviewState);
        m.put("rejectReason", "REJECTED".equals(reviewState) ? row.get("reason") : null);
        m.put("published", pcv > 0);
        m.put("forkedFromTopicId", Convert.toLong(row.get("forkedFromTopicId"), null));
        if (row.containsKey("authorMemberId")) m.put("authorMemberId", Convert.toLong(row.get("authorMemberId"), null));
        m.put("createdAt", isoUtc(row.get("createTime")));
        return m;
    }

    private static long number(Map<String, Object> row, String key) {
        return row == null ? 0L : Convert.toLong(row.get(key), 0L);
    }

    // ───────────────────────── helpers ─────────────────────────

    private Map<String, Object> walkRow(TrackDraft d) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("trackDraftId", d.getId());
        row.put("name", d.getName());
        row.put("distanceM", d.getDistanceM());
        row.put("durationS", d.getDurationS());
        row.put("stops", readStops(d).size());
        row.put("status", Integer.valueOf(1).equals(d.getStatus()) ? "CONVERTED" : "DRAFT");
        row.put("createdAt", isoUtc(d.getCreatedAt()));
        return row;
    }

    private List<Map<String, Object>> readStops(TrackDraft d) {
        return readJson(d.getWaypointJson(), new TypeReference<List<Map<String, Object>>>() { },
                Collections.<Map<String, Object>>emptyList());
    }

    private String privacyVersion() {
        String version = complianceProperties.versionOf(PRIVACY_DOC);
        if (version == null || version.isBlank()) throw new IllegalStateException("隐私政策版本不可用");
        return version;
    }

    public static String isoUtc(Object value) {
        java.time.Instant instant;
        if (value instanceof Date) instant = ((Date) value).toInstant();
        else if (value instanceof java.time.LocalDateTime)
            instant = ((java.time.LocalDateTime) value).atZone(java.time.ZoneId.systemDefault()).toInstant();
        else if (value instanceof java.time.OffsetDateTime) instant = ((java.time.OffsetDateTime) value).toInstant();
        else return null;
        return DateTimeFormatter.ISO_INSTANT.format(instant.truncatedTo(java.time.temporal.ChronoUnit.SECONDS));
    }

    private static List<List<Double>> toPairs(List<Wgs84Point> points) {
        List<List<Double>> out = new ArrayList<>(points.size());
        for (Wgs84Point p : points) {
            List<Double> pair = new ArrayList<>(2);
            pair.add(round7(p.lng()));
            pair.add(round7(p.lat()));
            out.add(pair);
        }
        return out;
    }

    private static double round7(double v) {
        return Math.round(v * 1e7d) / 1e7d;
    }

    private static String limit(String raw, int max) {
        if (raw == null) return null;
        String v = raw.trim();
        if (v.isEmpty()) return null;
        return v.codePointCount(0, v.length()) <= max ? v : v.substring(0, v.offsetByCodePoints(0, max));
    }

    private static String writeJson(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("JSON 序列化失败", e);
        }
    }

    private static <T> T readJson(String raw, TypeReference<T> type, T fallback) {
        if (raw == null || raw.trim().isEmpty()) return fallback;
        try {
            return JSON.readValue(raw, type);
        } catch (JsonProcessingException e) {
            return fallback;
        }
    }
}
