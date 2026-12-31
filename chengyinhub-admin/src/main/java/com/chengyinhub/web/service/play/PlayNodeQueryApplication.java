package com.chengyinhub.web.service.play;

import com.chengyinhub.business.domain.vo.SpoilerAccessSnapshot;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.common.constant.PlayMode;
import com.chengyinhub.business.domain.vo.ai.NpcProfileVO;
import com.chengyinhub.business.service.impl.NpcProfileService;
import com.chengyinhub.common.constant.ValidationMethod;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.RegistrationEntitlement;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.route.TopicRouteState;
import com.chengyinhub.business.service.support.SensorChallengePolicy;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.ICmsTopicChapterService;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.business.service.ISpoilerProtectionService;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.business.service.support.TopicRouteModePolicy;
import com.chengyinhub.business.util.ChapterBlockReadSupport;
import com.chengyinhub.business.util.ChapterAtmospherePreset;
import com.chengyinhub.business.util.QuestionOptionMedia;
import com.chengyinhub.business.util.PlayNarrativeSupport;
import com.chengyinhub.business.util.PuzzleScorePolicy;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.utils.StringUtils;

import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import static com.chengyinhub.common.core.domain.AjaxResult.error;

/** Reads and projects existing node facts and frozen Entry results; never initializes or refreshes runtime state. */
@Service
public class PlayNodeQueryApplication {
    private static final Logger logger = LoggerFactory.getLogger(PlayNodeQueryApplication.class);
    private static final com.fasterxml.jackson.databind.ObjectMapper JSON =
            new com.fasterxml.jackson.databind.ObjectMapper();

    /** CG-ALL-11 开局方式与替代起点(开局闸原 owner);直接 new 的存量单测为 null。 */
    @Autowired(required = false)
    private com.chengyinhub.business.service.IShopDayProofService runStartFacts;

    @Autowired(required = false)
    private com.chengyinhub.business.mapper.CmsTopicMapper cmsTopicMapper;
    @Autowired
    private NpcProfileService npcProfileService;
    @Autowired(required = false)
    private com.chengyinhub.business.service.IMmsMerchantService mmsMerchantService;

    static final String MERCHANT_CLOSED_TODAY = "今日已打烊";

    /** 只读营业开关;查不到或出错按营业处理(不凭空告诉玩家店关了)。 */
    boolean merchantClosed(Map<Long, Boolean> cache, Long merchantMemberId) {
        if (merchantMemberId == null || mmsMerchantService == null || cache == null) return false;
        Boolean cached = cache.get(merchantMemberId);
        if (cached != null) return cached;
        boolean closed = false;
        try {
            com.chengyinhub.business.domain.MmsMerchant merchant = mmsMerchantService.selectMmsMerchantByMemberId(merchantMemberId);
            closed = merchant != null && Integer.valueOf(0).equals(merchant.getBusinessStatus());
        } catch (RuntimeException ignored) {
            closed = false;
        }
        cache.put(merchantMemberId, closed);
        return closed;
    }
    /** 内容多语言:请求明确要求语言时覆盖译文;测试直接 new 时为 null(= 中文原样)。 */
    @Autowired(required = false)
    private com.chengyinhub.business.service.IContentI18nService contentI18n;
    @Autowired
    private com.chengyinhub.business.service.IXpBudgetService xpBudgetService;
    @Autowired
    private com.chengyinhub.business.service.ICmsTopicService cmsTopicService;
    @Autowired
    private com.chengyinhub.business.service.ISmsCouponService smsCouponService;
    @Autowired
    private ICmsTopicChapterService cmsTopicChapterService;
    @Autowired
    private ICmsMemberTemplateService cmsMemberTemplateService;
    @Autowired
    private ISpoilerProtectionService spoilerProtectionService;
    @Autowired
    private com.chengyinhub.business.service.IPuzzlePlayService puzzlePlayService;
    @Autowired
    private com.chengyinhub.business.service.IPerkLedgerService perkLedgerService;
    @Autowired
    private IPlayerNodeProgressService playerNodeProgressService;
    @Autowired(required = false)
    private ITopicRouteRuntimeService topicRouteRuntimeService;
    @Autowired
    private com.chengyinhub.business.mapper.TopicOnsiteMetricsMapper topicOnsiteMetricsMapper;
    @Autowired
    private com.chengyinhub.business.mapper.MerchantChapterOfferMapper merchantChapterOfferMapper;
    @Autowired
    private com.chengyinhub.business.mapper.CoopPerkMapper coopPerkMapper;
    @Autowired
    private com.chengyinhub.business.mapper.CmsTopicTemplateMetaMapper topicTemplateMetaMapper;
    @Autowired
    private com.chengyinhub.business.mapper.GameRuntimeSessionMapper gameRuntimeSessionMapper;
    /** r17 #9 代价读侧(可缺省)。 */
    @Autowired(required = false)
    private com.chengyinhub.business.service.support.AnswerCostReader answerCostReader;
    @Autowired(required = false)
    private com.chengyinhub.business.mapper.TopicRouteSessionMapper answerCostSessionMapper;
    @Autowired(required = false)
    private com.chengyinhub.business.service.IAdvancedGameRuntimeService advancedGameRuntimeService;
    private static final com.chengyinhub.business.service.support.AdvancedGameConfigValidator ADVANCED_CONFIG =
            new com.chengyinhub.business.service.support.AdvancedGameConfigValidator();
    @Autowired
    private com.chengyinhub.business.service.INodeMerchantOverrideService nodeMerchantOverrideService;
    @Autowired
    private PlayCompletionFacts playCompletionFacts;
    @Autowired
    private PlayNodeContext playNodeContext;
    @Autowired(required = false)
    private com.chengyinhub.business.mapper.CmsTopicNodeMapper cmsTopicNodeMapper;
    @Autowired(required = false)
    private com.chengyinhub.business.mapper.PlayerNodeProgressMapper playerNodeProgressMapper;
    @Autowired(required = false)
    private com.chengyinhub.business.service.support.AppMediaReferenceGuard mediaReferences;

    /** 单条主键取券;查不到/查挂了一律 null ⇒ 调用方整块不下发,不让奖励拖垮 /nodes */
    public com.chengyinhub.business.domain.SmsCoupon resolveCoupon(Long couponId) {
        if (couponId == null || couponId <= 0) return null;
        try {
            return smsCouponService.selectSmsCouponById(couponId);
        } catch (Exception e) {
            return null;
        }
    }

    /** Read existing list facts after Entry has obtained the original frozen route view. */
    AjaxResult prepareNodes(NodeProjection read) {
        boolean branchGraph = TopicRouteModePolicy.isEffectiveBranchGraph(read.routeTopic, read.routeState);
        if (branchGraph) {
            if (!read.registered) {
                // 未报名没有权威路线局；返回注册空态，但绝不把未选支线素材塞进响应。
                read.nodeList = new ArrayList<>();
            } else if (read.routeState == null || !TopicRouteState.BRANCH_GRAPH.equals(read.routeState.getRouteMode())) {
                return error("路线状态暂时不可用，请重试");
            } else {
                read.nodeList = visibleBranchNodes(read.nodeList, read.routeState);
            }
        }
        read.puzzleHintLevelByNode = new HashMap<>();
        if (read.routeState != null && read.routeState.getOpening() != null
                && !Boolean.TRUE.equals(read.routeState.getOpening().get("complete"))) {
            read.nodeList = visibleBranchNodes(read.nodeList, read.routeState);
        }
        if (read.playMode == PlayMode.LINEAR_ORIENTEERING) {
            try {
                read.puzzleHintLevelByNode = puzzlePlayService.selectHintLevels(read.memberId, read.tId, read.progActId);
                if (read.puzzleHintLevelByNode == null) read.puzzleHintLevelByNode = new HashMap<>();
                com.chengyinhub.business.domain.TopicRouteSession run = answerCostReader == null ? null : currentRun(read);
                if (run != null && answerCostReader.charges(run)) {
                    read.answerWrongByNode = answerCostReader.statsByNode(read.memberId, read.tId, read.progActId,
                            run.getCreateTime());
                }
            } catch (Exception e) {
                logger.error("谜题提示状态批量读取失败 member={} topic={} activity={}", read.memberId, read.tId, read.progActId, e);
                return error("谜题提示状态暂时不可用，请重试");
            }
        }
        read.inStoreLoadByChapter = new HashMap<>();
        read.capacityByChapter = new HashMap<>();
        read.loadUnavailable = false;
        read.capacityUnavailable = false;
        if (read.playMode == PlayMode.FREE_COLLECT) {
            try {
                for (com.chengyinhub.business.domain.dto.TopicChapterLoadFact load
                        : topicOnsiteMetricsMapper.selectInStoreLoads(read.tId)) {
                    read.inStoreLoadByChapter.put(load.getChapterId(), load.getInStoreLoad());
                }
            } catch (Exception e) {
                read.loadUnavailable = true;
                logger.warn("探店日店内负载读取失败 topic={}", read.tId, e);
            }
            try {
                for (com.chengyinhub.business.domain.CmsTopicChapterTemplateMeta capacity
                        : topicTemplateMetaMapper.selectChapterMetaByTopicId(read.tId)) {
                    read.capacityByChapter.put(capacity.getChapterId(), capacity);
                }
            } catch (Exception e) {
                read.capacityUnavailable = true;
                logger.warn("探店日服务容量读取失败 topic={}", read.tId, e);
            }
        }
        // 本店权益:承接商家在报名时挂的 CoopPerk。节点上此前只有券(coupon),而探店日把券整条置空
        // (normNode 里 shopDay ? null : coupon),于是「本店权益」在玩家端没有任何数据源。
        // 一次按章批量取 offer,再按 perkId 去重取券面 —— 四到六家的量,不用再做批量 in 查询。
        read.perkByChapterMerchant = new HashMap<>();
        if (read.playMode == PlayMode.FREE_COLLECT) {
            try {
                List<Long> chapterIds = new ArrayList<>();
                for (CmsTopicNode n : read.nodeList) {
                    if (n.getChapterId() != null && !chapterIds.contains(n.getChapterId())) chapterIds.add(n.getChapterId());
                }
                if (!chapterIds.isEmpty()) {
                    Map<Long, com.chengyinhub.business.domain.CoopPerk> perkCache = new HashMap<>();
                    for (com.chengyinhub.business.domain.MerchantChapterOffer offer
                            : merchantChapterOfferMapper.selectLiveByChapterIds(chapterIds)) {
                        if (offer == null || offer.getPerkId() == null
                                || offer.getChapterId() == null || offer.getMerchantId() == null) continue;
                        com.chengyinhub.business.domain.CoopPerk perk = perkCache.get(offer.getPerkId());
                        if (perk == null && !perkCache.containsKey(offer.getPerkId())) {
                            perk = coopPerkMapper.selectById(offer.getPerkId());
                            perkCache.put(offer.getPerkId(), perk);
                        }
                        if (perk != null) {
                            read.perkByChapterMerchant.put(offer.getChapterId() + ":" + offer.getMerchantId(), perk);
                        }
                    }
                }
            } catch (Exception e) {
                // 权益取不到只让那一段不显示,不能把整个节点列表打挂
                logger.warn("探店日本店权益读取失败 topic={}", read.tId, e);
            }
            read.perkTermsByChapterMerchant = PerkDisplayTerms.load(merchantChapterOfferMapper, read.nodeList);
            read.supplyStateByChapterMerchant = PerkDisplayTerms.supplyStates(merchantChapterOfferMapper, read.nodeList);
            read.redeemToday = com.chengyinhub.business.service.support.OfferRedeemLimits.today();
            read.dailyUsedByOffer = PerkDisplayTerms.dailyUsed(merchantChapterOfferMapper,
                    read.perkTermsByChapterMerchant, read.redeemToday);
        }
        // 节点 NPC 按 nodeId 记一次(CR-927):节点级内容逐节点不同,且一章一商家、四到六家的量,
        // 逐节点 resolve 一条 selectEnabledByScope 是可接受的;同一节点在循环里只出一次。
        read.nodeNpcCache = new HashMap<>();
        read.merchantClosedCache = new HashMap<>();
        read.entitlementByChapter = new HashMap<>();
        if (read.playMode == PlayMode.FREE_COLLECT && read.progActId != null && read.progActId > 0) {
            CmsRegistration explore = playCompletionFacts.exploreRegistration(read.memberId, read.progActId);
            if (explore != null) {
                for (RegistrationEntitlement entitlement : perkLedgerService.listEntitlements(explore.getId())) {
                    read.entitlementByChapter.put(entitlement.getChapterId(), entitlement);
                }
            }
        }
        Calendar nowCal = Calendar.getInstance();
        read.nowMinuteOfDay = nowCal.get(Calendar.HOUR_OF_DAY) * 60 + nowCal.get(Calendar.MINUTE); // 服务端当前"当日分钟数",算营业态三态用
        read.playableNodeIds = new java.util.HashSet<>();
        // 节点探索值真源缓存(模板 xp 按 templateId 去重查询),与 advanceProgress 的 resolveNodeXp 同一口径
        read.nodeXpCache = new HashMap<>();
        read.firstStationId = com.chengyinhub.business.service.support.StationImageVisibility.firstStationId(read.nodeList);
        read.visitedChapterIds = new java.util.HashSet<>();
        read.placeChapterIds = new java.util.HashSet<>();
        read.visitConfigByNode = new HashMap<>();
        if (read.playMode == PlayMode.FREE_COLLECT && cmsTopicNodeMapper != null) {
            try {
                List<com.chengyinhub.business.domain.FreeExploreVisitConfig> configs = cmsTopicNodeMapper.selectVisitConfigByTopicId(read.tId);
                if (configs != null) for (com.chengyinhub.business.domain.FreeExploreVisitConfig config : configs)
                    if (config != null && config.getNodeId() != null) read.visitConfigByNode.put(config.getNodeId(), config);
            } catch (Exception e) {
                // 读不到配置按默认 GPS 300 米展示;到访判定本身在 /arrive 服务端再读一次,不受影响。
                logger.warn("自由探索到访配置读取失败 topic={}", read.tId, e);
            }
        }
        read.teamVisitedChapterIds = new java.util.HashSet<>();
        if (read.playMode == PlayMode.FREE_COLLECT && playerNodeProgressMapper != null) {
            try {
                List<Long> teamNodes = playerNodeProgressMapper.selectTeamVisitedNodeIds(read.memberId,
                        read.progActId == null ? 0L : read.progActId, read.tId);
                if (teamNodes != null && !teamNodes.isEmpty()) {
                    java.util.Set<Long> ids = new java.util.HashSet<>(teamNodes);
                    for (CmsTopicNode n : read.nodeList)
                        if (n != null && n.getChapterId() != null && ids.contains(n.getId()))
                            read.teamVisitedChapterIds.add(n.getChapterId());
                }
            } catch (Exception e) {
                // 队友到访读不到只影响「全队共享解锁」,本人到访照常判定。
                logger.warn("自由探索队友到访读取失败 topic={}", read.tId, e);
            }
        }
        return null;
    }

