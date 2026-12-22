package com.chengyinhub.business.collectible;

import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.domain.CollectibleItem;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.mapper.CollectibleMapper;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.impl.AppMediaAssetService;
import com.chengyinhub.common.utils.geo.CoordSys;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * bet ② 商家侧:把招牌做成收藏品 —— 草稿 → 提审 → (媒体审核通过)上线 / 未通过 → 暂停 / 恢复 → 下架。
 *
 * <p>归属只取服务端解析的 {@link MerchantAccessContext}:每条写语句都带 merchant_id 与版本 CAS(无 IDOR)。
 * 3D 模型与缩略图必须是当前账号自己经既有上传通道登记的媒体(app_media_asset),模型走人工媒体审核
 * ({@code audit_task} / MediaReviewController),缩略图在上传时已过图片机审。收藏品本身不另建审核队列:
 * 两件媒体都 APPROVED 才上线,任一 REJECTED 即未通过。
 */
@Service
public class CollectibleMerchantService {
    private static final Logger log = LoggerFactory.getLogger(CollectibleMerchantService.class);
    private static final ObjectMapper JSON = new ObjectMapper();

    private final CollectibleMapper mapper;
    private final AppMediaAssetMapper mediaMapper;
    private final AppMediaAssetService mediaService;
    private final CollectibleFeatureGate gate;
    @Autowired(required = false) private IWxContentSecurityService textSecurity;
    @Autowired(required = false) private IUmsMemberService members;
    private Clock clock = Clock.systemUTC();

    @Autowired
    public CollectibleMerchantService(CollectibleMapper mapper, AppMediaAssetMapper mediaMapper,
                                      AppMediaAssetService mediaService, CollectibleFeatureGate gate) {
        this.mapper = mapper;
        this.mediaMapper = mediaMapper;
        this.mediaService = mediaService;
        this.gate = gate;
    }

    void setClock(Clock clock) { this.clock = clock; }

    void setTextSecurity(IWxContentSecurityService textSecurity, IUmsMemberService members) {
        this.textSecurity = textSecurity;
        this.members = members;
    }

    // ================================================================= reads

