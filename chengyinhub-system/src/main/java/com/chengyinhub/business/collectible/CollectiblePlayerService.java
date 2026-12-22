package com.chengyinhub.business.collectible;

import com.chengyinhub.business.domain.CollectibleFind;
import com.chengyinhub.business.domain.CollectibleItem;
import com.chengyinhub.business.mapper.CollectibleMapper;
import com.chengyinhub.business.service.impl.AppMediaAssetService;
import com.chengyinhub.common.utils.geo.CoordSys;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * bet ② 玩家侧:到店找到 → 收下 → 我的城市收藏册 → 详情 → 删除找到记录 / 清空地点记录。
 *
 * <p>护栏:
 * <ul>
 *   <li>每人每件一条(uk_collectible_find_member);重复收下返回原记录(already=true),不另发。</li>
 *   <li>到店凭证:柜台店码,或定位在半径内(精度 ≤ 100 m);AR 识别不参与判定。</li>
 *   <li>位置记录单独同意:recordLocation=false 时只用定位做一次到店判断,不落坐标;可逐条删除、可一键清空。</li>
 *   <li>不可买卖、不可转让:没有转让 / 出售 / 抽取端点;分享不给任何奖励(本服务不感知分享)。</li>
 * </ul>
 */
@Service
public class CollectiblePlayerService {
    private static final ObjectMapper JSON = new ObjectMapper();

    private final CollectibleMapper mapper;
    private final AppMediaAssetService mediaService;
    private final TransactionOperations tx;
    private Clock clock = Clock.systemUTC();

    @Autowired
    public CollectiblePlayerService(CollectibleMapper mapper, AppMediaAssetService mediaService,
                                    PlatformTransactionManager transactionManager) {
        this(mapper, mediaService, new TransactionTemplate(transactionManager));
    }

    CollectiblePlayerService(CollectibleMapper mapper, AppMediaAssetService mediaService, TransactionOperations tx) {
        this.mapper = mapper;
        this.mediaService = mediaService;
        this.tx = tx;
    }

    void setClock(Clock clock) { this.clock = clock; }

    // ================================================================= reads