    /** 本次请求明确要求的内容语言;未要求(小程序现状)或未注入服务时为 null,一切按原样。 */
    private String contentLang() {
        return contentI18n == null ? null : com.chengyinhub.common.i18n.ContentLang.current();
    }

    NodeTask projectNodeBeforeRuntime(NodeProjection read, CmsTopicNode n) {
        return projectNodeBeforeRuntime(read, n, null);
    }

    NodeTask projectNodeBeforeRuntime(NodeProjection read, CmsTopicNode source,
            com.fasterxml.jackson.databind.JsonNode content) {
        boolean frozenContent = content != null && content.has("contentSnapshotVersion");
        CmsTopicNode n = frozenContent ? playNodeContext.frozenNodeView(source, content) : source;
        if (frozenContent) read.presentedContents.put(n.getId(),content.deepCopy());
        read.playableNodeIds.add(n.getId());
        String lang = contentLang();
        if (lang != null) contentI18n.localize(lang, n);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("nodeId", n.getId());
        if (n.getContentLang() != null) m.put("contentLang", n.getContentLang());
        m.put("name", n.getName());
        m.put("address", n.getAddress());
        m.put("sortId", n.getSortId());
        // 地图/故事素材（实体已有，前端做地图化/章节叙事用）
        m.put("longitude", n.getLongitude());
        m.put("latitude", n.getLatitude());
        m.put("imgUrl", n.getImgUrl());
        // F07:城市定向后续站点的照片到站前不下发(第一站与本局已到达/已完成的站除外),端上显示剪影占位。
        if (read.playMode != PlayMode.FREE_COLLECT) {
            PlayerNodeProgress reachedProof = read.progressByNode.get(n.getId());
            boolean reached = (reachedProof != null && reachedProof.getCheckinTime() != null)
                    || read.completedNodeIds.contains(n.getId()) || read.doneNodeIds.contains(n.getId());
            boolean firstStation = n.getId() != null && n.getId().equals(read.firstStationId);
            if (!com.chengyinhub.business.service.support.StationImageVisibility.visible(read.playMode, firstStation, reached)) {
                m.put("imgUrl", null);
                m.put(com.chengyinhub.business.service.support.StationImageVisibility.HIDDEN_FIELD, true);
            } else if (reached && Long.valueOf(9920001L).equals(read.tId) && (n.getImgUrl() == null || n.getImgUrl().isBlank())) {
                // 上海路线曾换站，旧快照即使同号也不能套用新地点的照片。
                String base = "https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/carol-1214/r8/sh/";
                if (Long.valueOf(9920022L).equals(n.getId()) && "南京西路 · 嘉里中心一带 · 自己找一棵树".equals(n.getName())) {
                    m.put("imgUrl", base + "jingan-2020.jpg");
                    m.put("imgCredit", "2020 · MNXANL · CC BY-SA 4.0");
                } else if (Long.valueOf(9920023L).equals(n.getId()) && "终点 · 兴业太古汇".equals(n.getName())) {
                    m.put("imgUrl", base + "hkri-2019.jpg");
                    m.put("imgCredit", "2019 · HKR International");
                }
            }
        }
        m.put("description", n.getDescription());
        // 钩子一句话。实体与 NodeDTO 早就有这个字段,只是这里一直没下发 ——
        // 前端 hero 层读 node.hookText 读了个空,恒回落 description,于是章节正文被重复念一遍。
        m.put("hookText", n.getHookText());
        // 店铺卡长钩子 / 完成碎片:都挂在节点行上(CmsTopicNode.cardHookLong/fragmentText),前端
        // 地点大卡与「完成翻碎片」一直在读,主循环却从没下发过 ⇒ 编辑器里配了也永远不渲染,零报错。
        // (historyNodes 那支早已下发 fragmentText,两条路的读方是同一个前端字段。)
        m.put("cardHookLong", n.getCardHookLong());
        m.put("fragmentText", n.getFragmentText());
        m.put("nodeTime", n.getNodeTime());
        m.put("businessTime", n.getBusinessTime());
        m.put("chapterId", n.getChapterId());
        // 节点级前置解锁提示位:前置未完成 → locked=true(硬闸在 checkin/answer/arrive/photo 服务端)
        m.put("unlockAfterNodeId", n.getUnlockAfterNodeId());
        boolean lockedByPredecessor = n.getUnlockAfterNodeId() != null && n.getUnlockAfterNodeId() > 0
                && !read.completedNodeIds.contains(n.getUnlockAfterNodeId());
        m.put("locked", lockedByPredecessor);
        // CG-SH04-P1-3:前置关解出前不下发这一站的地址文字(地址本身可能就是上一题的答案)。
        // 只收这一个字段;坐标与到达判定仍按原口径，自由探索门店不受影响。
        if (lockedByPredecessor && read.playMode != PlayMode.FREE_COLLECT) {
            m.put("address", null);
            m.put("addressHidden", true);
        }
        if (read.playMode == PlayMode.FREE_COLLECT) {
            // 玩家只对当前门店逐店授权；这是对面 scope id，不是玩家身份或玩法字段。
            m.put("merchantId", n.getMerchantMemberId());
            // 门店分身摘要(scope_type=2 挂 merchantId)。必须挂在节点上,不能让前端另调
            // /api/ai/npc/profile —— 那个端点 scope=activity 只走 resolveForActivity(剧本角色
            // scope_type=1),取不到门店分身;而自玩通行证形态连 activityId 都没有(progActId=0)。
            // 只放展示真用得上的两项:persona 是喂模型的提示词,永远不下发;
            // avatar 也不下发 —— 对话页中央那个圆是程序化 3D 形象(utils/npc-figure.js),
            // 没有任何位置渲染头像图,下发了就是没人读的字段。
            //
            // 2026-09-15(CR-927):商家给自己的点位配了节点 NPC(scope_type=4)时**优先出场**;
            // 没配才回落门店分身 —— 存量点位一行都不用改,店分身照旧。两条都只取已过审版本
            // (selectEnabledByScope 自带 audit_status=1 AND enabled=1 闸),缓存按 nodeId 记
            // (节点级内容逐节点不同,不能再按 merchantId 去重)。
            NpcProfileVO shopNpc = read.nodeNpcCache.get(n.getId());
            if (shopNpc == null && !read.nodeNpcCache.containsKey(n.getId())) {
                shopNpc = npcProfileService.resolveForNodeOrMerchant(n.getId(), n.getMerchantMemberId());
                read.nodeNpcCache.put(n.getId(), shopNpc);
            }
            if (shopNpc != null) {
                Map<String, Object> npc = new LinkedHashMap<>();
                npc.put("name", shopNpc.getName());
                npc.put("greeting", shopNpc.getGreeting());
                m.put("npc", npc);
            }
            com.chengyinhub.business.domain.CoopPerk perk =
                    read.perkByChapterMerchant.get(n.getChapterId() + ":" + n.getMerchantMemberId());
            if (perk != null) {
                Map<String, Object> pm = new LinkedHashMap<>();
                pm.put("name", perk.getName());
                pm.put("redeemRule", perk.getRedeemRule());
                pm.put("validEnd", perk.getValidEnd());
                // FE-G5:含在票内 / 另付说明 / 需预约(只做展示,读不到就不带)
                PerkDisplayTerms.put(pm, read.perkTermsByChapterMerchant == null ? null
                        : read.perkTermsByChapterMerchant.get(n.getChapterId() + ":" + n.getMerchantMemberId()));
                // 每日名额已满 / 权益还没开始:与柜台核销被拒同一句,端上显示在核销码处
                PerkDisplayTerms.putRedeemBlocked(pm, read.perkTermsByChapterMerchant == null ? null
                        : read.perkTermsByChapterMerchant.get(n.getChapterId() + ":" + n.getMerchantMemberId()),
                        read.dailyUsedByOffer, read.redeemToday);
                m.put("perk", pm);      // 单价/成本(unitCost/retailValue)不下发:那是结算面的数
            }
            String shopKey = n.getChapterId() + ":" + n.getMerchantMemberId();
            // 门店照片:承接方写权益时上传的那一张就是这个位置的卡图;没有则保持节点原图(端上再回落主题封面)。
            String storefront = PerkDisplayTerms.storefront(read.perkTermsByChapterMerchant == null ? null
                    : read.perkTermsByChapterMerchant.get(shopKey));
            if (storefront != null) m.put("imgUrl", storefront);
            // P1-9:这家店的供给已退出(WITHDRAWN)或补位中(REPLACING)⇒ 端上收起核销码入口,显示「门店调整中」。
            String supplyState = read.supplyStateByChapterMerchant == null ? null
                    : read.supplyStateByChapterMerchant.get(shopKey);
            if (supplyState != null) m.put("supplyState", supplyState);
        }
        // 节点验证方式（来自模板）：0/null 无需(到点即完成) 1文字 3选项 4扫码 5GPS到达
        Integer validationMethod = null;
        CmsMemberTemplate tpl = null;
        if (n.getTemplateId() != null) {
            tpl = frozenContent ? playNodeContext.frozenTemplateView(n, content)
                    : cmsMemberTemplateService.selectCmsMemberTemplateById(n.getTemplateId());
            if (tpl != null && lang != null) {
                contentI18n.localize(lang, tpl);
                // 站点或玩法任一已译即标 en;两边都只有中文才标 zh
                if ("en".equals(tpl.getContentLang())) m.put("contentLang", "en");
            }
            if (tpl != null) {
                validationMethod = tpl.getValidationMethod();
                // 答题型节点下发题面（不下发答案/正确项，防作弊）
                if (validationMethod != null && (validationMethod == 1 || validationMethod == 3)) {
                    m.put("question", tpl.getQuestionName());
                    // 题干配图/配音是题面的一部分（看图答题 / 听音答题），与 question 同一档可见性：
                    // 不答题就看不到，答题型节点才下发。答案 questionAnswer/correctAnswer 仍不下发。
                    m.put("questionImg", tpl.getQuestionImg());
                    m.put("questionAudio", tpl.getQuestionAudio());
                }
                if (validationMethod != null && validationMethod == 3) {
                    Map<String, Object> opts = new LinkedHashMap<>();
                    opts.put("A", tpl.getQuestionA());
                    opts.put("B", tpl.getQuestionB());
                    opts.put("C", tpl.getQuestionC());
                    opts.put("D", tpl.getQuestionD());
                    m.put("options", opts);
                    // ⚠️ 另发一个 map，不动 options 的形状 —— play 页已经在消费 {A:"文本"}，
                    //    把它改成对象会让所有旧客户端把 [object Object] 当选项文本渲染出来。
                    m.put("optionMedia", QuestionOptionMedia.parse(tpl.getQuestionOptionMediaJson()));
                }
                // 游戏模板「呈现字段」(游戏启动页/进行页渲染用；敏感答案 questionAnswer/correctAnswer 不下发)
                m.put("gameTitle", tpl.getTitle());
                m.put("duration", tpl.getDuration());
                m.put("difficulty", tpl.getDifficulty());
                m.put("players", tpl.getPlayers());
                m.put("requiredMaterials", tpl.getRequiredMaterials());
                // 承接方现场层:规则怎么讲是商家的事(他的店、他的动线),没配才回落主办方模板。
                // 玩法本身(题/答案/验证方式)不在此列 —— 那是主办方的,见 INodeMerchantOverrideService。
                m.put("ruleInstructions",
                        nodeMerchantOverrideService.forNode(n.getId())
                                .ruleInstructionsOr(tpl.getRuleInstructions()));
                m.put("storyText", tpl.getStoryText());
                m.put("storyImg", tpl.getStoryImg());
                boolean hasHint = StringUtils.isNotEmpty(tpl.getHint1()) || StringUtils.isNotEmpty(tpl.getHint2());
                int configuredHintCount = (StringUtils.isNotEmpty(tpl.getHint1()) ? 1 : 0)
                        + (StringUtils.isNotEmpty(tpl.getHint2()) ? 1 : 0);
                boolean puzzleScoring = read.playMode == PlayMode.LINEAR_ORIENTEERING
                        && validationMethod != null && (validationMethod == 1 || validationMethod == 3);
                if (puzzleScoring) {
                    int usedHintLevel = read.puzzleHintLevelByNode.getOrDefault(n.getId(), 0);
                    List<String> usedHints = new ArrayList<>();
                    if (usedHintLevel >= 1 && StringUtils.isNotEmpty(tpl.getHint1())) usedHints.add(tpl.getHint1());
                    if (usedHintLevel >= 2 && StringUtils.isNotEmpty(tpl.getHint2())) usedHints.add(tpl.getHint2());
                    m.put("puzzleScoring", true);
                    m.put("hintCount", configuredHintCount);
                    m.put("puzzleHintLevel", usedHintLevel);
                    m.put("puzzleScoreCap", PuzzleScorePolicy.solvedScore(usedHintLevel));
                    // r17 #9:答前就写明代价(答对得几分 / 再错扣几分 / 冷却 / 剩余机会),全部服务端算。
                    if (read.answerWrongByNode != null) {
                        int maxTries = validationMethod == 3 ? PuzzleScorePolicy.pickMaxTries(
                                com.chengyinhub.business.service.support.AnswerCostReader.optionCount(
                                        tpl.getQuestionA(), tpl.getQuestionB(), tpl.getQuestionC(), tpl.getQuestionD())) : 0;
                        Map<String, Object> cost = com.chengyinhub.business.service.support.AnswerCostReader.view(
                                PuzzleScorePolicy.solvedScore(usedHintLevel),
                                read.answerWrongByNode.getOrDefault(n.getId(),
                                        com.chengyinhub.business.service.support.AnswerCostReader.WrongStats.NONE),
                                maxTries, System.currentTimeMillis());
                        m.put("answerCost", cost);
                        // 线上老小程序只读 puzzleScoreCap(「当前最高 N 解谜分」):同样要扣掉已答错的代价。
                        m.put("puzzleScoreCap", cost.get("scoreIfCorrect"));
                    }
                    m.put("usedHints", usedHints);
                }
                if (!puzzleScoring) {
                    if (read.hintCost > 0 && hasHint && !read.hintUnlockedNodeIds.contains(n.getId())) {
                        // 收费开闸且未解锁:hint 明文不下发(同上方答案不下发的防作弊口径),只给锁态元数据
                        m.put("hintLocked", true);
                        m.put("hintCost", read.hintCost);
                        m.put("hintCount", configuredHintCount);
                    } else {
                        m.put("hint1", tpl.getHint1());
                        m.put("hint2", tpl.getHint2());
                    }
                }
                // ★ 2026-09-02 安全修复:答案**不再由剧透状态放行**。
                //
                // 本文件下面(FREE_COLLECT 支)早就写死了这条原则:
                //   「剧透保护管的是**剧情文本**该不该提前看见,不是答案该不该提前拿到 —— 两件事。」
                // 但那句无条件 removeAll 只落在 FREE_COLLECT 分支里,经典定向这一支
                // 走的是 project(),答案由 SpoilerAccessSnapshot 放行 —— 同一条原则只落实了一半。
                //
                // 而 shouldReveal() = revealAll || revealedIds.contains(id),
                // revealAll 来自 POST /api/spoiler/preference,那个端点**只校验登录**
                // (ApiSpoilerController:41-46),零成本、无需报名、与该团毫无关系也能设。
                // ⇒ 任何登录会员翻一下偏好,再 GET /api/play/nodes 就能拿光整团答案,
                //   不扣分、不留痕。而正规路径 POST /api/spoiler/reveal 会 recordReveal
                //   并把本题解谜分记 0(见本文件 revealAnswer:1088-1097)—— 付费闸等于虚设。
                // 更糟的是兜底链 answerReveal → questionAnswer → correctAnswer:
                //   连没写揭示文案的节点也会漏出**标准答案本身**。
                //
                // 列表接口一律只声明「这题受剧透保护 / 你揭晓过没有」,**不带答案正文**。
                // 要正文只有一条路:走 /reveal 端点,记 0 分、留痕。
                if (spoilerProtectionService != null) {
                    Map<String, Object> spoilerState =
                            spoilerProtectionService.project(read.spoilerAccess, n.getId(), null);
                    spoilerState.remove("answerReveal");   // 双保险:传 null 已不会带正文
                    m.putAll(spoilerState);
                }
                // 文字反馈只在已有完成事实后下发。解题前下发会让客户端把这段话当成答案。
                if (read.doneNodeIds != null && read.doneNodeIds.contains(n.getId())) {
                    m.put("feedbackText", tpl.getFeedbackText());
                }
                m.put("photoRequireDesc", tpl.getPhotoRequireDesc());
                m.put("audioUrl", tpl.getAudioUrl());
                m.put("audioDuration", tpl.getAudioDuration());
                m.put("medalName", tpl.getMedalName());
                m.put("medalStyle", tpl.getMedalStyle() == null ? "glow" : tpl.getMedalStyle());
                m.put("medalImg", tpl.getMedalImg());
                m.put("couponId", tpl.getCouponId());
            }
        }
        return new NodeTask(n, m, validationMethod, tpl);
    }