    /** 本店收藏品 + 每件的本周被找到 / 收藏者;审核中的顺手对账一次(回调丢了也能自愈)。 */
    @Transactional
    public Map<String, Object> list(MerchantAccessContext access) {
        List<CollectibleItem> items = mapper.selectByMerchant(access.getMerchantId());
        Map<Long, long[]> counts = counts(access.getMerchantId(), items);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (CollectibleItem item : items) {
            if (CollectiblePolicy.REVIEW.equals(item.getStatus())) {
                CollectibleItem locked = mapper.selectItemForUpdate(item.getId());
                CollectibleItem after = reconcile(locked);
                if (after != null) {
                    after.setModelReviewState(item.getModelReviewState());
                    after.setThumbnailReviewState(item.getThumbnailReviewState());
                    item = after;
                }
            }
            rows.add(view(item, counts.get(item.getId())));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("items", rows);
        out.put("activeLimit", CollectiblePolicy.MAX_ACTIVE_PER_MERCHANT);
        out.put("tradable", false);
        return out;
    }

    public Map<String, Object> stats(MerchantAccessContext access, Long itemId) {
        CollectibleItem item = owned(access, mapper.selectItem(itemId));
        Map<Long, long[]> counts = counts(access.getMerchantId(), List.of(item));
        long[] c = counts.get(item.getId());
        ZoneId zone = zoneOf(item);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("itemId", item.getId());
        out.put("weekFinds", c == null ? 0 : c[1]);
        out.put("collectors", c == null ? 0 : c[0]);
        out.put("weekStartsAt", CollectiblePolicy.iso(CollectiblePolicy.weekStartUtc(clock.instant(), zone)));
        out.put("timeZone", zone.getId());
        // 不可买卖:没有销售额、没有转售,商家只看到被找到的次数
        out.put("sales", null);
        return out;
    }

    // ================================================================= writes

    @Transactional
    public Map<String, Object> create(MerchantAccessContext access, Map<String, Object> body) {
        JsonNode b = JSON.valueToTree(body == null ? Map.of() : body);
        String requestId = CollectiblePolicy.normalizeRequestId(b.path("requestId").asText(null));
        if (requestId != null) {
            CollectibleItem replay = mapper.selectByRequestId(access.getMerchantId(), requestId);
            if (replay != null) return view(replay, null);
        }
        if (mapper.countActiveByMerchant(access.getMerchantId()) >= CollectiblePolicy.MAX_ACTIVE_PER_MERCHANT) {
            throw CollectibleException.conflict(CollectibleException.LIMIT_REACHED,
                    "一家店最多同时有 " + CollectiblePolicy.MAX_ACTIVE_PER_MERCHANT + " 件收藏品,先下架不用的再做新的");
        }
        CollectibleItem item = new CollectibleItem();
        item.setMerchantId(access.getMerchantId());
        item.setCreatedByMemberId(access.getPrincipalMemberId());
        item.setRequestId(requestId);
        applyFields(access, item, b, null);
        item.setShopCode(CollectiblePolicy.newShopCode());
        LocalDateTime now = CollectiblePolicy.utc(clock.instant());
        item.setCreatedAtUtc(now);
        item.setUpdatedAtUtc(now);
        try {
            if (mapper.insertItem(item) != 1) throw new IllegalStateException("收藏品保存失败");
        } catch (DuplicateKeyException e) {
            CollectibleItem replay = requestId == null ? null : mapper.selectByRequestId(access.getMerchantId(), requestId);
            if (replay == null) throw e;
            return view(replay, null);
        }
        return view(mapper.selectItem(item.getId()), null);
    }

    @Transactional
    public Map<String, Object> update(MerchantAccessContext access, Map<String, Object> body) {
        JsonNode b = JSON.valueToTree(body == null ? Map.of() : body);
        CollectibleItem current = owned(access, mapper.selectItemForUpdate(longValue(b, "itemId")));
        int version = requireVersion(b, current);
        if (!CollectiblePolicy.DRAFT.equals(current.getStatus()) && !CollectiblePolicy.REJECTED.equals(current.getStatus())
                && !missingMedia(current)) {
            throw CollectibleException.conflict(CollectibleException.STATE_CONFLICT,
                    "只有草稿或未通过的收藏品能修改;已上线的请先下架再做新的");
        }
        CollectibleItem next = new CollectibleItem();
        next.setId(current.getId());
        next.setMerchantId(access.getMerchantId());
        next.setVersion(version);
        applyFields(access, next, b, current);
        next.setUpdatedAtUtc(CollectiblePolicy.utc(clock.instant()));
        if (mapper.updateDraft(next) != 1) throw versionConflict();
        return view(mapper.selectItem(current.getId()), null);
    }

    /** 提审:两件媒体齐全且没被驳回;如果媒体已经审核通过,当场上线。 */
    @Transactional
    public Map<String, Object> submit(MerchantAccessContext access, Map<String, Object> body) {
        JsonNode b = JSON.valueToTree(body == null ? Map.of() : body);
        CollectibleItem item = owned(access, mapper.selectItemForUpdate(longValue(b, "itemId")));
        int version = requireVersion(b, item);
        if (!CollectiblePolicy.DRAFT.equals(item.getStatus()) && !CollectiblePolicy.REJECTED.equals(item.getStatus())) {
            throw CollectibleException.conflict(CollectibleException.STATE_CONFLICT, "这件收藏品已经提交过了");
        }
        if (item.getModelAssetId() == null || item.getThumbnailAssetId() == null) {
            throw new CollectibleException(422, CollectibleException.MEDIA_INVALID, "提交前要有 3D 模型和缩略图");
        }
        Map<String, Object> model = mediaMapper.select(item.getModelAssetId());
        Map<String, Object> thumb = mediaMapper.select(item.getThumbnailAssetId());
        if ("REJECTED".equals(state(model)) || "REJECTED".equals(state(thumb))) {
            throw new CollectibleException(422, CollectibleException.MEDIA_INVALID, "模型或缩略图未通过审核,请换一个再提交");
        }
        // 没找到时客户端用缩略图的透明轮廓画剪影;JPEG 没有透明通道,会变成一整块黑。
        // 上传通道按扩展名重编码,所以 .png 的对象键就是真 PNG;这里不为看透明通道去读 OSS。
        if (!isPng(thumb)) {
            throw new CollectibleException(422, CollectibleException.THUMBNAIL_NOT_PNG, "缩略图要用透明背景的 PNG,请重新生成一张");
        }
        if (CollectiblePolicy.LIMITED.equals(item.getRarity())
                && !clock.instant().isBefore(CollectiblePolicy.toInstant(item.getWindowEndUtc()))) {
            throw CollectibleException.badRequest("限时款的结束时间已经过了");
        }
        LocalDateTime now = CollectiblePolicy.utc(clock.instant());
        if (mapper.transition(item.getId(), access.getMerchantId(), item.getStatus(), CollectiblePolicy.REVIEW,
                version, null, now) != 1) {
            throw versionConflict();
        }
        CollectibleItem reviewing = mapper.selectItemForUpdate(item.getId());
        CollectibleItem after = reconcile(reviewing);
        return view(after == null ? reviewing : after, null);
    }

    @Transactional
    public Map<String, Object> pause(MerchantAccessContext access, Map<String, Object> body) {
        return move(access, body, CollectiblePolicy.LIVE, CollectiblePolicy.PAUSED, "只有已上线的收藏品能暂停");
    }

    @Transactional
    public Map<String, Object> resume(MerchantAccessContext access, Map<String, Object> body) {
        JsonNode b = JSON.valueToTree(body == null ? Map.of() : body);
        if (missingMedia(owned(access, mapper.selectItemForUpdate(longValue(b, "itemId"))))) {
            throw new CollectibleException(422, CollectibleException.MEDIA_INVALID,
                    "模型或缩略图已被移除(上传的账号已注销),请重新上传后修改并提交");
        }
        Map<String, Object> view = move(access, body, CollectiblePolicy.PAUSED, CollectiblePolicy.LIVE, "只有暂停中的收藏品能恢复");
        CollectibleItem item = mapper.selectItemForUpdate(((Number) view.get("itemId")).longValue());
        CollectibleItem after = reconcile(item);
        return after == null ? view : view(after, null);
    }

    /** 下架是终态:玩家再也找不到它,已经收下的人还留着。 */
    @Transactional
    public Map<String, Object> retire(MerchantAccessContext access, Map<String, Object> body) {
        JsonNode b = JSON.valueToTree(body == null ? Map.of() : body);
        CollectibleItem item = owned(access, mapper.selectItemForUpdate(longValue(b, "itemId")));
        int version = requireVersion(b, item);
        if (CollectiblePolicy.RETIRED.equals(item.getStatus())) return view(item, null);
        if (mapper.transition(item.getId(), access.getMerchantId(), item.getStatus(), CollectiblePolicy.RETIRED,
                version, null, CollectiblePolicy.utc(clock.instant())) != 1) {
            throw versionConflict();
        }
        return view(mapper.selectItem(item.getId()), null);
    }

    /** 店里开关(隐藏款条件 MERCHANT_SWITCH):活动日、雨天由店员手动打开。 */
    @Transactional
    public Map<String, Object> hiddenSwitch(MerchantAccessContext access, Map<String, Object> body) {
        JsonNode b = JSON.valueToTree(body == null ? Map.of() : body);
        CollectibleItem item = owned(access, mapper.selectItemForUpdate(longValue(b, "itemId")));
        int version = requireVersion(b, item);
        if (!CollectiblePolicy.HIDDEN.equals(item.getRarity())) {
            throw CollectibleException.conflict(CollectibleException.STATE_CONFLICT, "只有隐藏款有店里开关");
        }
        if (!b.has("on") || !b.get("on").isBoolean()) throw CollectibleException.badRequest("on 需为 true 或 false");
        if (mapper.updateHiddenSwitch(item.getId(), access.getMerchantId(), b.get("on").asBoolean() ? 1 : 0, version,
                CollectiblePolicy.utc(clock.instant())) != 1) {
            throw versionConflict();
        }
        return view(mapper.selectItem(item.getId()), null);
    }

    /** 重置柜台店码:旧码立刻失效(打印出去的码被拍走时用)。 */
    @Transactional
    public Map<String, Object> regenerateShopCode(MerchantAccessContext access, Map<String, Object> body) {
        JsonNode b = JSON.valueToTree(body == null ? Map.of() : body);
        CollectibleItem item = owned(access, mapper.selectItemForUpdate(longValue(b, "itemId")));
        int version = requireVersion(b, item);
        if (mapper.updateShopCode(item.getId(), access.getMerchantId(), CollectiblePolicy.newShopCode(), version,
                CollectiblePolicy.utc(clock.instant())) != 1) {
            throw versionConflict();
        }
        return view(mapper.selectItem(item.getId()), null);
    }

    // ================================================================= review reconciliation

    /**
     * 媒体审核事务提交之后调用(另开事务):把引用该媒体的收藏品推进到上线 / 未通过,或把媒体被撤回的下线。
     * 开关关着不碰收藏品表。失败只记日志 —— 读时还会再对账,不能反过来拖垮审核。
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int reconcileByAsset(Long assetId) {
        if (assetId == null || !gate.enabled()) return 0;
        int changed = 0;
        for (CollectibleItem candidate : mapper.selectAffectedByAsset(assetId)) {
            CollectibleItem locked = mapper.selectItemForUpdate(candidate.getId());
            CollectibleItem after = reconcile(locked);
            if (after != null && locked != null && !after.getStatus().equals(locked.getStatus())) changed++;
        }
        return changed;
    }

    /**
     * 调用方已锁住该行。REVIEW:两件都通过 → LIVE,任一驳回 → REJECTED;LIVE / PAUSED:任一驳回 → REJECTED。
     * 返回最新一行;没有变化时返回入参。
     */
    CollectibleItem reconcile(CollectibleItem item) {
        if (item == null) return null;
        String status = item.getStatus();
        boolean reviewing = CollectiblePolicy.REVIEW.equals(status);
        boolean shown = CollectiblePolicy.LIVE.equals(status) || CollectiblePolicy.PAUSED.equals(status);
        if (!reviewing && !shown) return item;
        Map<String, Object> model = item.getModelAssetId() == null ? null : mediaMapper.select(item.getModelAssetId());
        Map<String, Object> thumb = item.getThumbnailAssetId() == null ? null : mediaMapper.select(item.getThumbnailAssetId());
        String target = null;
        String reason = null;
        if ("REJECTED".equals(state(model)) || "REJECTED".equals(state(thumb)) || model == null || thumb == null) {
            target = CollectiblePolicy.REJECTED;
            reason = firstReason(model, thumb, shown ? "模型或缩略图已被撤回,请换一个重新提交" : "模型或缩略图未通过审核");
        } else if (reviewing && "APPROVED".equals(state(model)) && "APPROVED".equals(state(thumb))) {
            target = CollectiblePolicy.LIVE;
        }
        if (target == null) return item;
        if (mapper.transition(item.getId(), null, status, target, item.getVersion(), reason,
                CollectiblePolicy.utc(clock.instant())) != 1) {
            log.warn("收藏品对账 CAS 未命中,保持原状 itemId={} status={} target={}", item.getId(), status, target);
            return item;
        }
        return mapper.selectItem(item.getId());
    }

    // ================================================================= helpers

    private Map<String, Object> move(MerchantAccessContext access, Map<String, Object> body, String from, String to,
                                     String wrongState) {
        JsonNode b = JSON.valueToTree(body == null ? Map.of() : body);
        CollectibleItem item = owned(access, mapper.selectItemForUpdate(longValue(b, "itemId")));
        int version = requireVersion(b, item);
        if (!from.equals(item.getStatus())) throw CollectibleException.conflict(CollectibleException.STATE_CONFLICT, wrongState);
        if (mapper.transition(item.getId(), access.getMerchantId(), from, to, version, null,
                CollectiblePolicy.utc(clock.instant())) != 1) {
            throw versionConflict();
        }
        return view(mapper.selectItem(item.getId()), null);
    }

    /** 解析 + 校验可编辑字段,写进 target。current 非空表示修改(媒体未换时沿用)。 */
    private void applyFields(MerchantAccessContext access, CollectibleItem target, JsonNode b, CollectibleItem current) {
        String name = CollectiblePolicy.requireText(b.path("name").asText(null), CollectiblePolicy.MAX_NAME, "名字", true);
        String story = CollectiblePolicy.requireText(b.path("story").asText(null), CollectiblePolicy.MAX_STORY, "故事", true);
        String rarity = CollectiblePolicy.normalizeRarity(b.path("rarity").asText(null));
        String city = CollectiblePolicy.requireText(b.path("cityName").asText(null), CollectiblePolicy.MAX_PLACE, "城市", true);
        String district = CollectiblePolicy.requireText(b.path("districtName").asText(null), CollectiblePolicy.MAX_PLACE, "区", false);
        ZoneId zone = CollectiblePolicy.zone(b.path("timeZone").asText(null));
        String hint = null;
        String ruleJson = null;
        Long variantOf = null;
        Instant start = null;
        Instant end = null;
        if (CollectiblePolicy.LIMITED.equals(rarity)) {
            JsonNode window = b.path("window");
            start = CollectiblePolicy.parseInstant(window.path("startsAt").asText(null), "开始时间");
            end = CollectiblePolicy.parseInstant(window.path("endsAt").asText(null), "结束时间");
            CollectiblePolicy.validateWindow(start, end);
        } else if (CollectiblePolicy.HIDDEN.equals(rarity)) {
            ruleJson = CollectiblePolicy.normalizeHiddenRule(b.get("hiddenRule"));
            hint = CollectiblePolicy.requireText(b.path("hiddenHint").asText(null), CollectiblePolicy.MAX_HINT, "提示", false);
            if (b.hasNonNull("variantOfItemId")) {
                variantOf = longValue(b, "variantOfItemId");
                CollectibleItem base = mapper.selectItem(variantOf);
                if (base == null || !access.getMerchantId().equals(base.getMerchantId())
                        || CollectiblePolicy.HIDDEN.equals(base.getRarity())
                        || CollectiblePolicy.RETIRED.equals(base.getStatus())
                        || (current != null && base.getId().equals(current.getId()))) {
                    throw CollectibleException.badRequest("隐藏款要挂在本店一件没下架的常驻或限时收藏品上");
                }
            }
        }
        checkText(access.getPrincipalMemberId(), name, story, hint);

        JsonNode loc = b.path("location");
        CoordSys sys = CoordSys.parse(loc.path("coordSystem").asText("WGS84"));
        if (sys == null) throw CollectibleException.badRequest("坐标系只能是 WGS84、GCJ02 或 BD09");
        Double lat = loc.path("lat").isNumber() ? loc.path("lat").asDouble() : null;
        Double lng = loc.path("lng").isNumber() ? loc.path("lng").asDouble() : null;
        GeoCoordinates.Parsed point = GeoCoordinates.parse(lng, lat, sys);
        if (!point.clean()) throw CollectibleException.badRequest("请在地图上选好门店位置");
        int radius = CollectiblePolicy.radius(loc.path("radiusM").isInt() ? loc.path("radiusM").asInt() : null);

        Long modelId = b.hasNonNull("modelAssetId") ? longValue(b, "modelAssetId") : null;
        Long thumbId = b.hasNonNull("thumbnailAssetId") ? longValue(b, "thumbnailAssetId") : null;
        String format = null;
        if (modelId != null) {
            boolean unchanged = current != null && modelId.equals(current.getModelAssetId());
            Map<String, Object> row = unchanged ? mediaMapper.select(modelId) : ownedMedia(access, modelId, "MODEL3D");
            format = CollectiblePolicy.modelFormat(row == null ? null : String.valueOf(row.get("objectKey")));
            if (format == null) throw new CollectibleException(422, CollectibleException.MEDIA_INVALID, "3D 模型只支持 USDZ 或 GLB");
            Object ai = row.get("aiModel");
            if (ai != null && !String.valueOf(ai).trim().isEmpty()) {
                throw new CollectibleException(422, CollectibleException.MEDIA_INVALID, "暂不接受 AI 生成的 3D 模型,请用实物扫描或导入");
            }
        }
        if (thumbId != null && (current == null || !thumbId.equals(current.getThumbnailAssetId()))) {
            ownedMedia(access, thumbId, "IMAGE");
        }

        target.setName(name);
        target.setStory(story);
        target.setRarity(rarity);
        target.setVariantOfItemId(variantOf);
        target.setWindowStartUtc(CollectiblePolicy.utc(start));
        target.setWindowEndUtc(CollectiblePolicy.utc(end));
        target.setHiddenRuleJson(ruleJson);
        target.setHiddenHint(hint);
        target.setTimeZone(zone.getId());
        target.setCityName(city);
        target.setDistrictName(district);
        target.setLat(BigDecimal.valueOf(point.point().lat()).setScale(7, RoundingMode.HALF_UP));
        target.setLng(BigDecimal.valueOf(point.point().lng()).setScale(7, RoundingMode.HALF_UP));
        target.setCoordSystem("WGS84");
        target.setRadiusM(radius);
        target.setModelAssetId(modelId);
        target.setModelFormat(format);
        target.setThumbnailAssetId(thumbId);
    }

    private Map<String, Object> ownedMedia(MerchantAccessContext access, Long assetId, String mediaType) {
        Map<String, Object> row = mediaMapper.select(assetId);
        if (row == null || !"APP".equals(row.get("ownerType")) || !(row.get("memberId") instanceof Number)
                || ((Number) row.get("memberId")).longValue() != access.getPrincipalMemberId().longValue()) {
            throw new CollectibleException(403, CollectibleException.MEDIA_INVALID, "只能用本账号上传的文件,请重新上传");
        }
        if (!mediaType.equals(row.get("mediaType"))) {
            throw new CollectibleException(422, CollectibleException.MEDIA_INVALID,
                    "MODEL3D".equals(mediaType) ? "这不是 3D 模型文件" : "缩略图需是图片");
        }
        if ("REJECTED".equals(row.get("reviewState"))) {
            throw new CollectibleException(422, CollectibleException.MEDIA_INVALID, "这个文件没通过审核,请换一个");
        }
        return row;
    }

    private void checkText(Long memberId, String name, String story, String hint) {
        String joined = IWxContentSecurityService.joinText(name, story, hint);
        if (CollectiblePolicy.looksPromotional(joined)) {
            throw new CollectibleException(422, CollectibleException.TEXT_REJECTED,
                    "收藏品不带价格和优惠信息,写这件东西本身的故事就好");
        }
        if (textSecurity != null && members != null) {
            String risk = IWxContentSecurityService.checkTextAsMember(textSecurity, members, memberId, joined);
            if (risk != null) throw new CollectibleException(422, CollectibleException.TEXT_REJECTED, risk);
        }
    }

    private Map<Long, long[]> counts(Long merchantId, List<CollectibleItem> items) {
        Map<Long, long[]> out = new HashMap<>();
        if (items.isEmpty()) return out;
        ZoneId zone = zoneOf(items.get(0));
        LocalDateTime since = CollectiblePolicy.weekStartUtc(clock.instant(), zone);
        for (Map<String, Object> row : mapper.selectMerchantCounts(merchantId, since)) {
            Object id = row.get("itemId");
            if (!(id instanceof Number)) continue;
            out.put(((Number) id).longValue(), new long[] {num(row.get("finds")), num(row.get("weekFinds"))});
        }
        return out;
    }

    private Map<String, Object> view(CollectibleItem item, long[] counts) {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("itemId", item.getId());
        v.put("status", item.getStatus());
        v.put("name", item.getName());
        v.put("story", item.getStory());
        v.put("rarity", item.getRarity());
        v.put("variantOfItemId", item.getVariantOfItemId());
        if (CollectiblePolicy.LIMITED.equals(item.getRarity())) {
            Map<String, Object> window = new LinkedHashMap<>();
            window.put("startsAt", CollectiblePolicy.iso(item.getWindowStartUtc()));
            window.put("endsAt", CollectiblePolicy.iso(item.getWindowEndUtc()));
            v.put("window", window);
        }
        if (CollectiblePolicy.HIDDEN.equals(item.getRarity())) {
            try {
                v.put("hiddenRule", item.getHiddenRuleJson() == null ? null : JSON.readTree(item.getHiddenRuleJson()));
            } catch (Exception e) {
                v.put("hiddenRule", null);
            }
            v.put("hiddenHint", item.getHiddenHint());
            v.put("hiddenSwitchOn", item.getHiddenSwitchOn() != null && item.getHiddenSwitchOn() == 1);
        }
        v.put("timeZone", item.getTimeZone());
        v.put("cityName", item.getCityName());
        v.put("districtName", item.getDistrictName());
        Map<String, Object> location = new LinkedHashMap<>();
        location.put("lat", item.getLat());
        location.put("lng", item.getLng());
        location.put("coordSystem", "WGS84");
        location.put("radiusM", item.getRadiusM());
        v.put("location", location);
        v.put("shopCode", item.getShopCode());
        Map<String, Object> model = new LinkedHashMap<>();
        model.put("assetId", item.getModelAssetId());
        model.put("format", item.getModelFormat());
        model.put("reviewState", item.getModelReviewState());
        v.put("model", model);
        Map<String, Object> thumb = new LinkedHashMap<>();
        thumb.put("assetId", item.getThumbnailAssetId());
        thumb.put("reviewState", item.getThumbnailReviewState());
        thumb.put("url", approvedUrl(item.getThumbnailAssetId(), item.getThumbnailReviewState()));
        v.put("thumbnail", thumb);
        v.put("reviewReason", item.getReviewReason());
        v.put("collectors", counts == null ? 0 : counts[0]);
        v.put("weekFinds", counts == null ? 0 : counts[1]);
        v.put("tradable", false);
        v.put("version", item.getVersion());
        v.put("submittedAt", CollectiblePolicy.iso(item.getSubmittedAtUtc()));
        v.put("liveAt", CollectiblePolicy.iso(item.getLiveAtUtc()));
        v.put("retiredAt", CollectiblePolicy.iso(item.getRetiredAtUtc()));
        v.put("createdAt", CollectiblePolicy.iso(item.getCreatedAtUtc()));
        v.put("updatedAt", CollectiblePolicy.iso(item.getUpdatedAtUtc()));
        return v;
    }

    private String approvedUrl(Long assetId, String reviewState) {
        if (assetId == null || !"APPROVED".equals(reviewState)) return null;
        try {
            return mediaService.approvedUrl(assetId);
        } catch (RuntimeException e) {
            return null;
        }
    }

    /** 暂停中、且模型或缩略图已被放下(上传的账号注销):允许修改补上文件,不允许直接恢复。 */
    private static boolean missingMedia(CollectibleItem item) {
        return CollectiblePolicy.PAUSED.equals(item.getStatus())
                && (item.getModelAssetId() == null || item.getThumbnailAssetId() == null);
    }

    private static CollectibleItem owned(MerchantAccessContext access, CollectibleItem item) {
        if (item == null || access == null || !access.getMerchantId().equals(item.getMerchantId())) {
            throw CollectibleException.notFound("收藏品不存在");
        }
        return item;
    }

    private static int requireVersion(JsonNode b, CollectibleItem item) {
        if (!b.path("version").isInt()) throw CollectibleException.badRequest("缺少版本号,请刷新后重试");
        int version = b.path("version").asInt();
        if (item.getVersion() == null || item.getVersion() != version) throw versionConflict();
        return version;
    }

    private static CollectibleException versionConflict() {
        return CollectibleException.conflict(CollectibleException.VERSION_CONFLICT, "收藏品已被修改,请刷新后重试");
    }

    private static Long longValue(JsonNode b, String key) {
        JsonNode node = b.get(key);
        if (node == null || node.isNull()) throw CollectibleException.badRequest("缺少 " + key);
        if (node.isIntegralNumber() && node.asLong() > 0) return node.asLong();
        if (node.isTextual() && node.asText().matches("[1-9][0-9]{0,18}")) return Long.valueOf(node.asText());
        throw CollectibleException.badRequest(key + " 格式不正确");
    }

    private static String state(Map<String, Object> media) {
        return media == null ? null : (String) media.get("reviewState");
    }

    private static boolean isPng(Map<String, Object> media) {
        Object key = media == null ? null : media.get("objectKey");
        return key != null && String.valueOf(key).toLowerCase(java.util.Locale.ROOT).endsWith(".png");
    }

    private static String firstReason(Map<String, Object> model, Map<String, Object> thumb, String fallback) {
        for (Map<String, Object> m : java.util.Arrays.asList(model, thumb)) {
            if (m != null && "REJECTED".equals(m.get("reviewState")) && m.get("reviewReason") != null
                    && !String.valueOf(m.get("reviewReason")).trim().isEmpty()) {
                return String.valueOf(m.get("reviewReason"));
            }
        }
        return fallback;
    }

    private static long num(Object value) {
        return value instanceof Number ? ((Number) value).longValue() : 0L;
    }

    private static ZoneId zoneOf(CollectibleItem item) {
        try {
            return ZoneId.of(item.getTimeZone() == null ? CollectiblePolicy.DEFAULT_TIME_ZONE : item.getTimeZone());
        } catch (RuntimeException e) {
            return ZoneId.of(CollectiblePolicy.DEFAULT_TIME_ZONE);
        }
    }
}
