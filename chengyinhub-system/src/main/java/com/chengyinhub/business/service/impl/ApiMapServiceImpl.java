package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.vo.NearbyNodeVO;
import com.chengyinhub.business.mapper.ApiMapMapper;
import com.chengyinhub.business.domain.vo.MapStoreLayerVO;
import com.chengyinhub.business.service.IApiMapService;
import com.chengyinhub.system.service.ISysConfigService;
import com.chengyinhub.common.utils.PinyinUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 地图 Service 实现 —— 周边节点(只读)。
 *
 */
@Service
public class ApiMapServiceImpl implements IApiMapService {

    @Autowired
    private ApiMapMapper apiMapMapper;

    @Autowired
    private ISysConfigService configService;

    public static final String PUBLIC_LAYERS_FLAG_KEY = "feature.flag.mapPublicLayers";
    public static final String DATUM = "GCJ-02";
    /** iOS MapPublicLayerAdapter.knownSources(顺序无关)。 */
    static final List<String> KNOWN_SOURCES = Arrays.asList("roam_poi", "store", "activity", "theme", "story_node");
    private static final Set<String> BODY_KEYS = new HashSet<>(Arrays.asList(
            "datum", "minLat", "maxLat", "minLng", "maxLng", "limit", "layers", "cursor"));
    private static final Pattern STORE_CURSOR = Pattern.compile("^store:[1-9][0-9]{0,18}$");
    /** 与 iOS maxAreaSquareDegrees 同一滥用上限。 */
    private static final BigDecimal MAX_AREA = BigDecimal.ONE;

    @Override
    public List<NearbyNodeVO> nearbyNodes(double lng, double lat, double radius, int limit,
                                          Integer status, Integer auditStatus) {
        List<NearbyNodeVO> rows = apiMapMapper.selectNearbyNodes(lng, lat, radius, limit, status, auditStatus);
        attachPinyin(rows);
        return rows;
    }

    /**
     * 给每条地址补上全拼与首字母,地图顶部那个输入框据此支持敲字母搜(「xhbj」→「徐汇滨江」)。
     *
     * 在读的时候算而不是落库:地名改了拼音要跟着改,存列就得配回填与触发器,
     * 而这里一次最多 200 条、字典在内存、结果还带 LRU 缓存 —— 地名高度重复,几乎都命中缓存。
     * 前端不做这件事:那要把一整本字典塞进小程序主包,而主包资源棘轮是只准降的。
     */
    private void attachPinyin(List<NearbyNodeVO> rows) {
        if (rows == null || rows.isEmpty()) {
            return;
        }
        for (NearbyNodeVO row : rows) {
            if (row == null) {
                continue;
            }
            String name = row.getAddressName();
            if (name == null || name.trim().isEmpty()) {
                continue;   // 无名商家没什么可拼的,留 null 让前端只按中文匹配
            }
            row.setNamePinyin(PinyinUtils.toPinyin(name));
            row.setNameInitials(PinyinUtils.toInitials(name));
        }
    }

    @Override
    public boolean publicLayersEnabled() {
        String v = configService.selectConfigByKey(PUBLIC_LAYERS_FLAG_KEY);
        return v != null && ("true".equalsIgnoreCase(v.trim()) || "1".equals(v.trim()));
    }