    void projectFrozenTemplate(NodeProjection read, NodeTask task,
            com.fasterxml.jackson.databind.JsonNode themeNodeConfig) {
        CmsTopicNode n = task.node();
        Map<String, Object> m = task.view();
        Integer validationMethod = task.validationMethod();
        CmsMemberTemplate tpl = task.template();
        String lang = contentLang();
        // 主题运行配置覆盖的玩法同样按模板 id 叠译文(只换展示文字,判题键不动;返回副本,不改快照)
        if (lang != null && themeNodeConfig != null)
            themeNodeConfig = contentI18n.localizeJson(lang, "cms_member_template", tpl.getId(), "advanced_config_json", themeNodeConfig);
        m.put("advancedConfigJson", com.chengyinhub.business.util.AdvancedGamePublicProjection
                .safeConfigJson(themeNodeConfig==null?tpl.getAdvancedConfigJson():themeNodeConfig.toString(),
                        read.bargainOffered));
        rememberAdvancedGame(read, n.getId(), m, themeNodeConfig==null?tpl.getAdvancedConfigJson():themeNodeConfig.toString());
        attachNodeExperienceMetadata(read, m, (String) m.get("advancedConfigJson"));
        // 高级玩法也复用模板题面；答案仍只由服务端判定。
        if (validationMethod != null && validationMethod == 0) {
            m.put("question", tpl.getQuestionName());
            m.put("questionImg", tpl.getQuestionImg());
            m.put("questionAudio", tpl.getQuestionAudio());
        }
        if (validationMethod != null && (validationMethod == ValidationMethod.APP_SENSOR
                || SensorChallengePolicy.isPlayablePhotoFilter(validationMethod,
                tpl.getSensorType(), tpl.getSensorConfig()))) {
            m.put("sensorType", tpl.getSensorType());
            m.put("sensorConfig", tpl.getSensorConfig());
        }
        // 光有 couponId 说不出「这是什么券」,主题介绍只能写「有优惠券」这种空话 ⇒ 补公开投影
        com.chengyinhub.business.domain.vo.PublicCouponSummaryVO nodeCoupon =
                com.chengyinhub.business.domain.vo.PublicCouponSummaryVO.from(resolveCoupon(tpl.getCouponId()));
        if (nodeCoupon != null) m.put("coupon", nodeCoupon);
    }

    /**
     * QA-097b:本站有启用的高级玩法(冻结配置,与 advancedConfigJson 同源)时记下,finishNodes 一次读全路线状态。
     * 前置未解锁的站不记:状态字段不比今天多透露一个字。配置读不出只少这两个字段,不拖垮列表。
     */
    private void rememberAdvancedGame(NodeProjection read, Long nodeId, Map<String, Object> view, String advancedSource) {
        if (nodeId == null || Boolean.TRUE.equals(view.get("locked"))) return;
        try {
            if (ADVANCED_CONFIG.hasEnabledMechanic(advancedSource)) read.advancedGameViews.put(nodeId, view);
        } catch (RuntimeException e) {
            logger.warn("高级玩法配置读取失败,本站不下发玩法状态 topic={} node={}", read.tId, nodeId, e);
        }
    }

    void finishNode(NodeProjection read, NodeTask task) {
        finishNode(read, task, task.node());
    }

