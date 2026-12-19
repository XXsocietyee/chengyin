package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.vo.NearbyNodeVO;

import java.util.List;

/**
 * 地图 Service —— 周边节点(只读)。
 *
 */
public interface IApiMapService {

    /**
     * 周边活动节点(按距离升序)。
     */
    List<NearbyNodeVO> nearbyNodes(double lng, double lat, double radius, int limit,
                                   Integer status, Integer auditStatus);

    /** routes-v11 map-public-layers 开关 feature.flag.mapPublicLayers(默认关)。 */
    boolean publicLayersEnabled();

    /**
     * POST /api/map/public-layers:按 GCJ-02 包围盒返回各图层。请求体不合 iOS MapPublicLayerAdapter 合同时抛
     * IllegalArgumentException。契约:docs/api/map-public-layers.md
     */
    java.util.Map<String, Object> publicLayers(java.util.Map<String, Object> body);
}
