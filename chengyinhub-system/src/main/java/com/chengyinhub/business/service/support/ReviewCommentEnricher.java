package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.ViewComment;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 评价展示富化工具：零 DDL 从既有 contents / imgArr 中无损解析图片数组、剧透标记、标签与多维评分，
 * 原 contents / imgArr 字段保持不变以完全向后兼容。
 */
public final class ReviewCommentEnricher {

    private static final ObjectMapper JSON = new ObjectMapper();

    private static final Pattern META_BLOCK = Pattern.compile("\\[meta:(\\{.*?\\})\\]", Pattern.DOTALL);
    private static final Pattern SPOILER_TOKEN = Pattern.compile(
            "(?:\\[剧透\\]|【剧透】|#剧透#|\\[spoiler\\])", Pattern.CASE_INSENSITIVE);
    private static final Pattern TAGS_BLOCK = Pattern.compile(
            "[\\[【]\\s*(?:标签|tags?)\\s*[:：]\\s*([^\\]】]+)[\\]】]", Pattern.CASE_INSENSITIVE);
    private static final Pattern DIMS_BLOCK = Pattern.compile(
            "[\\[【]\\s*(?:维度|评分|dims?|dimensions?)\\s*[:：]\\s*([^\\]】]+)[\\]】]", Pattern.CASE_INSENSITIVE);
    /** 兼容结算页与 review-view.js 编码：[氛围5/玩法4/实景5] */
    private static final Pattern SLASH_DIMS_BLOCK = Pattern.compile(
            "[\\[【]\\s*([^\\[\\]【】/]+?[1-5](?:\\s*/\\s*[^\\[\\]【】/]+?[1-5])+)\\s*[\\]】]");
    private static final Pattern DIM_PAIR = Pattern.compile("^([^=:：\\d]+?)\\s*(?:[=:：])?\\s*([1-5])(?:分|星)?$");

    private static final Set<String> SETTLE_TAGS = Collections.unmodifiableSet(new LinkedHashSet<>(Arrays.asList(
            "故事好", "地点选得好", "谜题有意思", "路太远", "提示不够", "太难了")));

    private ReviewCommentEnricher() {
    }

    /** 批量富化评价列表；verifiedMemberIds 为 null 或空时安全回落为 false。 */
    public static void enrichAll(List<ViewComment> comments, Set<Long> verifiedMemberIds) {
        if (comments == null || comments.isEmpty()) {
            return;
        }
        Set<Long> verified = verifiedMemberIds == null ? Collections.<Long>emptySet() : verifiedMemberIds;
        for (ViewComment comment : comments) {
            enrich(comment, verified);
        }
    }

    /** 富化单条评价：仅写入增量展示字段，不改写原始 contents 与 imgArr。 */
    public static void enrich(ViewComment comment, Set<Long> verifiedMemberIds) {
        if (comment == null) {
            return;
        }
        comment.setImgList(parseImgList(comment.getImgArr()));
        boolean verified = comment.getMemberId() != null
                && verifiedMemberIds != null
                && verifiedMemberIds.contains(comment.getMemberId());
        comment.setVerifiedPlayer(verified);

        ParsedContent parsed = parseContent(comment.getContents());
        comment.setSpoiler(parsed.spoiler);
        comment.setDisplayContent(parsed.displayContent);
        comment.setTags(parsed.tags);
        comment.setDimensions(parsed.dimensions);
    }