    void finishNode(NodeProjection read, NodeTask task, CmsTopicNode currentNode) {
        CmsTopicNode n = task.node();
        Map<String, Object> m = task.view();
        Integer validationMethod = task.validationMethod();
        m.put("validationMethod", validationMethod);
        m.put("needScan", validationMethod != null && validationMethod == 4);
        m.put("needAnswer", validationMethod != null && (validationMethod == 1 || validationMethod == 3));
        m.put("needGps", validationMethod != null && validationMethod == 5);
        m.put("done", read.doneNodeIds.contains(n.getId()));
        m.put("doneAt", read.doneAtMap.get(n.getId())); // 完成时间(epoch),手记按完成顺序排列用
        // 节点完成实际入账探索值:与 advanceProgress 用同一个 resolveNodeXp 真源。
        // 前端节点卡「+N 分」原来写死 12,配了更高探索值的节点会被少报成 12。
        m.put("xp", xpBudgetService == null ? 0 : xpBudgetService.resolveNodeXp(currentNode, read.nodeXpCache));
        PlayerNodeProgress currentProgress = read.progressByNode.get(n.getId());
        m.put("picUrl", currentProgress == null ? null : currentProgress.getPicUrl());
        if (currentProgress != null && currentProgress.getPuzzleScore() != null) {
            m.put("puzzleScore", currentProgress.getPuzzleScore());
            m.put("completionMode", currentProgress.getCompletionMode());
        }
        if (read.playMode == PlayMode.FREE_COLLECT) {
            m.keySet().removeAll(Arrays.asList("answerReveal", "feedbackText", "medalName", "medalStyle",
                    "medalImg", "couponId", "coupon"));
        }
        if (read.playMode == 2 && !playNodeContext.isPureOnlineNode(n)) {
            // S4: 服务端算营业态三态(营业中/即将打烊/已打烊/空),前端地点大卡直接显示(展示字段,与评分排序解耦)
            // M-14(2026-11-02):商家在工作台点了「已打烊」,玩家站点卡沿用同一营业态位显示「今日已打烊」;
            // 只是告知,不挡到店核销。
            m.put("openStatus", merchantClosed(read.merchantClosedCache, n.getMerchantMemberId()) ? MERCHANT_CLOSED_TODAY
                    : PlayNarrativeSupport.computeOpenStatus(n.getBusinessTime(), read.nowMinuteOfDay));
            PlayerNodeProgress proof = read.progressByNode.get(n.getId());
            boolean arrived = proof != null && proof.getCheckinTime() != null;
            boolean selfReported = arrived && StringUtils.isNotBlank(proof.getPicUrl());
            RegistrationEntitlement entitlement = read.entitlementByChapter.get(n.getChapterId());
            boolean redeemed = entitlement != null && Integer.valueOf(1).equals(entitlement.getStatus());
            m.put("arrived", arrived);
            m.put("arrivedAt", arrived ? proof.getCheckinTime() : null);
            m.put("selfReported", selfReported);
            // ★status 在 mode2 承载的是「游戏答完没有」(markShopDayGameDone 把 0→1)，不是节点通关。
            //   下发它是为了让答题写操作有权威回读：响应丢了以后，前端只能靠这一位判断
            //   「刚才那道题到底记上没有」，否则只能让用户重发写请求去试。
            m.put("gameDone", proof != null && Integer.valueOf(1).equals(proof.getStatus()));
            m.put("done", redeemed);
            m.put("doneAt", redeemed ? entitlement.getRedeemedAt() : null);
            Integer inStoreLoad = read.loadUnavailable ? null : read.inStoreLoadByChapter.getOrDefault(n.getChapterId(), 0);
            m.put("inStoreLoad", inStoreLoad);
            com.chengyinhub.business.domain.CmsTopicChapterTemplateMeta capacity =
                    read.capacityByChapter.get(n.getChapterId());
            Double perHour = capacity == null ? null : shopDayServiceCapacityPerHour(
                    capacity.getBatchSize(), capacity.getBatchIntervalMinutes());
            boolean capacityComplete = perHour != null
                    && capacity.getEffortMaxConcurrent() != null;
            if (capacityComplete) {
                Map<String, Object> serviceCapacity = new LinkedHashMap<>();
                serviceCapacity.put("batchSize", capacity.getBatchSize());
                serviceCapacity.put("batchIntervalMinutes", capacity.getBatchIntervalMinutes());
                serviceCapacity.put("maxConcurrent", capacity.getEffortMaxConcurrent());
                serviceCapacity.put("perHour", perHour);
                m.put("serviceCapacity", serviceCapacity);
                m.put("expectedWaitMinutes", shopDayExpectedWaitMinutes(inStoreLoad, perHour));
            } else {
                m.put("serviceCapacity", null);
                m.put("expectedWaitMinutes", null);
            }
            if (capacity == null || capacity.getEffortMaxConcurrent() == null) {
                logger.warn("探店日服务并发缺失，拥挤提示回落 4 人 topic={} chapter={}", read.tId, n.getChapterId());
            }
            m.put("crowded", inStoreLoad == null ? null
                    : inStoreLoad >= shopDayCrowdedThreshold(capacity == null
                            ? null : capacity.getEffortMaxConcurrent()));
            m.put("quantityUnavailable", read.loadUnavailable || read.capacityUnavailable || !capacityComplete);
            // B5 收窄(2026-08-15 用户裁决):配了答题模板的节点保留玩法字段,作「扫码进店后的体验层」;
            // 通关判据不变(票侧 isTopicCompleted);未配游戏的节点照旧整组剥离——凭证与记录之外不多给一个字。
            Object vmRaw = m.get("validationMethod");
            int vmVal = vmRaw instanceof Number ? ((Number) vmRaw).intValue() : 0;
            boolean hasGame = StringUtils.isNotBlank((String) m.get("advancedConfigJson"))
                    || vmVal == ValidationMethod.APP_SENSOR
                    || vmVal == ValidationMethod.PREFERENCE_GROUP
                    || SensorChallengePolicy.isPlayablePhotoFilter(vmVal,
                    (String) m.get("sensorType"), (String) m.get("sensorConfig"))
                    || ((vmVal == 1 || vmVal == 3) && m.get("question") != null
                    && StringUtils.isNotBlank(String.valueOf(m.get("question"))));
            if (!hasGame) {
                m.keySet().removeAll(Arrays.asList("question", "options", "gameTitle", "duration", "difficulty",
                        "players", "requiredMaterials", "storyText", "storyImg", "hintLocked", "hintCost",
                        "hintCount", "hint1", "hint2", "answerReveal", "feedbackText", "audioUrl",
                        "audioDuration", "medalName", "medalStyle", "medalImg", "couponId", "coupon",
                        "validationMethod", "needScan", "needAnswer", "needGps", "sensorType", "sensorConfig",
                        "advancedConfigJson"));
            }
            m.put("hasGame", hasGame);
            // ★ 答案类机密对 ③ 一律剥,与进店与否无关(fail-closed)。
            //   TemplateSecrets 把 answerReveal 与 questionAnswer/correctAnswer/hint1/hint2 并列为机密;
            //   B5 只批了「题面与选项」,没批揭示文案 —— 进店后下发等于答题前抓包就能读到答案揭示。
            //   feedbackText(答错时的话术)同源同理,答错时由 /answer 单发,不预置在列表里。
            //   ⚠️ 2026-08-28:本行一度被剧透保护改成 `if (!revealed) remove(...)`,而上面这段
            //   「一律剥 / fail-closed」的注释原样留着 —— 注释说的和代码做的对不上。
            //   `revealed` 来自 member_spoiler_reveal,是**玩家自己**点「我要看」写出来的,
            //   于是玩家点一下揭示就能在作答前拿到答案揭示,这条付费内容闸等于自己开了。
            //   剧透保护管的是**剧情文本**该不该提前看见,不是答案该不该提前拿到 —— 两件事。
            m.keySet().removeAll(Arrays.asList("answerReveal", "feedbackText"));
            // 探店日通关资产由期级奖励链发放；经典节点模板里的勋章/券不是这条产品的承诺。
            m.keySet().removeAll(Arrays.asList("medalName", "medalStyle", "medalImg", "couponId", "coupon"));
            // C6 延伸:未进店不下发规则/拍摄要求,也不下发题面(防转发店内码远程看题;作答另有硬闸)
            if (!arrived) m.keySet().removeAll(Arrays.asList("ruleInstructions", "photoRequireDesc",
                    "question", "options", "gameTitle", "hint1", "hint2", "storyText",
                    "validationMethod", "sensorType", "sensorConfig"));
        }
        if (read.playMode == PlayMode.FREE_COLLECT) projectFreeExploreVisit(read, n, m);
        read.nodes.add(m);
    }

    /**
     * FE-STORY 5.3:自由探索只下发已到访地点的剧情。到访 = 到店行(扫码或 300 米内点「我已到店」,
     * checkin_time 不为空)、本章已被店员核销(人就在店里)、或纯线上地点。
     * 未到访只保留找地点需要的字段(名称、地址、坐标、营业时间、钩子、外观照片、权益)。
     */
    private void projectFreeExploreVisit(NodeProjection read, CmsTopicNode n, Map<String, Object> m) {
        com.chengyinhub.business.domain.FreeExploreVisitConfig config = read.visitConfigByNode == null ? null
                : read.visitConfigByNode.get(n.getId());
        int check = com.chengyinhub.business.service.support.FreeExploreVisit.normalizeCheck(
                config == null ? null : config.getVisitCheck());
        PlayerNodeProgress proof = read.progressByNode.get(n.getId());
        boolean arrived = proof != null && proof.getCheckinTime() != null;
        RegistrationEntitlement entitlement = read.entitlementByChapter.get(n.getChapterId());
        boolean redeemed = entitlement != null && Integer.valueOf(1).equals(entitlement.getStatus());
        boolean online = playNodeContext.isPureOnlineNode(n)
                || check == com.chengyinhub.business.service.support.FreeExploreVisit.CHECK_ONLINE;
        boolean ownVisit = arrived || redeemed || online;
        // FE-STORY 5.5:同票队友(已领取席位)或同队成员任一人到访,全队解锁本章;权益不共享。
        boolean teamVisit = !ownVisit && n.getChapterId() != null && read.teamVisitedChapterIds != null
                && read.teamVisitedChapterIds.contains(n.getChapterId());
        boolean visited = ownVisit || teamVisit;
        m.put("visited", visited);
        m.put("visitedByTeam", teamVisit);
        m.put("visitTime", arrived ? proof.getCheckinTime() : redeemed ? entitlement.getRedeemedAt() : null);
        m.put("visitCheck", online ? "ONLINE" : com.chengyinhub.business.service.support.FreeExploreVisit.checkLabel(check));
        m.put("visitRadius", com.chengyinhub.business.service.support.ArrivalPolicy.visitRadius(
                config == null ? null : config.getVisitRadiusM()));
        m.put("storyLocked", !visited);
        if (n.getChapterId() != null) {
            read.placeChapterIds.add(n.getChapterId());
            if (visited) read.visitedChapterIds.add(n.getChapterId());
        }
        if (!visited) {
            for (String key : Arrays.asList("description", "cardHookLong", "fragmentText", "storyText", "storyImg")) {
                if (m.containsKey(key)) m.put(key, null);
            }
        }
    }