    /** 到店时这家店里能找的收藏品(含已收下的、隐藏款提示);不需要定位。 */
    public Map<String, Object> shop(Long memberId, Long merchantId) {
        requireMember(memberId);
        if (merchantId == null || merchantId <= 0) throw CollectibleException.badRequest("缺少门店");
        Instant now = clock.instant();
        List<Map<String, Object>> rows = new ArrayList<>();
        String merchantName = null;
        for (CollectibleItem item : mapper.selectShopItems(merchantId, memberId)) {
            merchantName = item.getMerchantName();
            rows.add(view(item, now, false));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("merchantId", merchantId);
        out.put("merchantName", merchantName);
        out.put("items", rows);
        out.put("serverTime", Instant.ofEpochSecond(now.getEpochSecond()).toString());
        return out;
    }

    /** 一座城的收藏册;city 为空时取玩家收得最多 / 在架最多的那座城。 */
    public Map<String, Object> collection(Long memberId, String cityName, String districtName) {
        requireMember(memberId);
        List<Map<String, Object>> cities = mapper.selectCities(memberId);
        String city = cityName == null || cityName.trim().isEmpty() ? null : cityName.trim();
        if (city == null && !cities.isEmpty()) city = String.valueOf(cities.get(0).get("cityName"));
        String district = districtName == null || districtName.trim().isEmpty() ? null : districtName.trim();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("cityName", city);
        out.put("districtName", district);
        List<Map<String, Object>> rows = new ArrayList<>();
        Map<String, int[]> districts = new TreeMap<>();
        int found = 0;
        if (city != null) {
            Instant now = clock.instant();
            for (CollectibleItem item : mapper.selectCityCollection(memberId, city, null)) {
                String d = item.getDistrictName() == null ? "" : item.getDistrictName();
                int[] c = districts.computeIfAbsent(d, k -> new int[2]);
                c[0]++;
                if (item.getFindId() != null) c[1]++;
                if (district != null && !district.equals(item.getDistrictName())) continue;
                if (item.getFindId() != null) found++;
                rows.add(view(item, now, true));
            }
        }
        List<Map<String, Object>> districtRows = new ArrayList<>();
        for (Map.Entry<String, int[]> e : districts.entrySet()) {
            if (e.getKey().isEmpty()) continue;
            Map<String, Object> d = new LinkedHashMap<>();
            d.put("districtName", e.getKey());
            d.put("total", e.getValue()[0]);
            d.put("found", e.getValue()[1]);
            districtRows.add(d);
        }
        out.put("districts", districtRows);
        out.put("total", rows.size());
        out.put("found", found);
        out.put("items", rows);
        out.put("tradable", false);
        return out;
    }

    public Map<String, Object> cities(Long memberId) {
        requireMember(memberId);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (Map<String, Object> row : mapper.selectCities(memberId)) {
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("cityName", row.get("cityName"));
            c.put("liveCount", num(row.get("liveCount")));
            c.put("foundCount", num(row.get("foundCount")));
            rows.add(c);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("cities", rows);
        return out;
    }

    public Map<String, Object> item(Long memberId, Long itemId) {
        requireMember(memberId);
        CollectibleItem item = itemId == null ? null : mapper.selectPublicItem(itemId, memberId);
        if (item == null || (item.getFindId() == null && !CollectiblePolicy.LIVE.equals(item.getStatus())
                && !CollectiblePolicy.PAUSED.equals(item.getStatus()))) {
            throw CollectibleException.notFound("收藏品不存在");
        }
        Map<String, Object> view = view(item, clock.instant(), false);
        if (item.getFindId() != null) {
            CollectibleFind find = mapper.selectFind(memberId, item.getId());
            if (find != null) {
                @SuppressWarnings("unchecked")
                Map<String, Object> f = (Map<String, Object>) view.get("found");
                f.put("proof", find.getProof());
                f.put("locationRecorded", find.getFoundLat() != null);
            }
        }
        return view;
    }

    // ================================================================= collect

    /**
     * 收下。body:{itemId, requestId?, shopCode?, location?:{lat,lng,accuracyM,coordSystem}, recordLocation}。
     * 重复收下返回原记录(already=true);收藏编号在锁住收藏品行后递增,不复用。
     */
    public Map<String, Object> collect(Long memberId, Map<String, Object> body) {
        requireMember(memberId);
        JsonNode b = JSON.valueToTree(body == null ? Map.of() : body);
        Long itemId = longValue(b, "itemId");
        String requestId = CollectiblePolicy.normalizeRequestId(b.path("requestId").asText(null));
        boolean recordLocation = b.path("recordLocation").asBoolean(false);

        CollectibleItem item = mapper.selectPublicItem(itemId, memberId);
        if (item == null) throw CollectibleException.notFound("收藏品不存在");
        if (item.getFindId() != null) return already(memberId, item);
        Instant now = clock.instant();
        requireAvailable(item, now);

        // ---- 到店凭证:先认店码,再认定位
        GeoCoordinates.Parsed point = parsePoint(b.path("location"));
        String shopCode = b.path("shopCode").asText(null);
        String proof = null;
        if (shopCode != null && !shopCode.trim().isEmpty()
                && CollectiblePolicy.shopCodeMatches(item.getShopCode(), shopCode)) {
            proof = CollectiblePolicy.PROOF_SHOP_CODE;
        }
        if (proof == null && point != null) {
            JsonNode loc = b.path("location");
            Double accuracy = loc.path("accuracyM").isNumber() ? loc.path("accuracyM").asDouble() : null;
            String verdict = CollectiblePolicy.presence(item.getLat().doubleValue(), item.getLng().doubleValue(),
                    item.getRadiusM() == null ? CollectiblePolicy.DEFAULT_RADIUS_M : item.getRadiusM(),
                    point.point().lat(), point.point().lng(), accuracy);
            if (CollectiblePolicy.IN_RANGE.equals(verdict)) {
                proof = CollectiblePolicy.PROOF_GEOFENCE;
            } else if (CollectiblePolicy.LOCATION_UNKNOWN.equals(verdict) && (shopCode == null || shopCode.trim().isEmpty())) {
                throw new CollectibleException(422, CollectibleException.LOCATION_UNKNOWN,
                        "定位不够准,可以输入柜台上的店码");
            }
        }
        if (proof == null) {
            if (point == null && (shopCode == null || shopCode.trim().isEmpty())) {
                throw CollectibleException.badRequest("需要定位或柜台店码确认你在店里");
            }
            throw new CollectibleException(403, CollectibleException.NOT_AT_SHOP,
                    shopCode != null && !shopCode.trim().isEmpty() ? "店码不对,看看柜台上的码" : "你好像不在店里,到店后再试,或输入柜台上的店码");
        }

        final String finalProof = proof;
        final GeoCoordinates.Parsed finalPoint = recordLocation ? point : null;
        try {
            Map<String, Object> result = tx.execute(status -> {
                // 第一条语句就是锁:可重复读下,之后的普通读能看到并发事务已提交的找到记录
                CollectibleItem locked = mapper.selectItemForUpdate(itemId);
                if (locked == null) throw CollectibleException.notFound("收藏品不存在");
                CollectibleFind existing = mapper.selectFind(memberId, itemId);
                if (existing != null) return null;
                requireAvailable(locked, now);
                int seq = locked.getCollectorSeq() == null ? 0 : locked.getCollectorSeq();
                if (mapper.bumpCollectorSeq(itemId, seq) != 1) {
                    throw CollectibleException.conflict(CollectibleException.STATE_CONFLICT, "收的人有点多,请再试一次");
                }
                CollectibleFind find = new CollectibleFind();
                find.setMemberId(memberId);
                find.setItemId(itemId);
                find.setMerchantId(locked.getMerchantId());
                find.setCollectorNo(seq + 1);
                find.setProof(finalProof);
                find.setFoundAtUtc(CollectiblePolicy.utc(now));
                find.setRequestId(requestId);
                if (finalPoint != null) {
                    find.setLocationConsent(1);
                    find.setFoundLat(BigDecimal.valueOf(finalPoint.point().lat()).setScale(7, RoundingMode.HALF_UP));
                    find.setFoundLng(BigDecimal.valueOf(finalPoint.point().lng()).setScale(7, RoundingMode.HALF_UP));
                    find.setCoordSystem("WGS84");
                } else {
                    find.setLocationConsent(0);
                }
                if (mapper.insertFind(find) != 1) throw new IllegalStateException("收藏记录保存失败");
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("already", false);
                out.put("findId", find.getId());
                out.put("collectorNo", find.getCollectorNo());
                out.put("foundAt", CollectiblePolicy.iso(find.getFoundAtUtc()));
                out.put("proof", finalProof);
                out.put("locationRecorded", finalPoint != null);
                return out;
            });
            if (result == null) return already(memberId, item);
            Map<String, Object> out = new LinkedHashMap<>(result);
            out.put("item", view(mapper.selectPublicItem(itemId, memberId), now, false));
            return out;
        } catch (DuplicateKeyException e) {
            // 同一玩家并发两次:另一笔已经落了 uk_collectible_find_member
            if (mapper.selectFind(memberId, itemId) != null) return already(memberId, item);
            throw e;
        }
    }

    // ================================================================= privacy

    /** 删除一条找到记录(连同地点)。收藏编号不回收。 */
    public Map<String, Object> deleteFind(Long memberId, Map<String, Object> body) {
        requireMember(memberId);
        JsonNode b = JSON.valueToTree(body == null ? Map.of() : body);
        Long findId = longValue(b, "findId");
        if (mapper.deleteFind(findId, memberId) != 1) throw CollectibleException.notFound("找到记录不存在");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("deleted", true);
        out.put("findId", findId);
        return out;
    }

    /** 清空本人全部找到地点(收藏本身保留)。设置 → 隐私 → 位置记录 指向这里。 */
    public Map<String, Object> clearLocations(Long memberId) {
        requireMember(memberId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("cleared", mapper.clearFindLocations(memberId));
        return out;
    }

    // ================================================================= helpers

    private Map<String, Object> already(Long memberId, CollectibleItem item) {
        CollectibleFind find = mapper.selectFind(memberId, item.getId());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("already", true);
        out.put("findId", find == null ? item.getFindId() : find.getId());
        out.put("collectorNo", find == null ? item.getCollectorNo() : find.getCollectorNo());
        out.put("foundAt", CollectiblePolicy.iso(find == null ? item.getFoundAtUtc() : find.getFoundAtUtc()));
        out.put("proof", find == null ? null : find.getProof());
        out.put("locationRecorded", find != null && find.getFoundLat() != null);
        CollectibleItem fresh = mapper.selectPublicItem(item.getId(), memberId);
        out.put("item", view(fresh == null ? item : fresh, clock.instant(), false));
        return out;
    }

    private static void requireAvailable(CollectibleItem item, Instant now) {
        String availability = CollectiblePolicy.availability(item, now);
        if (CollectiblePolicy.AVAILABLE.equals(availability)) return;
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("availability", availability);
        String message;
        switch (availability) {
            case CollectiblePolicy.NOT_STARTED: message = "还没到出现的时间"; break;
            case CollectiblePolicy.ENDED: message = "这件限时收藏品已经结束了"; break;
            case CollectiblePolicy.HIDDEN_NOT_NOW: message = "它现在还没出现"; break;
            default: message = "这件收藏品暂时找不到";
        }
        throw new CollectibleException(409, CollectibleException.NOT_AVAILABLE, message).withData(data);
    }

    private static GeoCoordinates.Parsed parsePoint(JsonNode loc) {
        if (loc == null || loc.isMissingNode() || loc.isNull()) return null;
        if (!loc.path("lat").isNumber() || !loc.path("lng").isNumber()) return null;
        CoordSys sys = CoordSys.parse(loc.path("coordSystem").asText("WGS84"));
        if (sys == null) throw CollectibleException.badRequest("坐标系只能是 WGS84、GCJ02 或 BD09");
        GeoCoordinates.Parsed parsed = GeoCoordinates.parse(loc.path("lng").asDouble(), loc.path("lat").asDouble(), sys);
        return parsed.clean() ? parsed : null;
    }

    /**
     * 玩家视图。隐藏款没收下且此刻没出现时只给提示:不给名字、图和模型(保住惊喜,也不让人提前下载模型)。
     * 收藏册里没收下的给 silhouette=true,由客户端把缩略图画成剪影。
     */
    private Map<String, Object> view(CollectibleItem item, Instant now, boolean inCollection) {
        boolean found = item.getFindId() != null;
        String availability = CollectiblePolicy.availability(item, now);
        boolean locked = CollectiblePolicy.HIDDEN.equals(item.getRarity()) && !found
                && !CollectiblePolicy.AVAILABLE.equals(availability);
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("itemId", item.getId());
        v.put("rarity", item.getRarity());
        v.put("availability", availability);
        v.put("locked", locked);
        v.put("silhouette", !found);
        v.put("name", locked ? null : item.getName());
        v.put("story", locked ? null : item.getStory());
        v.put("hint", CollectiblePolicy.HIDDEN.equals(item.getRarity()) ? item.getHiddenHint() : null);
        v.put("thumbnailUrl", locked ? null : url(item.getThumbnailAssetId()));
        boolean modelVisible = !inCollection && (found || CollectiblePolicy.AVAILABLE.equals(availability));
        Map<String, Object> model = new LinkedHashMap<>();
        model.put("format", item.getModelFormat());
        model.put("url", modelVisible ? url(item.getModelAssetId()) : null);
        v.put("model", model);
        if (CollectiblePolicy.LIMITED.equals(item.getRarity())) {
            Map<String, Object> window = new LinkedHashMap<>();
            window.put("startsAt", CollectiblePolicy.iso(item.getWindowStartUtc()));
            window.put("endsAt", CollectiblePolicy.iso(item.getWindowEndUtc()));
            v.put("window", window);
        }
        // 隐藏款没出现前,店、地址和坐标就是藏的地方:只给城市和区,别的一律 null。
        Map<String, Object> place = new LinkedHashMap<>();
        place.put("merchantId", locked ? null : item.getMerchantId());
        place.put("merchantName", locked ? null : item.getMerchantName());
        place.put("address", locked ? null : item.getMerchantAddress());
        place.put("cityName", item.getCityName());
        place.put("districtName", item.getDistrictName());
        place.put("lat", locked ? null : item.getLat());
        place.put("lng", locked ? null : item.getLng());
        place.put("coordSystem", "WGS84");
        place.put("timeZone", item.getTimeZone());
        v.put("place", place);
        if (found) {
            Map<String, Object> f = new LinkedHashMap<>();
            f.put("findId", item.getFindId());
            f.put("collectorNo", item.getCollectorNo());
            f.put("foundAt", CollectiblePolicy.iso(item.getFoundAtUtc()));
            v.put("found", f);
        } else {
            v.put("found", null);
        }
        v.put("tradable", false);
        return v;
    }

    private String url(Long assetId) {
        if (assetId == null) return null;
        try {
            return mediaService.approvedUrl(assetId);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static void requireMember(Long memberId) {
        if (memberId == null || memberId <= 0) throw new CollectibleException(401, "COLLECTIBLE_LOGIN_REQUIRED", "请先登录");
    }

    private static Long longValue(JsonNode b, String key) {
        JsonNode node = b.get(key);
        if (node == null || node.isNull()) throw CollectibleException.badRequest("缺少 " + key);
        if (node.isIntegralNumber() && node.asLong() > 0) return node.asLong();
        if (node.isTextual() && node.asText().matches("[1-9][0-9]{0,18}")) return Long.valueOf(node.asText());
        throw CollectibleException.badRequest(key + " 格式不正确");
    }

    private static long num(Object value) {
        return value instanceof Number ? ((Number) value).longValue() : 0L;
    }
}