    @Override
    public Map<String, Object> publicLayers(Map<String, Object> body) {
        if (body == null || !BODY_KEYS.containsAll(body.keySet()) || !DATUM.equals(body.get("datum"))) {
            throw new IllegalArgumentException("请求参数不合法");
        }
        BigDecimal south = coordinate(body.get("minLat"), 90);
        BigDecimal north = coordinate(body.get("maxLat"), 90);
        BigDecimal west = coordinate(body.get("minLng"), 180);
        BigDecimal east = coordinate(body.get("maxLng"), 180);
        if (south.compareTo(north) > 0 || west.compareTo(east) > 0
                || north.subtract(south).multiply(east.subtract(west)).compareTo(MAX_AREA) > 0) {
            throw new IllegalArgumentException("查询范围不合法");
        }
        Object rawLimit = body.get("limit");
        if (!(rawLimit instanceof Integer) || (Integer) rawLimit < 1 || (Integer) rawLimit > 50) {
            throw new IllegalArgumentException("数量上限不合法");
        }
        int limit = (Integer) rawLimit;
        List<String> layers = layers(body.get("layers"));
        long afterStore = 0L;
        if (body.containsKey("cursor") && body.get("cursor") != null) {
            Object c = body.get("cursor");
            if (!(c instanceof String) || !STORE_CURSOR.matcher((String) c).matches() || !layers.contains("store")) {
                throw new IllegalArgumentException("分页游标不合法");
            }
            afterStore = Long.parseLong(((String) c).substring("store:".length()));
        }

        String nextCursor = null;
        List<Map<String, Object>> out = new ArrayList<>();
        for (String source : layers) {
            Map<String, Object> layer = new LinkedHashMap<>();
            layer.put("sourceType", source);
            if ("store".equals(source)) {
                List<MapStoreLayerVO> rows = apiMapMapper.selectPublicStoresInBox(south, north, west, east, afterStore, limit + 1);
                boolean more = rows.size() > limit;
                if (more) {
                    rows = rows.subList(0, limit);
                    nextCursor = "store:" + rows.get(rows.size() - 1).getId();
                }
                List<Map<String, Object>> items = new ArrayList<>();
                for (MapStoreLayerVO row : rows) {
                    items.add(storeItem(row));
                }
                layer.put("status", "OK");
                layer.put("reason", null);
                layer.put("capabilities", Collections.singletonMap("read", true));
                layer.put("items", items);
            } else {
                // roam_poi 表没有更新时间列,给不出 iOS 要求的可见性版本;activity / theme / story_node 本批未接。
                // 如实回 UNAVAILABLE,不拿 1 或创建时间冒充版本。
                layer.put("status", "UNAVAILABLE");
                layer.put("reason", "roam_poi".equals(source) ? "VISIBILITY_VERSION_ABSENT" : "SOURCE_NOT_SERVED");
                layer.put("capabilities", Collections.singletonMap("read", false));
                layer.put("items", Collections.emptyList());
            }
            out.add(layer);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("datum", DATUM);
        data.put("aggregatedQueryEnabled", false);
        data.put("layers", out);
        data.put("nextCursor", nextCursor);
        return data;
    }

    static Map<String, Object> storeItem(MapStoreLayerVO row) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("sourceType", "store");
        m.put("sourceId", row.getId());
        m.put("name", row.getName().trim());
        m.put("latitude", plain(row.getLat()));
        m.put("longitude", plain(row.getLng()));
        m.put("visibilityVersion", row.getVisibilityVersion());
        boolean open = Integer.valueOf(1).equals(row.getBusinessStatus());
        m.put("visualState", open ? "open" : "closed");
        m.put("businessStatus", open ? 1 : 0);
        m.put("actions", Collections.singletonList("navigate"));
        if (row.getAddress() != null && !row.getAddress().trim().isEmpty()) m.put("address", row.getAddress().trim());
        if (row.getSlogan() != null && !row.getSlogan().trim().isEmpty()) m.put("summary", row.getSlogan().trim());
        return m;
    }

    /** iOS 坐标文本:最多 8 位小数,无多余尾零,无科学计数法。 */
    static String plain(BigDecimal v) {
        BigDecimal scaled = v.setScale(Math.min(Math.max(v.scale(), 0), 7), RoundingMode.HALF_UP).stripTrailingZeros();
        if (scaled.scale() < 0) scaled = scaled.setScale(0);
        return scaled.toPlainString();
    }

    private static BigDecimal coordinate(Object raw, int bound) {
        if (!(raw instanceof Number) || raw instanceof Float) {
            throw new IllegalArgumentException("坐标不合法");
        }
        BigDecimal v = new BigDecimal(raw.toString());
        if (v.abs().compareTo(BigDecimal.valueOf(bound)) > 0 || v.stripTrailingZeros().scale() > 8) {
            throw new IllegalArgumentException("坐标不合法");
        }
        return v;
    }

    private static List<String> layers(Object raw) {
        if (!(raw instanceof List) || ((List<?>) raw).isEmpty() || ((List<?>) raw).size() > 5) {
            throw new IllegalArgumentException("图层不合法");
        }
        List<String> out = new ArrayList<>();
        for (Object o : (List<?>) raw) {
            if (!(o instanceof String) || !KNOWN_SOURCES.contains(o) || out.contains(o)) {
                throw new IllegalArgumentException("图层不合法");
            }
            out.add((String) o);
        }
        return out;
    }
}