    /**
     * FE-STORY 5.3 章节级:一章的地点一个都没到访 ⇒ 只给 id / 名称 / 排序。没有地点的章(纯文字章)不锁。
     * 只在自由探索调用;城市定向章节一字不改。
     */
    static List<Map<String, Object>> gateFreeExploreChapters(List<Map<String, Object>> chapters,
            Set<Long> placeChapterIds, Set<Long> visitedChapterIds) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> chapter : chapters) {
            Object rawId = chapter.get("chapterId");
            Long chapterId = rawId instanceof Number ? Long.valueOf(((Number) rawId).longValue())
                    : rawId == null ? null : parseLongOrNull(String.valueOf(rawId));
            boolean locked = chapterId != null && placeChapterIds.contains(chapterId) && !visitedChapterIds.contains(chapterId);
            if (!locked) {
                Map<String, Object> open = new LinkedHashMap<>(chapter);
                if (chapterId != null) open.put("chapterLocked", false);
                out.add(open);
                continue;
            }
            Map<String, Object> teaser = new LinkedHashMap<>();
            teaser.put("chapterId", chapter.get("chapterId"));
            teaser.put("name", chapter.get("name"));
            teaser.put("sortId", chapter.get("sortId"));
            teaser.put("description", null);
            teaser.put("blocks", java.util.Collections.emptyList());
            teaser.put("chapterLocked", true);
            out.add(teaser);
        }
        return out;
    }

    /** r17-L31:主题级 totalTime(秒)/ totalMileage(公里)只在为正数时下发。 */
    static void putRoutePacing(Map<String, Object> data, Long totalTimeSec, java.math.BigDecimal totalMileageKm) {
        if (data == null) return;
        if (totalTimeSec != null && totalTimeSec > 0) data.put("totalTime", totalTimeSec);
        if (totalMileageKm != null && totalMileageKm.signum() > 0) data.put("totalMileage", totalMileageKm);
    }

    private static Long parseLongOrNull(String raw) {
        try { return Long.valueOf(raw.trim()); }
        catch (NumberFormatException e) { return null; }
    }

    /**
     * QA-454:本人进行中的非主题、非共享线性局,站点的 locked / lockReason 跟 /arrive 的路线顺序判据走
     * (ITopicRouteRuntimeService#stationAccess,与 canPlay 共用一条),不另算一份;lockReason 是 /arrive 给玩家的同一句。
     * 已完成的站从不上锁。其余局(无本局、已结束、主题局、共享局、分支局、Beta 试玩)以及判据读失败时维持原口径。
     * 只改这两个字段:地址隐藏与高级玩法状态仍按原前置站口径,逐站投影时已定。
     */
    void applyRouteOrderLocks(NodeProjection read) {
        if (topicRouteRuntimeService == null || !read.registered || read.playMode != PlayMode.LINEAR_ORIENTEERING) return;
        TopicRouteState route = read.routeState;
        if (route == null || route.getSessionId() == null || !TopicRouteState.LINEAR.equals(route.getRouteMode())) return;
        // 共享局:canPlay 对本场共享局一律放行,站序由本场共享命令自己管。
        if (read.contentSnapshot != null && read.contentSnapshot.hasNonNull("gameSessionId")) return;
        if (read.routeTopic != null && Integer.valueOf(1).equals(read.routeTopic.getBetaFlag())) return;
        Map<Long, Boolean> access;
        try {
            access = topicRouteRuntimeService.stationAccess(read.memberId, read.tId, read.progActId);
        } catch (RuntimeException e) {
            logger.warn("站点路线顺序读取失败，维持原口径 topic={} activity={} failureType={}",
                    read.tId, read.progActId, e.getClass().getSimpleName());
            return;
        }
        if (access == null) return;
        for (Map<String, Object> view : read.nodes) {
            if (!(view.get("nodeId") instanceof Long nodeId) || !access.containsKey(nodeId)) continue;
            boolean done = Boolean.TRUE.equals(view.get("done")) || read.completedNodeIds.contains(nodeId);
            boolean locked = !done && !Boolean.TRUE.equals(access.get(nodeId));
            view.put("locked", locked);
            // 解锁的站不能留着前面判据写的锁定原因,否则客户端看到「未锁却有原因」
            if (locked) view.put("lockReason", ITopicRouteRuntimeService.ROUTE_ORDER_LOCKED);
            else view.remove("lockReason");
        }
    }

    Map<String, Object> finishNodes(NodeProjection read) {
        applyRouteOrderLocks(read);
        if (read.playMode == PlayMode.FREE_COLLECT) {
            read.nodes.sort(Comparator.comparing(m -> Boolean.TRUE.equals(m.get("crowded"))));
        }

        com.chengyinhub.business.domain.CmsTopic topicForFlow = cmsTopicService.selectCmsTopicById(read.tId);
        String lang = contentLang();
        if (lang != null && topicForFlow != null) contentI18n.localize(lang, topicForFlow);
        // 条件正文 / 条件内心声音按本局标签下发(2026-09-24「选择有回响」)
        java.util.Set<String> storyTags;
        if (read.contentSnapshot != null) {
            storyTags = new java.util.LinkedHashSet<>();
            for (com.fasterxml.jackson.databind.JsonNode tag : read.contentSnapshot.path("contentTags"))
                if (tag.isTextual()) storyTags.add(tag.asText());
        } else storyTags = topicRouteRuntimeService == null ? java.util.Collections.<String>emptySet()
                : topicRouteRuntimeService.tags(read.memberId, read.tId, read.progActId);
        java.util.function.Supplier<com.chengyinhub.business.service.support.TopicRouteEngine.State> storyRun = storyRun(read, storyTags);
        boolean resolveBlocks = ChapterBlockReadSupport.shouldResolveBlocks(
                topicForFlow == null ? null : topicForFlow.getProductType(), null);

        // 章节列表（章节首次过场/叙事用）；routeGeometry 由前端另调 /api/topic/info-to-user 取（决策 B2）
        List<Map<String, Object>> chapters = new ArrayList<>();
        Map<Long, String> originalChapterAudio = new LinkedHashMap<>();
        for (com.fasterxml.jackson.databind.JsonNode content : read.presentedContents.values()) {
            if (!com.chengyinhub.business.service.support.NodeJourneySnapshot.hasContent(content)
                    || !content.path("nodePresentation").hasNonNull("chapterId")) continue;
            Long chapterId = content.path("nodePresentation").path("chapterId").asLong();
            String audio = content.path("chapterAudioUrl").asText(null);
            if (originalChapterAudio.containsKey(chapterId) && !java.util.Objects.equals(originalChapterAudio.get(chapterId), audio))
                throw new IllegalStateException("章节音频快照不一致");
            originalChapterAudio.put(chapterId, audio);
        }
        Map<String, Object> opening = read.routeState == null ? null : read.routeState.getOpening();
        // 结局章不是路线的一章:不进章节列表(不剧透、不被当成下一章),通关后读 /journey/ending 才播
        java.util.Set<Long> endingChapterIds = com.chengyinhub.business.domain.JourneyStory.endingChapterIds(
                read.contentSnapshot != null ? com.chengyinhub.business.service.support.NodeJourneySnapshot.journeyStory(read.contentSnapshot.toString())
                        : topicForFlow == null ? null : topicForFlow.getJourneyStoryJson());
        if (frozenChapters(read)) {
            // 新制发布:章节呈现只读建局冻结的那一份,实时章节行(改名 / 换图 / 换音频 / 新增章节)
            // 不再改写进行中的局;冻结里缺一章就明确拒绝,不回退实时内容。
            chapters.addAll(frozenChapterViews(read, endingChapterIds, opening, originalChapterAudio,
                    resolveBlocks, storyTags, storyRun));
        } else {
            CmsTopicChapter chapterProbe = new CmsTopicChapter();
            chapterProbe.setTopicId(read.tId);
            List<CmsTopicChapter> chapterList = cmsTopicChapterService.selectCmsTopicChapterList(chapterProbe);
            if (lang != null) contentI18n.localize(lang, chapterList);
            for (CmsTopicChapter c : chapterList) {
                if (endingChapterIds.contains(c.getId())) continue;
                if (opening != null && String.valueOf(c.getId()).equals(String.valueOf(opening.get("chapterId")))) continue;
                if (opening != null && !Boolean.TRUE.equals(opening.get("complete"))) continue;
                Map<String, Object> cm = new LinkedHashMap<>();
                cm.put("chapterId", c.getId());
                if (c.getContentLang() != null) cm.put("contentLang", c.getContentLang());
                cm.put("name", c.getName());
                cm.put("description", c.getDescription());
                cm.put("imgArr", read.playMode == PlayMode.FREE_COLLECT
                        ? PerkDisplayTerms.chapterImg(read.perkTermsByChapterMerchant, c.getId(), c.getImgArr())
                        : c.getImgArr());
                cm.put("totalMileage", c.getTotalMileage());
                cm.put("totalTime", c.getTotalTime());
                cm.put("sortId", c.getSortId());
                cm.put("category", c.getCategory());   // 选章弹窗要显示章节类别(用户裁决)
                cm.put("atmospherePreset", read.playMode == PlayMode.LINEAR_ORIENTEERING
                        ? ChapterAtmospherePreset.normalizeForRead(c.getAtmospherePreset())
                        : ChapterAtmospherePreset.DEFAULT);
                // 章节背景旁白:玩家端进入本章自动播放(2026-09-04 起音频不再是 blocks 里的块)
                cm.put("audioUrl", originalChapterAudio.containsKey(c.getId()) ? originalChapterAudio.get(c.getId()) : c.getAudioUrl());
                // D-82 章节级奖励:章节结束卡的奖励行(空 = 不出这一行)
                cm.put("rewardText", c.getRewardText());
                if (resolveBlocks && ChapterBlockReadSupport.isRequiredChapter(c)) {
                    // 章节呈现冻结上线前发布的老局：blocks 早已冻结在 thoughtChapters 里，那一份优先。
                    List<Object> blocks;
                    if (read.contentSnapshot == null) {
                        blocks = ChapterBlockReadSupport.resolveFromTopicNodes(c, read.nodeList);
                    } else {
                        blocks = java.util.Collections.emptyList();
                        for (com.fasterxml.jackson.databind.JsonNode chapter : read.contentSnapshot.path("thoughtChapters"))
                            if (chapter.path("chapterId").asLong() == c.getId() && chapter.path("blocks").isArray()) {
                                blocks = JSON.convertValue(lang == null ? chapter.path("blocks")
                                        : contentI18n.localizeJson(lang, "cms_topic_chapter", c.getId(), "blocks", chapter.path("blocks")),
                                        new com.fasterxml.jackson.core.type.TypeReference<List<Object>>() { });
                                break;
                            }
                    }
                    cm.put("blocks", ChapterBlockReadSupport.projectForRun(
                            blocks, read.completedNodeIds, storyTags, storyRun, c.getId()));
                }
                chapters.add(cm);
            }
        }
        if (opening != null) chapters.add(0, new LinkedHashMap<>(opening));

        // timeErr 已在会话解析时按活动/自玩分别求得
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("topicId", read.tId);
        // 通行证首屏那段简介必须是**主题**的,不是第一章的。
        // 自由探索一章一商家,拿 chapters[0].description 当简介 ⇒ 首屏在讲第一家店的事,
        // 而这一屏说的是「四家店、30 天、没有顺序」这件整体的事。
        // topicForFlow 在同一作用域里已经无条件取过同一个 tId,不再查第二次
        if (topicForFlow != null) data.put("topicDesc", topicForFlow.getDescription());
        // 顶栏要显示主题名(2026-10-30):此前只有入口 URL 带 topicName,不带时游玩页标题为空(走查 A16 / B11)
        if (topicForFlow != null) data.put("topicName", topicForFlow.getName());
        // 自由探索卡包首屏的底图:主题长图(列表里的封面也是它),前端虚化铺底,没有就退回章节封面
        if (topicForFlow != null) data.put("topicCover", topicForFlow.getImgUrl());
        // 完成页标题、自由探索卡包抬头都要主题名;此前前端读 d.topicName 而这里从没下发 ⇒ 恒空,只能回落章节名。
        if (topicForFlow != null) data.put("topicName", topicForFlow.getName());
        // P0-14:AI 起草的主题在游玩页显示「AI 生成」(判据见 AigcLabel)
        if (topicForFlow != null) data.put("topicAiGenerated",
                com.chengyinhub.business.service.support.AigcLabel.isAiGenerated(topicForFlow.getPublishMode()));
        // 主题配乐(作者媒体,详情页同一条):游玩页作循环底乐,#659 移除的是合成环境音,不是作者音频。
        if (topicForFlow != null) data.put("topicAudioUrl", topicForFlow.getAudioUrl());
        // r17-L31:主题级时长 / 里程(与详情页同一列 cms_topic.total_time / total_mileage)。游玩页「出发前」读数据此显示,
        // 两端与详情页同一个数;加字段,旧客户端不读即无影响;空值 / 非正数不下发
        if (topicForFlow != null) putRoutePacing(data, topicForFlow.getTotalTime(), topicForFlow.getTotalMileage());
        // 故事开局的「初始状态」页只列作者真开了的精力 / 幸运:回执里的 hp/luck 没开也有值(取配置初始值),看不出开没开
        Map<String, Object> vitalsOn = read.contentSnapshot != null
                ? vitalsOn(com.chengyinhub.business.service.support.NodeJourneySnapshot.journeyRules(read.contentSnapshot.toString()))
                : topicForFlow == null ? null : vitalsOn(topicForFlow.getJourneyRulesJson());
        if (vitalsOn != null) data.put("vitalsOn", vitalsOn);
        Map<String, Object> diceRun = read.contentSnapshot == null ? null : diceRun(read.contentSnapshot.toString());
        if (diceRun != null) data.put("diceRun", diceRun);
        com.chengyinhub.business.domain.CmsTopic circleTopic = cmsTopicService.selectCmsTopicById(read.tId);
        if (circleTopic != null && StringUtils.isNotEmpty(circleTopic.getCircleThemeCode())) {
            data.put("circleThemeCode", circleTopic.getCircleThemeCode());
        }
        // 主题画面风格:风格 / 参数 / 转场 / 故事字体,前端 theme-look.js 读不懂就回落默认
        if (cmsTopicMapper != null) data.put("look", cmsTopicMapper.selectLookJsonById(read.tId));
        data.put("mode", read.playMode); // 1经典定向(线性) 2自由定向(全开)
        // CG-ALL-11:城市定向下发路线替代起点与本局开局方式(DESK/ALT/null),客户端结算页据此区分显示。
        if (read.playMode != PlayMode.FREE_COLLECT && runStartFacts != null) {
            data.put("altStations", runStartFacts.altStations(read.tId));
            data.put("runStartMode", runStartFacts.runStartMode(read.memberId, read.progActId, read.tId));
            // 业主 2026-12-22(z50 Q108h):本局是否已过开局闸(跳过不算;先到达再跳过的站算),客户端「开始任务」据此决定要不要先问定位 / 桌面完成。
            data.put("runStarted", runStartFacts.runStarted(read.memberId, read.progActId, read.tId));
        }
        data.put("productType", read.playMode);
        if (read.playMode == PlayMode.LINEAR_ORIENTEERING) {
            Integer personalBest = playerNodeProgressService.selectPuzzlePersonalBest(read.memberId, read.tId);
            if (personalBest != null) data.put("puzzlePersonalBest", personalBest);
        }
        data.put("playable", read.timeErr == null);
        data.put("timeNote", read.timeErr);
        data.put("total", read.nodeList.size());
        // 自由探索同时包含纯内容完成与商家核销；汇总与本次下发节点的 done 保持一致。
        data.put("doneCount", read.playMode == PlayMode.FREE_COLLECT
                ? read.nodes.stream().filter(n -> Boolean.TRUE.equals(n.get("done"))).count()
                : read.doneNodeIds.size());
        data.put("registered", read.registered); // 前端据此显示"请先报名/购票"空态(不阻断只读查看)
        // 旁观带队:未报名但确是本场领队。前端据此放行页面渲染,不据此发任何玩家权益。
        data.put("leadSpectator", read.leadSpectator);
        // M2 自玩会话:标记 + 通行证有效期(前端顶部"自由定向中·有效期至 M/D")
        data.put("selfPlay", read.selfPlay);
        if (read.routeState != null && read.routeState.getSessionId() != null)
            data.put("runKey", read.routeState.getSessionId().toString());
        if (read.selfPlay) {
            data.put("expiresAt", read.passExpiresAt);
        }
        // r17 D8:play 顶栏「距活动结束 X 分钟」只读这两个字段;inGrace = 已过活动结束时间、本局在宽限内继续。
        if (!read.selfPlay && read.playUntil != null) {
            data.put("playUntil", read.playUntil);
            data.put("playUntilInGrace", read.timeErr == null && read.activityEndDate != null
                    && !new Date().before(read.activityEndDate));
        }
        if (read.playMode == PlayMode.FREE_COLLECT) {
            chapters = gateFreeExploreChapters(chapters, read.placeChapterIds, read.visitedChapterIds);
            data.put("storyUnlocked", read.visitedChapterIds.size());
            data.put("storyTotal", read.placeChapterIds.size());
        }
        ChapterPictures.present(chapters, read.tId, read.memberId, mediaReferences);
        data.put("chapters", chapters);
        Object routeState = com.chengyinhub.business.service.support.SecondRouteOffer.isCarol(read.tId)
                ? read.routeState : projectDiceCards(read);
        data.put("nodes", read.nodes);
        List<Map<String, Object>> corridorBeats = resolveTopicCorridorBeats(read, topicForFlow);
        if (!corridorBeats.isEmpty()) {
            data.put("corridorBeats", corridorBeats);
            if (!chapters.isEmpty() && !Boolean.TRUE.equals(chapters.get(0).get("chapterLocked"))) {
                chapters.get(0).put("corridorBeats", corridorBeats);
            }
        }
        // FE-G7:主题级「只有权益、没有游戏」(判据见 PerkDisplayTerms.perkOnly)。只在为 true 时加字段,
        // 其余情况不下发,城市定向等既有 /nodes 响应保持与改动前快照逐字一致(CityRouteNodesSnapshotTest)。
        if (Boolean.TRUE.equals(PerkDisplayTerms.perkOnly(read.playMode, read.nodes))) data.put("perkOnly", true);
        // 规则16:当前可玩集合(nodes/total/doneCount)保持原样;本人已正式完成、但已普通下架的节点
        // 另放 historyNodes 供手记/剧情卡只读回看——不进入 total/完成率/解锁/推荐/地图,也不含任何
        // 可写字段(题面/答案/模板/checkinCode),历史卡没有重新挑战入口。
        List<Map<String, Object>> historyNodes = new ArrayList<>();
        if (!read.completedNodeIds.isEmpty() && !playCompletionFacts.topicHistoryBlocked(read.routeTopic)) {
            List<Long> orderedHistory = new ArrayList<>(read.completedNodeIds);
            orderedHistory.sort(Comparator.comparing(
                    (Long id) -> read.doneAtMap.get(id), Comparator.nullsLast(Comparator.naturalOrder())));
            for (Long completedId : orderedHistory) {
                if (completedId == null || read.playableNodeIds.contains(completedId)) continue;
                CmsTopicNode historyNode = playCompletionFacts.historyReadableNode(completedId, read.routeTopic);
                if (historyNode == null) continue;
                Map<String, Object> hm = new LinkedHashMap<>();
                hm.put("nodeId", historyNode.getId());
                hm.put("name", historyNode.getName());
                hm.put("description", historyNode.getDescription());
                hm.put("imgUrl", historyNode.getImgUrl());
                hm.put("sortId", historyNode.getSortId());
                hm.put("chapterId", historyNode.getChapterId());
                hm.put("fragmentText", historyNode.getFragmentText());
                hm.put("done", true);
                hm.put("doneAt", read.doneAtMap.get(completedId));
                hm.put("history", true);
                historyNodes.add(hm);
            }
        }
        data.put("historyNodes", historyNodes);
        if (routeState != null) data.put("routeState", routeState);
        // 主题介绍「这趟能带走什么」:主题级通关奖励(徽章 + 券)。
        // 节点级的 medalName/medalImg/couponId 已经在上面每个 node 里下发,这里只补主题这一层。
        // 三项都空就整块不下发 ⇒ 前端不渲染,不出「奖励」标题下面一片空。
        if (read.playMode != PlayMode.FREE_COLLECT) try {
            com.chengyinhub.business.domain.CmsTopic topicForReward = topicForFlow;
            if (topicForReward != null) {
                Map<String, Object> reward = new LinkedHashMap<>();
                if (StringUtils.isNotEmpty(topicForReward.getFinishMedalName())) {
                    reward.put("finishMedalName", topicForReward.getFinishMedalName());
                    reward.put("finishMedalImg", topicForReward.getFinishMedalImg());
                }
                com.chengyinhub.business.domain.vo.PublicCouponSummaryVO finishCoupon =
                        com.chengyinhub.business.domain.vo.PublicCouponSummaryVO.from(
                                resolveCoupon(topicForReward.getCompleteRewardCouponId()));
                if (finishCoupon != null) reward.put("finishCoupon", finishCoupon);
                if (!reward.isEmpty()) data.put("reward", reward);
            }
        } catch (Exception ignore) {
            // 奖励取不到不影响开玩:整块不下发即可,别把 /nodes 拖成 500
        }
        // 故事变量 {名字}(契约 §3.1):B 的替换点是章节全文与节点 story,它们都来自这条回包,
        // 所以同一份 vars 必须挂在这里(只挂 /api/play/advanced 的会话视图,B 拿不到)。
        // 真源 = StoryVars 一个构造函数,两处共用;这里只捞状态,不各拼一份。
        try {
            Map<String, Object> vars = com.chengyinhub.business.util.StoryVars.fromStateJsons(
                    gameRuntimeSessionMapper.selectStateJsonsByTopic(read.memberId, read.tId, read.progActId));
            if (!vars.isEmpty()) data.put("vars", vars);
        } catch (Exception e) {
            // 变量读不出来只是那几处 {xxx} 不替换,不该把整个节点列表拖成 500;warn 留痕,不静默
            logger.warn("故事变量读取失败 member={} topic={} activity={}", read.memberId, read.tId, read.progActId, e);
        }
        // 咔哒(建档题被改写)那句内心声音按站下发(2026-09-24 存档修复):以前只在打开那一站的玩法时
        // 随会话视图回来,重新进页面后故事流里那一句就消失了。best-effort,读不出来只是少一句话。
        List<com.chengyinhub.business.domain.GameRuntimeSession> ownSessions = null;
        try {
            Map<String, Object> voices = new LinkedHashMap<>();
            List<com.chengyinhub.business.domain.GameRuntimeSession> own =
                    gameRuntimeSessionMapper.selectPlayerSessionsByTopic(read.progActId, read.tId, read.memberId);
            ownSessions = own == null ? java.util.Collections.emptyList() : own;
            for (com.chengyinhub.business.domain.GameRuntimeSession s : own == null
                    ? java.util.Collections.<com.chengyinhub.business.domain.GameRuntimeSession>emptyList() : own) {
                if (s.getNodeId() == null || StringUtils.isBlank(s.getStateJson())) continue;
                com.fasterxml.jackson.databind.JsonNode hits = new com.fasterxml.jackson.databind.ObjectMapper()
                        .readTree(s.getStateJson()).path("profile").path("overrides");
                if (hits.isArray() && hits.size() > 0) voices.put(String.valueOf(s.getNodeId()), hits);
            }
            if (!voices.isEmpty()) data.put("storyVoices", voices);
        } catch (Exception e) {
            logger.warn("咔哒内心声音读取失败 member={} topic={} activity={}", read.memberId, read.tId, read.progActId, e);
        }
        attachAdvancedGameStates(read, ownSessions);
        // 内容身份(只读):复用既有发布版本号 + 冻结内容快照版本,不新造第二身份体系。
        // 有本局冻结时以快照版本为准 —— 那一局的正文/答案/章节都来自快照,不随之后的发布改变。
        Long publishedVersion = read.routeTopic == null ? null : read.routeTopic.getPublishedConfigVersion();
        int contentVersion = read.contentSnapshot == null ? 0
                : com.chengyinhub.business.service.support.NodeJourneySnapshot.contentVersion(read.contentSnapshot);
        if (publishedVersion != null && publishedVersion > 0) data.put("publishedConfigVersion", publishedVersion);
        if (contentVersion > 0) data.put("contentSnapshotVersion", contentVersion);
        // 能力声明只作可选提示:老客户端不传 = supported=null(未确认),既不当成不支持也不阻断读取;
        // 声明本身不授予权益、不改变判定与奖励。
        data.put("compatibility", com.chengyinhub.business.service.support.ContentCapabilityRequirements
                .compatibility(read.contentSnapshot, read.capabilityDeclaration));
        return data;
    }

    // 只扩展本次 nodes 回包，其他接口仍使用原路线状态。运行版本仅用于排除跨次读取。
    private record DiceRouteState(@com.fasterxml.jackson.annotation.JsonUnwrapped TopicRouteState state,
                                  String configVersion) { }

    private static Object nodesRouteState(TopicRouteState state, com.fasterxml.jackson.databind.JsonNode snapshot,
                                          ITopicRouteRuntimeService.DiceNodeCards dice) {
        if (dice == null || dice.configVersion() == null || state.getVersion() == null
                || !state.getVersion().equals(dice.runtimeVersion()) || snapshot == null || snapshot.has("gameSessionId")
                || state.getSessionId() == null || state.getSessionId() <= 0
                || !snapshot.path("contentRouteSessionId").isIntegralNumber()
                || !snapshot.path("contentRouteSessionId").canConvertToLong()
                || snapshot.path("contentRouteSessionId").longValue() != state.getSessionId()) return state;
        return new DiceRouteState(state, dice.configVersion());
    }

    private Object projectDiceCards(NodeProjection read) {
        if (!read.registered || read.leadSpectator || read.timeErr != null || topicRouteRuntimeService == null
                || answerCostSessionMapper == null || read.memberId == null || read.tId == null || read.progActId == null
                || read.routeState == null || read.routeState.getSessionId() == null) return read.routeState;
        ITopicRouteRuntimeService.DiceNodeCards dice = topicRouteRuntimeService.diceNodeCards(
                read.memberId, read.tId, read.progActId, read.routeState.getSessionId(), read.progressByNode);
        Object route = nodesRouteState(read.routeState, read.contentSnapshot, dice);
        if (!(route instanceof DiceRouteState)) return read.routeState;
        // 与往章一样，写入任何节点字段前复核本人当前局，不能拿主题最新发布版本代替本局版本。
        TopicRouteSession current = answerCostSessionMapper.selectCurrentIdentityByOwner(read.progActId, read.tId, read.memberId);
        if (current == null || !read.routeState.getSessionId().equals(current.getId())
                || !read.memberId.equals(current.getMemberId()) || !read.tId.equals(current.getTopicId())
                || !read.progActId.equals(current.getActivityId()) || StringUtils.isBlank(current.getPlayInstanceId())
                || !read.routeState.getVersion().equals(current.getVersion())
                || current.getConfigVersion() == null || current.getConfigVersion() <= 0
                || !current.getConfigVersion().toString().equals(dice.configVersion())
                || !Integer.valueOf(TopicRouteSession.STATUS_RUNNING).equals(current.getStatus())
                    && !Integer.valueOf(TopicRouteSession.STATUS_COMPLETED).equals(current.getStatus())) return read.routeState;
        for (Map<String, Object> row : read.nodes) {
            com.fasterxml.jackson.databind.JsonNode card = dice.cards().get(row.get("nodeId"));
            if (card == null) continue;
            if (card.has("diceReview")) {
                PlayerNodeProgress proof = read.progressByNode.get(row.get("nodeId"));
                if (proof == null || !current.getPlayInstanceId().equals(proof.getPlayInstanceId())) continue;
            }
            if (card.has("diceAttempts")) row.put("diceAttempts", card.path("diceAttempts").asInt());
            if (!Boolean.TRUE.equals(row.get("done")) || !card.has("diceReview")) continue;
            com.fasterxml.jackson.databind.JsonNode review = com.chengyinhub.business.service.support.DiceQuestionCard.present(
                    card.get("diceReview"), ref -> mediaReferences == null ? null : mediaReferences.publishedPlayUrl(ref, read.memberId));
            if (review != null) row.put("diceReview", review);
        }
        return route;
    }

    /**
     * QA-097b:有启用高级玩法的站加 advancedGameState / advancedGameSessionId(只读,一次读全路线)。
     * 未报名(旁观带队等)没有本人局 ⇒ NOT_STARTED,不查库。读不出 ⇒ 两个字段都不加,warn 留痕,其余照旧。
     */
    private void attachAdvancedGameStates(NodeProjection read,
            List<com.chengyinhub.business.domain.GameRuntimeSession> ownSessions) {
        Map<Long, Map<String, Object>> views = new LinkedHashMap<>();
        for (Map.Entry<Long, Map<String, Object>> e : read.advancedGameViews.entrySet()) {
            Object config = e.getValue().get("advancedConfigJson");
            if (config instanceof String && StringUtils.isNotBlank((String) config)) views.put(e.getKey(), e.getValue());
        }
        if (views.isEmpty()) return;
        if (!read.registered) {
            for (Map<String, Object> view : views.values()) view.put("advancedGameState", "NOT_STARTED");
            return;
        }
        if (advancedGameRuntimeService == null) return;
        try {
            // storyVoices 那次没读到(ownSessions=null)时由服务自己再读一次;读挂了整段不加。
            Map<Long, Map<String, Object>> states = advancedGameRuntimeService.queryAdvancedGameStates(
                    read.memberId, read.progActId, read.tId, views.keySet(), ownSessions);
            for (Map.Entry<Long, Map<String, Object>> e : views.entrySet()) {
                Map<String, Object> state = states == null ? null : states.get(e.getKey());
                Object label = state == null ? null : state.get("advancedGameState");
                if (label == null) continue;
                e.getValue().put("advancedGameState", label);
                Object sessionId = state.get("advancedGameSessionId");
                if (sessionId != null && !"NOT_STARTED".equals(label)) e.getValue().put("advancedGameSessionId", sessionId);
            }
        } catch (Exception e) {
            logger.warn("高级玩法状态读取失败,不下发玩法状态 member={} topic={} activity={}", read.memberId, read.tId, read.progActId, e);
        }
    }

    /**
     * 章节呈现是否随本局冻结。判据是冻结行是否带呈现字段（{@code name} 键）——
     * 章节呈现冻结上线前开的老局没有这些键，继续读实时章节行（与改动前完全一致），
     * <b>不能因为老快照缺新键就拒绝</b>。
     */
    private static boolean frozenChapters(NodeProjection read) {
        if (read.contentSnapshot == null || !read.contentSnapshot.path("thoughtChapters").isArray()) return false;
        for (com.fasterxml.jackson.databind.JsonNode row : read.contentSnapshot.path("thoughtChapters"))
            return row != null && row.isObject() && row.has("name");
        return false;
    }

    /**
     * 只从本局冻结的章节里投影章节列表：顺序按 authorIndex（与发布时章序一致），
     * 呈现字段与 blocks 全部取自冻结行，实时章节行不再参与。
     *
     * <p>拒绝只针对「新局却内容不全」：本局节点挂的章节不在冻结里、或冻结行缺 blocks。
     * 老局根本进不到这里（{@link #frozenChapters} 为 false）。
     */
    private List<Map<String, Object>> frozenChapterViews(NodeProjection read, java.util.Set<Long> endingChapterIds,
            Map<String, Object> opening, Map<Long, String> presentedChapterAudio, boolean resolveBlocks,
            java.util.Set<String> storyTags,
            java.util.function.Supplier<com.chengyinhub.business.service.support.TopicRouteEngine.State> storyRun) {
        com.fasterxml.jackson.databind.JsonNode snapshot = read.contentSnapshot;
        Long openingChapterId = opening == null || opening.get("chapterId") == null ? null
                : Long.valueOf(String.valueOf(opening.get("chapterId")));
        List<com.fasterxml.jackson.databind.JsonNode> rows = new ArrayList<>();
        for (com.fasterxml.jackson.databind.JsonNode row : snapshot.path("thoughtChapters"))
            if (row != null && row.isObject()) rows.add(row);
        rows.sort(Comparator.comparing((com.fasterxml.jackson.databind.JsonNode row) -> row.path("authorIndex").asLong(Long.MAX_VALUE))
                .thenComparing((com.fasterxml.jackson.databind.JsonNode row) -> row.path("chapterId").asLong(Long.MAX_VALUE)));
        java.util.Set<Long> frozenChapterIds = new java.util.HashSet<>();
        for (com.fasterxml.jackson.databind.JsonNode row : rows) frozenChapterIds.add(row.path("chapterId").asLong());
        for (com.fasterxml.jackson.databind.JsonNode content : read.presentedContents.values()) {
            if (!content.path("nodePresentation").hasNonNull("chapterId")) continue;
            long nodeChapterId = content.path("nodePresentation").path("chapterId").asLong();
            if (!frozenChapterIds.contains(nodeChapterId) && !endingChapterIds.contains(nodeChapterId)
                    && (openingChapterId == null || openingChapterId.longValue() != nodeChapterId))
                throw new IllegalStateException("本局章节内容快照不可用");
        }
        List<Map<String, Object>> chapters = new ArrayList<>();
        for (com.fasterxml.jackson.databind.JsonNode row : rows) {
            long chapterId = row.path("chapterId").asLong();
            if (endingChapterIds.contains(chapterId)) continue;
            if (openingChapterId != null && openingChapterId.longValue() == chapterId) continue;
            if (opening != null && !Boolean.TRUE.equals(opening.get("complete"))) continue;
            if (!row.path("blocks").isArray()) throw new IllegalStateException("本局章节内容快照不完整");
            String audio = frozenText(row, "audioUrl");
            if (presentedChapterAudio.containsKey(chapterId)
                    && !java.util.Objects.equals(presentedChapterAudio.get(chapterId), audio))
                throw new IllegalStateException("章节音频快照不一致");
            // 冻结快照里的章节文字按章节 id 叠译文;快照中文与翻译时不同(指纹不符)则保持中文
            CmsTopicChapter frozenCopy = new CmsTopicChapter();
            frozenCopy.setId(chapterId);
            frozenCopy.setName(frozenText(row, "name"));
            frozenCopy.setDescription(frozenText(row, "description"));
            frozenCopy.setRewardText(frozenText(row, "rewardText"));
            String lang = contentLang();
            if (lang != null) contentI18n.localize(lang, frozenCopy);
            Map<String, Object> cm = new LinkedHashMap<>();
            cm.put("chapterId", chapterId);
            if (frozenCopy.getContentLang() != null) cm.put("contentLang", frozenCopy.getContentLang());
            cm.put("name", frozenCopy.getName());
            cm.put("description", frozenCopy.getDescription());
            cm.put("imgArr", read.playMode == PlayMode.FREE_COLLECT
                    ? PerkDisplayTerms.chapterImg(read.perkTermsByChapterMerchant, chapterId, frozenText(row, "imgArr"))
                    : frozenText(row, "imgArr"));
            cm.put("totalMileage", frozenValue(row, "totalMileage"));
            cm.put("totalTime", frozenValue(row, "totalTime"));
            cm.put("sortId", frozenValue(row, "sortId"));
            cm.put("category", frozenText(row, "category"));
            cm.put("atmospherePreset", read.playMode == PlayMode.LINEAR_ORIENTEERING
                    ? ChapterAtmospherePreset.normalizeForRead(frozenText(row, "atmospherePreset"))
                    : ChapterAtmospherePreset.DEFAULT);
            cm.put("audioUrl", audio);
            cm.put("rewardText", frozenCopy.getRewardText());   // D-82;冻结前发布的局没有这键 ⇒ null
            if (resolveBlocks && row.path("required").asBoolean(false)) {
                List<Object> blocks = JSON.convertValue(lang == null ? row.path("blocks")
                        : contentI18n.localizeJson(lang, "cms_topic_chapter", chapterId, "blocks", row.path("blocks")),
                        new com.fasterxml.jackson.core.type.TypeReference<List<Object>>() { });
                cm.put("blocks", ChapterBlockReadSupport.projectForRun(
                        blocks, read.completedNodeIds, storyTags, storyRun, chapterId));
            }
            chapters.add(cm);
        }
        return chapters;
    }

    /**
     * 筛正文块用的整份状态,和 storyTags 同一局;用到才读,一次请求最多读一次。标签以 storyTags 为准,HAS_TAG 的判法不变。
     * 冻结内容不是本人这一局的(没有局、共享的队伍局)不给,那些块照旧不下发。
     */
    private java.util.function.Supplier<com.chengyinhub.business.service.support.TopicRouteEngine.State> storyRun(
            NodeProjection read, java.util.Set<String> storyTags) {
        java.util.List<com.chengyinhub.business.service.support.TopicRouteEngine.State> once = new ArrayList<>(1);
        return () -> {
            if (once.isEmpty()) {
                com.chengyinhub.business.service.support.TopicRouteEngine.State state = topicRouteRuntimeService == null
                        || read.contentSnapshot != null && !read.contentSnapshot.hasNonNull("contentRouteSessionId") ? null
                        : topicRouteRuntimeService.storyState(read.memberId, read.tId, read.progActId);
                if (state != null) state.setTags(storyTags);
                once.add(state);
            }
            return once.get(0);
        };
    }

    private static String frozenText(com.fasterxml.jackson.databind.JsonNode row, String field) {
        com.fasterxml.jackson.databind.JsonNode value = row.get(field);
        return value == null || value.isNull() ? null : value.asText();
    }

    private static Object frozenValue(com.fasterxml.jackson.databind.JsonNode row, String field) {
        com.fasterxml.jackson.databind.JsonNode value = row.get(field);
        return value == null || value.isNull() ? null : JSON.convertValue(value, Object.class);
    }

    /** Request-owned projection values only: no service references or executable continuations. */
    /** r17 #9:与作答入口同一个个人局(路线状态里的局);共享局的编号不属于个人局表,核不上主题 / 场次就当没有。 */
    private com.chengyinhub.business.domain.TopicRouteSession currentRun(NodeProjection read) {
        if (answerCostSessionMapper == null || read.routeState == null || read.routeState.getSessionId() == null) return null;
        try {
            com.chengyinhub.business.domain.TopicRouteSession session =
                    answerCostSessionMapper.selectAccessibleById(read.routeState.getSessionId(), read.memberId);
            long activity = read.progActId == null ? 0L : read.progActId;
            return session == null || !java.util.Objects.equals(session.getTopicId(), read.tId)
                    || (session.getActivityId() == null ? 0L : session.getActivityId()) != activity ? null : session;
        } catch (RuntimeException unavailable) {
            return null;
        }
    }

    static final class NodeProjection {
        com.fasterxml.jackson.databind.JsonNode contentSnapshot;
        /** r17 D8:活动局可玩到的时刻(活动结束,或结束前已开局 = 结束 + 宽限);自玩/无结束时间为 null。 */
        Date playUntil;
        Date activityEndDate;
        final Map<Long,com.fasterxml.jackson.databind.JsonNode> presentedContents = new LinkedHashMap<>();
        final Long memberId;
        final boolean selfPlay;
        final Long tId;
        final Long progActId;
        final String timeErr;
        final boolean registered;
        final boolean leadSpectator;
        final Date passExpiresAt;
        List<CmsTopicNode> nodeList;
        final List<Long> doneNodeIds;
        final Map<Long, Date> doneAtMap;
        final Map<Long, PlayerNodeProgress> progressByNode;
        final Set<Long> completedNodeIds;
        final int hintCost;
        final Set<Long> hintUnlockedNodeIds;
        final List<Map<String, Object>> nodes;
        final SpoilerAccessSnapshot spoilerAccess;
        final int playMode;
        final com.chengyinhub.business.domain.CmsTopic routeTopic;
        final boolean bargainOffered;
        final TopicRouteState routeState;
        Map<Long, Integer> puzzleHintLevelByNode;
        /** r17 #9:本局各站答错事实;{@code null} = 本局不收代价(不下发 answerCost,两端回到原本地口径)。 */
        Map<Long, com.chengyinhub.business.service.support.AnswerCostReader.WrongStats> answerWrongByNode;
        Map<Long, Integer> inStoreLoadByChapter;
        Map<Long, com.chengyinhub.business.domain.CmsTopicChapterTemplateMeta> capacityByChapter;
        boolean loadUnavailable;
        boolean capacityUnavailable;
        Map<String, com.chengyinhub.business.domain.CoopPerk> perkByChapterMerchant;
        Map<String, com.chengyinhub.business.domain.MerchantChapterOffer> perkTermsByChapterMerchant;
        Map<String, String> supplyStateByChapterMerchant;
        Map<Long, Integer> dailyUsedByOffer;
        java.time.LocalDate redeemToday;
        Map<Long, NpcProfileVO> nodeNpcCache;
        Map<Long, Boolean> merchantClosedCache;
        Map<Long, RegistrationEntitlement> entitlementByChapter;
        int nowMinuteOfDay;
        java.util.Set<Long> playableNodeIds;
        Map<Long, Integer> nodeXpCache;
        /** F07:城市定向第一站(到站前唯一下发站图的站)。 */
        Long firstStationId;
        /** FE-STORY:自由探索各地点到访配置(visit_check / visit_radius_m)。 */
        Map<Long, com.chengyinhub.business.domain.FreeExploreVisitConfig> visitConfigByNode;
        /** FE-STORY:本次投影里已到访(可读剧情)的章节。 */
        Set<Long> visitedChapterIds;
        /** FE-STORY:本次投影里有地点的章节。 */
        Set<Long> placeChapterIds;
        /** FE-STORY 5.5:队友到访过的章节(同票席位 / 同队)。 */
        Set<Long> teamVisitedChapterIds;
        /** 端能力声明(可选):不传 = 未声明,兼容结论为未确认,绝不当作不支持。 */
        com.chengyinhub.business.service.support.ContentCapabilityRequirements.Declaration capabilityDeclaration =
                com.chengyinhub.business.service.support.ContentCapabilityRequirements.Declaration.NONE;
        /** 节点模板 advanced_config_json 中收集的行进同步播报节拍，最终与 journey_story_json 合并去重。 */
        final List<Map<String, Object>> templateCorridorBeats = new ArrayList<>();
        /** QA-097b:有启用高级玩法、且未前置上锁的站(nodeId → 该站回包),finishNodes 里补玩法状态。 */
        final Map<Long, Map<String, Object>> advancedGameViews = new LinkedHashMap<>();

        NodeProjection(
                Long memberId,
                boolean selfPlay,
                Long tId,
                Long progActId,
                String timeErr,
                boolean registered,
                boolean leadSpectator,
                Date passExpiresAt,
                List<CmsTopicNode> nodeList,
                List<Long> doneNodeIds,
                Map<Long, Date> doneAtMap,
                Map<Long, PlayerNodeProgress> progressByNode,
                Set<Long> completedNodeIds,
                int hintCost,
                Set<Long> hintUnlockedNodeIds,
                List<Map<String, Object>> nodes,
                SpoilerAccessSnapshot spoilerAccess,
                int playMode,
                com.chengyinhub.business.domain.CmsTopic routeTopic,
                boolean bargainOffered,
                TopicRouteState routeState) {
            this.memberId = memberId;
            this.selfPlay = selfPlay;
            this.tId = tId;
            this.progActId = progActId;
            this.timeErr = timeErr;
            this.registered = registered;
            this.leadSpectator = leadSpectator;
            this.passExpiresAt = passExpiresAt;
            this.nodeList = nodeList;
            this.doneNodeIds = doneNodeIds;
            this.doneAtMap = doneAtMap;
            this.progressByNode = progressByNode;
            this.completedNodeIds = completedNodeIds;
            this.hintCost = hintCost;
            this.hintUnlockedNodeIds = hintUnlockedNodeIds;
            this.nodes = nodes;
            this.spoilerAccess = spoilerAccess;
            this.playMode = playMode;
            this.routeTopic = routeTopic;
            this.bargainOffered = bargainOffered;
            this.routeState = routeState;
        }
    }

    record NodeTask(CmsTopicNode node, Map<String, Object> view,
            Integer validationMethod, CmsMemberTemplate template) { }

    record AssignedRole(String code, String name) { }

    void appendAssignedRole(Map<String, Object> data, AssignedRole role) {
        Map<String, Object> roleView = new LinkedHashMap<>();
        roleView.put("roleCode", role.code());
        roleView.put("roleName", role.name());
        data.put("myRole", roleView);
    }

    /** 分支节点缺少明确可见状态时与 HIDDEN 等价，服务端不把剧情素材交给客户端。 */
    public List<CmsTopicNode> visibleBranchNodes(List<CmsTopicNode> source, TopicRouteState routeState)
    {
        List<CmsTopicNode> visible = new ArrayList<>();
        Map<Long, String> states = routeState == null ? null : routeState.getNodeStates();
        if (source == null || states == null) return visible;
        for (CmsTopicNode node : source) {
            String state = node == null ? null : states.get(node.getId());
            if (TopicRouteState.PLAYABLE.equals(state)
                    || TopicRouteState.DISCOVERED_LOCKED.equals(state)
                    || TopicRouteState.COMPLETED.equals(state)) {
                visible.add(node);
            }
        }
        return visible;
    }

    public static int shopDayCrowdedThreshold(Integer maxConcurrent){
        return maxConcurrent == null ? 4 : Math.max(2, maxConcurrent * 2);
    }

    public static Double shopDayServiceCapacityPerHour(Integer batchSize, Integer batchIntervalMinutes){
        if (batchSize == null || batchSize <= 0 || batchIntervalMinutes == null || batchIntervalMinutes <= 0) {
            return null;
        }
        return batchSize * 60d / batchIntervalMinutes;
    }

    public static Double shopDayExpectedWaitMinutes(Integer inStoreLoad, Double perHour){
        if (inStoreLoad == null || perHour == null || perHour <= 0d) return null;
        return Math.ceil(inStoreLoad / perHour * 60d);
    }

    /** 初始状态开着时,精力 / 幸运各开没开;没开初始状态或规则读不出 → null(前端不出初始状态页里的这两行)。 */
    public static Map<String, Object> vitalsOn(String journeyRulesJson){
        try {
            com.chengyinhub.business.domain.JourneyRules rules = com.chengyinhub.business.domain.JourneyRules.parse(journeyRulesJson);
            if (!rules.isStateEnabled()) return null;
            Map<String, Object> on = new LinkedHashMap<>();
            on.put("hp", rules.getHp().isEnabled());
            on.put("luck", rules.getLuck().isEnabled());
            return on;
        } catch (RuntimeException unreadable) {
            return null;
        }
    }

    /** 掷骰一局:故事页只要知道这一局有没有骰子。只认快照,没开就是 null、不下发。 */
    public static Map<String, Object> diceRun(String snapshotJson) {
        if (com.chengyinhub.business.service.support.DiceRunRules.frozen(snapshotJson) == null) return null;
        Map<String, Object> on = new LinkedHashMap<>();
        on.put("enabled", true);
        on.put("v", com.chengyinhub.business.service.support.DiceRunRules.VERSION);
        return on;
    }

    private static final String[] EXPERIENCE_SECTIONS = {
            "qa", "sort", "match", "classify", "barter", "mixer", "hangman", "blindTaste"
    };

    /**
     * 从节点 advanced_config_json 提取可选的 mistakeCooldownSec / remoteFallbackImage 挂到节点视图，
     * 同时收集模板级 corridorBeats；未配置时绝不写空键，保持既有快照逐字不变。
     */
    private void attachNodeExperienceMetadata(NodeProjection read, Map<String, Object> nodeView, String rawAdvancedConfig) {
        if (StringUtils.isBlank(rawAdvancedConfig)) return;
        com.fasterxml.jackson.databind.JsonNode root;
        try {
            root = JSON.readTree(rawAdvancedConfig);
        } catch (Exception unreadable) {
            return;
        }
        if (root == null || !root.isObject()) return;
        Integer cooldown = extractMistakeCooldownSec(root);
        if (cooldown != null) {
            nodeView.put("mistakeCooldownSec", cooldown);
        }
        String fallbackImg = extractRemoteFallbackImage(root, read.memberId);
        if (StringUtils.isNotBlank(fallbackImg)) {
            nodeView.put("remoteFallbackImage", fallbackImg);
        }
        List<Map<String, Object>> beats = com.chengyinhub.business.util.AdvancedGamePublicProjection
                .projectCorridorBeats(root.get("corridorBeats"));
        if (!beats.isEmpty()) {
            read.templateCorridorBeats.addAll(beats);
        }
    }

    private static Integer extractMistakeCooldownSec(com.fasterxml.jackson.databind.JsonNode root) {
        Integer top = readCooldownValue(root.get("mistakeCooldownSec"));
        if (top != null) return top;
        for (String sec : EXPERIENCE_SECTIONS) {
            com.fasterxml.jackson.databind.JsonNode node = root.path(sec);
            if (!node.isObject() || !node.path("enabled").asBoolean(false)) continue;
            Integer nested = readCooldownValue(node.get("mistakeCooldownSec"));
            if (nested != null) return nested;
        }
        return null;
    }

    private static Integer readCooldownValue(com.fasterxml.jackson.databind.JsonNode val) {
        if (val != null && val.isIntegralNumber() && val.canConvertToInt()) {
            return Integer.valueOf(Math.max(0, Math.min(15, val.asInt())));
        }
        return null;
    }

    private String extractRemoteFallbackImage(com.fasterxml.jackson.databind.JsonNode root, Long memberId) {
        String raw = root.path("remoteFallbackImage").asText("").trim();
        if (raw.isEmpty()) {
            for (String sec : EXPERIENCE_SECTIONS) {
                com.fasterxml.jackson.databind.JsonNode node = root.path(sec);
                if (!node.isObject() || !node.path("enabled").asBoolean(false)) continue;
                String nested = node.path("remoteFallbackImage").asText("").trim();
                if (!nested.isEmpty()) {
                    raw = nested;
                    break;
                }
            }
        }
        if (raw.isEmpty()) return null;
        return projectPlayMediaUrl(raw, memberId);
    }

    /**
     * 合并主题 journey_story_json（仅读取 corridorBeats 数组，绝不触碰 ending/exhibits 等剧透字段）
     * 与本主题各节点模板 advanced_config_json 中的 corridorBeats，按 id 去重并经白名单与媒体闸投影。
     */
    private List<Map<String, Object>> resolveTopicCorridorBeats(NodeProjection read,
            com.chengyinhub.business.domain.CmsTopic topicForFlow) {
        List<Map<String, Object>> merged = new ArrayList<>();
        Set<String> seenIds = new HashSet<>();

        String storyJson = read.contentSnapshot != null
                ? com.chengyinhub.business.service.support.NodeJourneySnapshot.journeyStory(read.contentSnapshot.toString())
                : null;
        if (StringUtils.isBlank(storyJson) && topicForFlow != null) {
            storyJson = topicForFlow.getJourneyStoryJson();
        }
        if (StringUtils.isNotBlank(storyJson)) {
            try {
                com.fasterxml.jackson.databind.JsonNode storyRoot = JSON.readTree(storyJson);
                if (storyRoot != null && storyRoot.isObject()) {
                    List<Map<String, Object>> storyBeats = com.chengyinhub.business.util.AdvancedGamePublicProjection
                            .projectCorridorBeats(storyRoot.get("corridorBeats"));
                    appendUniqueBeats(merged, seenIds, storyBeats, read.memberId);
                }
            } catch (Exception unreadable) {
                logger.warn("corridorBeats 剧情配置解析跳过 topic={}", read.tId);
            }
        }
        appendUniqueBeats(merged, seenIds, read.templateCorridorBeats, read.memberId);
        return merged;
    }

    private void appendUniqueBeats(List<Map<String, Object>> target, Set<String> seenIds,
            List<Map<String, Object>> candidates, Long memberId) {
        if (candidates == null || candidates.isEmpty()) return;
        for (Map<String, Object> beat : candidates) {
            if (beat == null || beat.isEmpty()) continue;
            Object rawId = beat.get("id");
            String id = rawId == null ? "" : String.valueOf(rawId).trim();
            if (!id.isEmpty() && !seenIds.add(id)) continue;
            Map<String, Object> row = new LinkedHashMap<>(beat);
            projectBeatMediaField(row, "audioUrl", memberId);
            projectBeatMediaField(row, "voice", memberId);
            target.add(row);
        }
    }

    private void projectBeatMediaField(Map<String, Object> row, String field, Long memberId) {
        Object rawObj = row.get(field);
        if (!(rawObj instanceof String)) return;
        String raw = ((String) rawObj).trim();
        if (raw.isEmpty()) {
            row.remove(field);
            return;
        }
        String projected = projectPlayMediaUrl(raw, memberId);
        if (StringUtils.isBlank(projected)) {
            row.remove(field);
        } else {
            row.put(field, projected);
        }
    }

    private String projectPlayMediaUrl(String raw, Long memberId) {
        if (StringUtils.isBlank(raw)) return "";
        String trimmed = raw.trim();
        if (com.chengyinhub.business.service.support.AppMediaSchema.isBundledMerchantGameAudio(trimmed)
                || ((trimmed.startsWith("/images/") || trimmed.startsWith("/assets/"))
                && !trimmed.contains("..") && !trimmed.contains("%"))) {
            return trimmed;
        }
        if (mediaReferences == null) return trimmed;
        try {
            String safe = mediaReferences.visibleUrl(trimmed, memberId);
            return safe == null ? "" : safe;
        } catch (RuntimeException unresolvable) {
            return "";
        }
    }
}
