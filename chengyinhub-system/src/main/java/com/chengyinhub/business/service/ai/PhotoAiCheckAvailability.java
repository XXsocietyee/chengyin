package com.chengyinhub.business.service.ai;

import com.chengyinhub.business.service.support.TopicContentGeography;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;

import java.util.Locale;

/**
 * 唯一判定:这一站的 AI 审图到底会不会跑。
 *
 * <p>不会跑(返回 false)只有三种情形:
 * <ol>
 *   <li>{@code ai.vision.enabled=false};</li>
 *   <li>根本没配供应商:没有视觉客户端,或没有 key;</li>
 *   <li>正在玩的路线发布时冻结的国家({@code themeConfig.contentGeography.countryCode})是 US。</li>
 * </ol>
 * 国家未知不算 US。配好了但此刻不回话的供应商<b>不是</b>「不会跑」:那种情况保持原样(要同意、走降级)。
 *
 * <p>不会跑时照片不离开本站,也不需要 photo_model_processing / object_photo 同意。
 * 所有调用方只问这里,不要在别处重复这几个条件。
 */
@Component
public class PhotoAiCheckAvailability {
    static final String US = "US";

    private final VisionModelConfig config;
    private final LlmClient visionClient;

    @Autowired
    public PhotoAiCheckAvailability(VisionModelConfig config,
            @Autowired(required = false) @Qualifier("visionLlmClient") LlmClient visionClient) {
        this.config = config;
        this.visionClient = visionClient;
    }

    /**
     * 本站会不会跑 AI 审图。
     *
     * @param frozenRouteCountry 正在玩路线发布时冻结的国家;null/空 = 未知(未知不算 US)
     */
    public boolean runsFor(String frozenRouteCountry) {
        return providerConfigured() && !US.equals(normalize(frozenRouteCountry));
    }

    /** 开关打开、有视觉客户端、有 key。只看本地配置,从不发请求。 */
    boolean providerConfigured() {
        if (config == null || !config.isEnabled() || visionClient == null) return false;
        String key = config.getApiKey();
        return key != null && !key.isBlank();
    }

    /** 冻结快照里的路线国家(大写);没有就是 null(未知)。只读 {@code themeConfig.contentGeography.countryCode}。 */
    public static String countryOf(JsonNode frozenRouteSnapshot) {
        if (frozenRouteSnapshot == null) return null;
        JsonNode code = frozenRouteSnapshot.path("themeConfig").path(TopicContentGeography.KEY).path("countryCode");
        return code.isTextual() ? normalize(code.asText()) : null;
    }

    private static String normalize(String country) {
        if (country == null) return null;
        String value = country.trim().toUpperCase(Locale.ROOT);
        return value.isEmpty() ? null : value;
    }
}