    /** 解析图片列表：兼容分号/逗号分隔字符串与 JSON 字符串数组。 */
    public static List<String> parseImgList(String imgArr) {
        if (imgArr == null) {
            return Collections.emptyList();
        }
        String trimmed = imgArr.trim();
        if (trimmed.isEmpty()) {
            return Collections.emptyList();
        }
        List<String> urls = new ArrayList<>();
        if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
            try {
                JsonNode array = JSON.readTree(trimmed);
                if (array != null && array.isArray()) {
                    for (JsonNode item : array) {
                        if (item != null && item.isTextual()) {
                            String url = item.asText().trim();
                            if (!url.isEmpty()) {
                                urls.add(url);
                            }
                        }
                    }
                    return urls;
                }
            } catch (Exception ignored) {
                // 非法 JSON 数组回落到分隔符切分
            }
        }
        for (String part : trimmed.split("[;,\\n]+")) {
            String url = part.trim();
            if (!url.isEmpty()) {
                urls.add(url);
            }
        }
        return urls;
    }

    /** 从聚合评价列表中计算 1 位小数均分（仅计入 1-5 星有效评分）；无评分返回 null。 */
    public static Double calculateAverageRating(Collection<ViewComment> comments) {
        if (comments == null || comments.isEmpty()) {
            return null;
        }
        long sum = 0L;
        int count = 0;
        for (ViewComment comment : comments) {
            if (comment == null || comment.getRating() == null) {
                continue;
            }
            long r = comment.getRating();
            if (r > 0L) {
                sum += Math.min(5L, r);
                count++;
            }
        }
        if (count == 0) {
            return null;
        }
        return Math.round(((double) sum / count) * 10.0d) / 10.0d;
    }

    /** 收集非空评论者 ID（去重保序），供一次批量查已核验玩家。 */
    public static List<Long> distinctMemberIds(Collection<ViewComment> comments) {
        if (comments == null || comments.isEmpty()) {
            return Collections.emptyList();
        }
        Set<Long> ids = new LinkedHashSet<>();
        for (ViewComment comment : comments) {
            if (comment != null && comment.getMemberId() != null && comment.getMemberId() > 0L) {
                ids.add(comment.getMemberId());
            }
        }
        return new ArrayList<>(ids);
    }

    static ParsedContent parseContent(String rawContents) {
        if (rawContents == null) {
            return new ParsedContent(false, "", Collections.emptyList(), Collections.emptyMap());
        }
        String working = rawContents;
        boolean spoiler = false;
        Set<String> tags = new LinkedHashSet<>();
        Map<String, Integer> dimensions = new LinkedHashMap<>();

        Matcher metaMatcher = META_BLOCK.matcher(working);
        StringBuffer afterMeta = new StringBuffer();
        while (metaMatcher.find()) {
            String json = metaMatcher.group(1);
            try {
                JsonNode node = JSON.readTree(json);
                if (node != null && node.isObject()) {
                    if (node.path("spoiler").asBoolean(false)) {
                        spoiler = true;
                    }
                    JsonNode metaTags = node.get("tags");
                    if (metaTags != null && metaTags.isArray()) {
                        for (JsonNode t : metaTags) {
                            if (t != null && t.isTextual() && !t.asText().trim().isEmpty()) {
                                tags.add(t.asText().trim());
                            }
                        }
                    }
                    JsonNode metaDims = node.get("dimensions");
                    if (metaDims != null && metaDims.isObject()) {
                        Iterator<Map.Entry<String, JsonNode>> fields = metaDims.fields();
                        while (fields.hasNext()) {
                            Map.Entry<String, JsonNode> entry = fields.next();
                            String key = entry.getKey() == null ? "" : entry.getKey().trim();
                            JsonNode val = entry.getValue();
                            if (!key.isEmpty() && val != null && val.isNumber()) {
                                int score = Math.max(1, Math.min(5, val.asInt()));
                                dimensions.put(key, score);
                            }
                        }
                    }
                    metaMatcher.appendReplacement(afterMeta, "");
                    continue;
                }
            } catch (Exception ignored) {
                // 非法 JSON 原样保留，不吞用户正文
            }
            metaMatcher.appendReplacement(afterMeta, Matcher.quoteReplacement(metaMatcher.group(0)));
        }
        metaMatcher.appendTail(afterMeta);
        working = afterMeta.toString();

        if (SPOILER_TOKEN.matcher(working).find()) {
            spoiler = true;
            working = SPOILER_TOKEN.matcher(working).replaceAll("");
        }

        Matcher tagsMatcher = TAGS_BLOCK.matcher(working);
        StringBuffer afterTags = new StringBuffer();
        while (tagsMatcher.find()) {
            for (String token : tagsMatcher.group(1).split("[,，、;/|]+")) {
                String tag = token.trim();
                if (!tag.isEmpty()) {
                    tags.add(tag);
                }
            }
            tagsMatcher.appendReplacement(afterTags, "");
        }
        tagsMatcher.appendTail(afterTags);
        working = afterTags.toString();

        Matcher dimsMatcher = DIMS_BLOCK.matcher(working);
        StringBuffer afterDims = new StringBuffer();
        while (dimsMatcher.find()) {
            for (String token : dimsMatcher.group(1).split("[,，、;/|]+")) {
                Matcher pair = DIM_PAIR.matcher(token.trim());
                if (pair.matches()) {
                    String key = pair.group(1).trim();
                    int score = Integer.parseInt(pair.group(2));
                    if (!key.isEmpty()) {
                        dimensions.put(key, score);
                    }
                }
            }
            dimsMatcher.appendReplacement(afterDims, "");
        }
        dimsMatcher.appendTail(afterDims);
        working = afterDims.toString();

        Matcher slashDimsMatcher = SLASH_DIMS_BLOCK.matcher(working);
        StringBuffer afterSlashDims = new StringBuffer();
        while (slashDimsMatcher.find()) {
            String[] tokens = slashDimsMatcher.group(1).split("/");
            boolean allMatched = tokens.length >= 2;
            Map<String, Integer> parsedSlash = new LinkedHashMap<>();
            for (String token : tokens) {
                Matcher pair = DIM_PAIR.matcher(token.trim());
                if (!pair.matches()) {
                    allMatched = false;
                    break;
                }
                String key = pair.group(1).trim();
                if (key.isEmpty()) {
                    allMatched = false;
                    break;
                }
                parsedSlash.put(key, Integer.parseInt(pair.group(2)));
            }
            if (allMatched) {
                dimensions.putAll(parsedSlash);
                slashDimsMatcher.appendReplacement(afterSlashDims, "");
            } else {
                slashDimsMatcher.appendReplacement(afterSlashDims, Matcher.quoteReplacement(slashDimsMatcher.group(0)));
            }
        }
        slashDimsMatcher.appendTail(afterSlashDims);
        working = afterSlashDims.toString().trim();

        // 兼容结算页既有拼法：「故事好，谜题有意思。真实评价正文」
        if (tags.isEmpty() && !working.isEmpty()) {
            int sep = working.indexOf('。');
            String head = sep >= 0 ? working.substring(0, sep) : working;
            String tail = sep >= 0 ? working.substring(sep + 1).trim() : "";
            String[] parts = head.split("[,，]+");
            boolean allKnown = parts.length > 0;
            List<String> matched = new ArrayList<>();
            for (String part : parts) {
                String candidate = part.trim();
                if (!SETTLE_TAGS.contains(candidate)) {
                    allKnown = false;
                    break;
                }
                matched.add(candidate);
            }
            if (allKnown) {
                tags.addAll(matched);
                if (!tail.isEmpty()) {
                    working = tail;
                }
            }
        }

        return new ParsedContent(
                spoiler,
                working,
                new ArrayList<>(tags),
                dimensions);
    }

    static final class ParsedContent {
        final boolean spoiler;
        final String displayContent;
        final List<String> tags;
        final Map<String, Integer> dimensions;

        ParsedContent(boolean spoiler, String displayContent, List<String> tags, Map<String, Integer> dimensions) {
            this.spoiler = spoiler;
            this.displayContent = displayContent;
            this.tags = tags;
            this.dimensions = dimensions;
        }
    }
}
