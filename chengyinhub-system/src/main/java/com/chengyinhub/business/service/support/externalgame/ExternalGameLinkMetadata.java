package com.chengyinhub.business.service.support.externalgame;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 链接游戏的元数据抓取结果。status=OK 才有标题等字段;UNAVAILABLE 时只记原因，投稿照收(人工审核兜底)。
 * embeddable:对方是否允许被嵌入(X-Frame-Options / CSP frame-ancestors);false 时客户端应以全屏 WebView 直接打开。
 */
public record ExternalGameLinkMetadata(String status, Integer httpStatus, String finalUrl, String contentType,
                                       String title, String description, String imageUrl, Boolean embeddable,
                                       String reason) {
    public static ExternalGameLinkMetadata unavailable(String reason) {
        return new ExternalGameLinkMetadata("UNAVAILABLE", null, null, null, null, null, null, null, reason);
    }

    public Map<String, Object> toMap() {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("status", status);
        map.put("httpStatus", httpStatus);
        map.put("finalUrl", finalUrl);
        map.put("contentType", contentType);
        map.put("title", title);
        map.put("description", description);
        map.put("imageUrl", imageUrl);
        map.put("embeddable", embeddable);
        map.put("reason", reason);
        return map;
    }
}
