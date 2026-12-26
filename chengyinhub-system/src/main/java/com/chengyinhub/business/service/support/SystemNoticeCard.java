package com.chengyinhub.business.service.support;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 系统消息卡片(ImMessage.MSG_CARD)的 extra_json，与审核结果通知同一结构：{title, sub, result{...}}。
 * 文案沿用审核通知口径：title 一句话结论，sub =「结论。原因：…」。
 */
public final class SystemNoticeCard {
    /** 内容安全图片违规下架通知的统一原因与后续指引。 */
    public static final String IMAGE_TAKEDOWN_TITLE = "内容已下架";
    public static final String IMAGE_TAKEDOWN_REASON = "图片未通过内容安全检测";
    public static final String IMAGE_TAKEDOWN_FOLLOW_UP = "请更换图片后重新提交审核；如有异议，请通过客服提供内容编号补充材料。";
    /** 敏感词存量复查按文字命中下架时的原因与后续指引(j5 H3:不能再说「图片」)。 */
    public static final String TEXT_TAKEDOWN_REASON = "文字未通过内容安全检测";
    public static final String TEXT_TAKEDOWN_FOLLOW_UP = "请修改文字后重新提交；如有异议，请通过客服提供内容编号补充材料。";

    /** 同一调用栈内标记「这次下架因文字命中」,下架路径与图片回调共用,只换通知原因。 */
    private static final ThreadLocal<Boolean> TEXT_HIT = new ThreadLocal<>();

    private SystemNoticeCard() {
    }

    /** 媒体文件(图片/音频等)未过内容安全的下架原因与后续指引，沿用原卡片文案。 */
    public static final String MEDIA_TAKEDOWN_REASON = "媒体未通过内容安全检测";
    public static final String MEDIA_TAKEDOWN_FOLLOW_UP = "请更换媒体后重新上传；如有异议请联系客服";

    public static String json(String title, String sub, Map<String, Object> result) {
        return json(title, sub, result, null);
    }

    /** legacy:旧卡片已下发的顶层字段，原样保留在前面，只追加 title/sub/result。 */
    private static String json(String title, String sub, Map<String, Object> result, Map<String, Object> legacy) {
        Map<String, Object> card = new LinkedHashMap<>();
        if (legacy != null) card.putAll(legacy);
        card.put("title", title);
        card.put("sub", sub);
        card.put("result", result);
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(card);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException("系统通知序列化失败", e);
        }
    }

    /** 在文字命中的下架调用外包一层:其间发出的下架通知写文字原因。 */
    public static <T> T underTextHit(java.util.function.Supplier<T> takedown) {
        Boolean previous = TEXT_HIT.get();
        TEXT_HIT.set(Boolean.TRUE);
        try {
            return takedown.get();
        } finally {
            if (previous == null) TEXT_HIT.remove(); else TEXT_HIT.set(previous);
        }
    }

    public static boolean isTextHit() {
        return Boolean.TRUE.equals(TEXT_HIT.get());
    }

    /** 违规下架：告诉作者是哪一条内容、为什么下架、接下来怎么做。原因按图片/文字命中分开写。 */
    public static String imageTakedown(String bizType, Long bizId, String item) {
        boolean text = isTextHit();
        String reason = text ? TEXT_TAKEDOWN_REASON : IMAGE_TAKEDOWN_REASON;
        String outcome = "你发布的" + item + "已被下架";
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("bizType", bizType);
        result.put("bizId", bizId);
        result.put("outcome", outcome);
        result.put("reason", reason);
        result.put("reasonCodes", java.util.Collections.singletonList(text ? "TEXT_RISK" : "IMAGE_RISK"));
        result.put("followUp", text ? TEXT_TAKEDOWN_FOLLOW_UP : IMAGE_TAKEDOWN_FOLLOW_UP);
        return json(IMAGE_TAKEDOWN_TITLE, outcome + "。原因：" + reason, result);
    }

    /**
     * 媒体文件下架：与其他下架通知同一结构，只写文件种类(图片/音频…)，不写文件名或地址。
     * 旧卡片的顶层 bizType/bizId/reason/followUp 照旧保留。
     */
    public static String mediaTakedown(Long mediaId, Object mediaType) {
        String outcome = "你上传的" + mediaLabel(mediaType) + "已被下架";
        Map<String, Object> legacy = new LinkedHashMap<>();
        legacy.put("bizType", "MEDIA_ASSET");
        legacy.put("bizId", mediaId);
        legacy.put("reason", MEDIA_TAKEDOWN_REASON);
        legacy.put("followUp", MEDIA_TAKEDOWN_FOLLOW_UP);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("bizType", "MEDIA_ASSET");
        result.put("bizId", mediaId);
        result.put("outcome", outcome);
        result.put("reason", MEDIA_TAKEDOWN_REASON);
        result.put("followUp", MEDIA_TAKEDOWN_FOLLOW_UP);
        return json(IMAGE_TAKEDOWN_TITLE, outcome + "。原因：" + MEDIA_TAKEDOWN_REASON, result, legacy);
    }

    private static String mediaLabel(Object mediaType) {
        String type = mediaType == null ? "" : String.valueOf(mediaType);
        switch (type) {
            case "IMAGE": return "图片";
            case "AUDIO": return "音频";
            case "VIDEO": return "视频";
            default: return "媒体文件";
        }
    }

    /** 内容标题/正文摘要，供通知点明是哪一条；空则只写类型。 */
    public static String item(String typeLabel, String title) {
        if (title == null || title.trim().isEmpty()) return typeLabel;
        String clean = title.trim().replaceAll("\\s+", " ");
        if (clean.codePointCount(0, clean.length()) > 20) {
            clean = clean.substring(0, clean.offsetByCodePoints(0, 20)) + "…";
        }
        return typeLabel + "「" + clean + "」";
    }
}
