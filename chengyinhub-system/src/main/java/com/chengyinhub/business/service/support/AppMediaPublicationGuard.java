package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.*;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.BeanWrapper;
import org.springframework.beans.BeanWrapperImpl;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;

/**
 * Review admission before a business object becomes public, plus the media ownership check for plays and templates:
 * a registered app upload must come from the content owner, the owner's shop (owner or active staff), a source
 * template, or already be stored in the same content ({@link #openTopic}, {@link #openStored}, {@link #openSubmitted}).
 */
@Component
public class AppMediaPublicationGuard {
    @Autowired private AppMediaReferenceGuard references;
    @Autowired private CmsTopicMapper topics;
    @Autowired private CmsTopicChapterMapper chapters;
    @Autowired private CmsTopicNodeMapper nodes;
    @Autowired private CmsMemberTemplateMapper templates;
    @Autowired private CmsTemplateLibraryMapper libraries;
    @Autowired(required = false) private CmsTopicContentRevisionMapper revisions;
    @Autowired(required = false) private MerchantOperatorMapper merchantOperators;
    @Autowired(required = false) @org.springframework.context.annotation.Lazy
    private com.chengyinhub.business.access.merchant.IMerchantAccessService merchantAccess;
    private static final String MEDIA_ASSET = "media-asset:[1-9][0-9]{0,18}";
    private static final String FOREIGN_MEDIA = "媒体不属于当前账号，请重新上传";
    private static final ThreadLocal<MediaScope> CURRENT = new ThreadLocal<>();
    private final ObjectMapper json = new ObjectMapper();
    /** Absolute http(s) URL anywhere, or a protocol-relative //host at the start; slashes may be backslashes. */
    private static final java.util.regex.Pattern EXTERNAL_LINK =
            java.util.regex.Pattern.compile("(?i)https?:[/\\\\]{2}|^\\s*[/\\\\]{2}");

    private static final String[] TEMPLATE_MEDIA_FIELDS = {"imgUrl", "medalImg", "storyImg", "audioUrl", "questionImg",
            "questionAudio", "questionOptionMediaJson", "advancedConfigJson", "storyJson"};

    public void requireTemplate(Long owner, Object template, boolean publish) {
        requireFields(owner, template, publish, adoptedSourceMedia(template), TEMPLATE_MEDIA_FIELDS);
    }

    public void requireTopic(Long owner, CmsTopic topic, boolean publish) {
        requireFields(owner, topic, publish, Set.of(), "imgUrl", "imgArr", "audioUrl", "finishMedalImg",
                "gameModuleConfigJson", "themeRuntimeConfigJson", "publishedThemeRuntimeConfigJson", "journeyStoryJson");
    }

    public void requireChapter(Long owner, Object chapter, boolean publish) {
        requireFields(owner, chapter, publish, Set.of(), "audioUrl", "videoUrl", "videoPosterUrl", "imgArr", "blocksJson");
        BeanWrapper fields = new BeanWrapperImpl(chapter);
        if (fields.isReadableProperty("videoUrl")) references.requireMediaType((String) fields.getPropertyValue("videoUrl"), "VIDEO");
        if (fields.isReadableProperty("videoPosterUrl")) references.requireMediaType((String) fields.getPropertyValue("videoPosterUrl"), "IMAGE");
    }

    public void requireNode(Long owner, Object node, boolean publish) {
        requireFields(owner, node, publish, Set.of(), "imgUrl");
    }

    /** Content already submitted counts as stored: review and publication of a saved play keep today's rules. */
    public void requireTopicPublication(Long topicId) {
        try (MediaScope submitted = openSubmitted()) {
            requireStoredTopicPublication(topicId);
        }
    }

    private void requireStoredTopicPublication(Long topicId) {
        CmsTopic topic = topics.selectCmsTopicById(topicId);
        if (topic == null) throw new ServiceException("主题不存在，不能审核媒体", 422);
        Long owner = topic.getMemberId();
        requireTopic(owner, topic, true);
        CmsTopicChapter chapterQuery = new CmsTopicChapter(); chapterQuery.setTopicId(topicId);
        java.util.List<CmsTopicChapter> chapterRows = chapters.selectCmsTopicChapterList(chapterQuery);
        if (chapterRows != null) for (CmsTopicChapter row : chapterRows) requireChapter(owner, row, true);
        CmsTopicNode nodeQuery = new CmsTopicNode(); nodeQuery.setTopicId(topicId);
        java.util.List<CmsTopicNode> nodeRows = nodes.selectCmsTopicNodeList(nodeQuery);
        if (nodeRows != null) for (CmsTopicNode row : nodeRows) {
            requireNode(owner, row, true);
            if (row.getTemplateId() != null && row.getTemplateId() > 0) {
                CmsMemberTemplate template = templates.selectCmsMemberTemplateById(row.getTemplateId());
                if (template == null) throw new ServiceException("节点模板不存在，不能公开", 422);
                requireTemplate(template.getMemberId(), template, true);
            }
        }
    }

    public com.chengyinhub.business.domain.vo.PublicationProblem publicationLicenseProblem(String reference) {
        return references.publicationProblem(reference);
    }

    public Set<String> missingTopicLicenses(CmsTopic topic) {
        Set<String> missing = new java.util.LinkedHashSet<>();
        collectMissingLicenses(topic, missing, "imgUrl", "imgArr", "audioUrl", "finishMedalImg",
                "gameModuleConfigJson", "themeRuntimeConfigJson", "publishedThemeRuntimeConfigJson", "journeyStoryJson");
        CmsTopicChapter chapterQuery = new CmsTopicChapter(); chapterQuery.setTopicId(topic.getId());
        java.util.List<CmsTopicChapter> chapterRows = chapters.selectCmsTopicChapterList(chapterQuery);
        if (chapterRows != null) for (CmsTopicChapter row : chapterRows)
            collectMissingLicenses(row, missing, "audioUrl", "imgArr", "blocksJson");
        CmsTopicNode nodeQuery = new CmsTopicNode(); nodeQuery.setTopicId(topic.getId());
        java.util.List<CmsTopicNode> nodeRows = nodes.selectCmsTopicNodeList(nodeQuery);
        if (nodeRows != null) for (CmsTopicNode row : nodeRows) {
            collectMissingLicenses(row, missing, "imgUrl");
            if (row.getTemplateId() != null && row.getTemplateId() > 0)
                collectMissingLicenses(templates.selectCmsMemberTemplateById(row.getTemplateId()), missing, TEMPLATE_MEDIA_FIELDS);
        }
        return missing;
    }

    private void collectMissingLicenses(Object bean, Set<String> missing, String... fields) {
        if (bean == null) return;
        BeanWrapper properties = new BeanWrapperImpl(bean);
        for (String field : fields) {
            if (!properties.isReadableProperty(field)) continue;
            Object raw = properties.getPropertyValue(field);
            if (!(raw instanceof String text) || text.isBlank()) continue;
            Set<String> values = new HashSet<>();
            collectReferences(text.trim(), values);
            if (AppMediaSchema.MULTI_MEDIA_FIELDS.contains(field) && !text.trim().startsWith("["))
                java.util.Collections.addAll(values, text.split("[;,]"));
            for (String value : values) {
                String reference = references.missingLicenseReference(value);
                if (reference != null) missing.add(reference);
            }
        }
    }

    /** A published multi-media list must still be a valid JSON list when it is written as one. */
    private void requireMediaListJson(String value) {
        if (value == null || !value.trim().startsWith("[")) return;
        try { json.readTree(value); } catch (IOException invalid) { throw new ServiceException("媒体配置格式不正确", 422); }
    }

    /**
     * 业主口径(2026-10-29 V-11/V-13):公开模板自带的图片(封面与玩法素材)谁采用谁就能直接用。
     * 采用稿(originalTemplateId)沿用来源库模板里原样存在的引用;已登记媒体仍走原审核事实与归属校验。
     */
    private Set<String> adoptedSourceMedia(Object template) {
        if (!(template instanceof CmsMemberTemplate adopted) || adopted.getOriginalTemplateId() == null
                || adopted.getOriginalTemplateId() <= 0) return Set.of();
        CmsTemplateLibrary source = libraries.selectCmsTemplateLibraryById(adopted.getOriginalTemplateId());
        if (source == null || !Integer.valueOf(0).equals(source.getDelFlag()) || !Long.valueOf(1L).equals(source.getStatus()))
            return Set.of();
        Set<String> inherited = new HashSet<>();
        BeanWrapper properties = new BeanWrapperImpl(source);
        for (String field : TEMPLATE_MEDIA_FIELDS) {
            if (!properties.isReadableProperty(field)) continue;
            Object value = properties.getPropertyValue(field);
            if (value instanceof String text && !text.trim().isEmpty()) collectReferences(text.trim(), inherited);
        }
        return inherited;
    }

    private void collectReferences(String value, Set<String> inherited) {
        inherited.add(value);
        if (value.startsWith("{") || value.startsWith("[")) {
            try { collectTree(json.readTree(value), inherited); } catch (IOException notJson) { /* 整串已收录 */ }
        }
    }

    private static void collectTree(JsonNode value, Set<String> inherited) {
        if (value == null) return;
        if (value.isTextual() && !value.textValue().trim().isEmpty()) inherited.add(value.textValue().trim());
        for (JsonNode child : value) collectTree(child, inherited);
    }

    private void requireFields(Long owner, Object bean, boolean publish, Set<String> inherited, String... fields) {
        if (bean == null) throw new ServiceException("媒体所属内容不存在", 422);
        BeanWrapper properties = new BeanWrapperImpl(bean);
        for (String field : fields) {
            if (!properties.isReadableProperty(field) || !properties.isWritableProperty(field)) continue;
            String value = (String) properties.getPropertyValue(field);
            if (value == null || value.trim().isEmpty()) continue;
            String safe;
            if (AppMediaSchema.MEDIA_JSON_FIELDS.contains(field) || "journeyStoryJson".equals(field)) safe = requireJson(owner, value, publish, inherited, field);
            else if (AppMediaSchema.MULTI_MEDIA_FIELDS.contains(field))
                safe = inheritedAsIs(value, inherited) ? value : requireNamedAttachments(owner, value, publish, inherited, field);
            else safe = requireMedia(owner, value, publish, inherited, field);
            if (publish && AppMediaSchema.MULTI_MEDIA_FIELDS.contains(field)) requireMediaListJson(safe);
            properties.setPropertyValue(field, safe);
        }
    }

    public String requireMedia(Long owner, String reference, boolean publish) {
        return requireMedia(owner, reference, publish, Set.of(), null);
    }

    private String requireMedia(Long owner, String reference, boolean publish, Set<String> inherited, String field) {
        if (reference == null || reference.trim().isEmpty()) return reference;
        if (inheritedAsIs(reference, inherited)) return reference;
        if (AppMediaSchema.isBundledMerchantGameAudio(reference)) return reference;
        if (com.chengyinhub.business.support.NpcAvatar.isPreset(reference)) return reference;
        if ((reference.startsWith("/images/") || reference.startsWith("/assets/"))
                && !reference.contains("..") && !reference.contains("%")) return reference;
        String safe = references.requireAttachment(actor(owner), reference, publish, field);
        requireOwned(owner, safe, inherited, field);
        return safe;
    }

    private String requireNamedAttachments(Long owner, String referencesText, boolean publish, Set<String> inherited, String field) {
        try {
            String safe = references.requireAttachments(actor(owner), referencesText, publish);
            for (String item : listItems(safe)) requireOwned(owner, item, inherited, field);
            return safe;
        } catch (ServiceException rejected) {
            String label = field == null || field.isBlank() ? "媒体" : field;
            String detail = rejected.getMessage();
            if (detail == null || detail.isBlank()) detail = "媒体来源未经审核，请重新上传";
            if (detail.startsWith(label + "：")) throw rejected;
            throw new ServiceException(label + "：" + detail, rejected.getCode() == null ? 422 : rejected.getCode());
        }
    }

    private boolean inheritedAsIs(String reference, Set<String> inherited) {
        String value = reference.trim();
        return inherited.contains(value) && !references.isRegistered(value);
    }

    private static Long actor(Long owner) {
        return owner != null && owner > 0 ? owner : com.chengyinhub.common.utils.SecurityUtils.getUserId();
    }

    public String requireJson(Long owner, String value, boolean publish) {
        return requireJson(owner, value, publish, Set.of(), null);
    }

    private String requireJson(Long owner, String value, boolean publish, Set<String> inherited, String field) {
        if (value == null || value.trim().isEmpty()) return value;
        try {
            JsonNode tree = json.readTree(value);
            JsonNode safe = requireTree(owner, tree, "", publish, inherited);
            return safe.equals(tree) ? value : json.writeValueAsString(safe);
        } catch (IOException invalid) {
            String label = field == null || field.isBlank() ? "媒体" : field;
            throw new ServiceException(label + "：媒体配置格式不正确", 422);
        }
    }

    private JsonNode requireTree(Long owner, JsonNode value, String path, boolean publish, Set<String> inherited) {
        if (value == null) return json.getNodeFactory().nullNode();
        String field = path.substring(path.lastIndexOf('.') + 1);
        if (value.isTextual()) {
            String text = value.textValue();
            boolean albumUrl = path.equals("album.images.url") || path.endsWith(".album.images.url");
            if (text.matches("media-asset:[1-9][0-9]{0,18}") || albumUrl || AppMediaSchema.MEDIA_FIELDS.contains(field)) {
                if (text.trim().isEmpty()) return value;
                if ((text.startsWith("/images/") || text.startsWith("/assets/")) && !text.contains("..") && !text.contains("%")) return value;
                return json.getNodeFactory().textNode(requireMedia(owner, text, publish, inherited, albumUrl ? "imageUrl" : field));
            }
            // F-L5C-16: no URL review channel exists, so an external link cannot become public (fail-closed).
            if (publish && EXTERNAL_LINK.matcher(text).find()) throw new ServiceException("暂不支持外部链接，请删除后再发布", 422);
            return value;
        }
        if (value.isArray()) {
            ArrayNode safe = json.createArrayNode();
            for (JsonNode child : value) safe.add(requireTree(owner, child, path, publish, inherited));
            return safe;
        }
        if (value.isObject()) {
            ObjectNode safe = json.createObjectNode();
            Iterator<Map.Entry<String, JsonNode>> fields = value.fields();
            while (fields.hasNext()) {
                Map.Entry<String, JsonNode> child = fields.next();
                String childPath = path.isEmpty() ? child.getKey() : path + "." + child.getKey();
                if ("images".equals(child.getKey()) && ("dream".equals(value.path("type").asText()) || "gallery".equals(value.path("type").asText()))) childPath = "blocks.images";
                boolean blockMedia = "url".equals(child.getKey()) && ("image".equals(value.path("type").asText())
                        || "audio".equals(value.path("type").asText()) || path.endsWith("blocks.images"))
                        || AppMediaSchema.isBlockVoice(child.getKey(), value.path("type").asText());
                safe.set(child.getKey(), requireTree(owner, child.getValue(), blockMedia ? "imageUrl" : childPath, publish, inherited));
            }
            return safe;
        }
        return value;
    }

    // ===== Media ownership check for plays and templates =====

    /**
     * Opens the ownership context of one play save. Reads the play's stored references once (cover, gallery, cast,
     * runtime and published configs, chapters, stops and the latest published snapshot); call it before the save
     * deletes and rebuilds chapters and stops. Close it with try-with-resources.
     */
    public MediaScope openTopic(Long topicId) {
        StoredReferences stored = new StoredReferences();
        if (topicId != null && topicId > 0) {
            CmsTopic topic = topics.selectCmsTopicById(topicId);
            if (topic != null) {
                stored.addBean(topic);
                stored.addText(topics.selectCastConfigById(topicId));
                CmsTopicChapter chapterQuery = new CmsTopicChapter(); chapterQuery.setTopicId(topicId);
                java.util.List<CmsTopicChapter> chapterRows = chapters.selectCmsTopicChapterList(chapterQuery);
                if (chapterRows != null) for (CmsTopicChapter row : chapterRows) stored.addBean(row);
                CmsTopicNode nodeQuery = new CmsTopicNode(); nodeQuery.setTopicId(topicId);
                java.util.List<CmsTopicNode> nodeRows = nodes.selectCmsTopicNodeList(nodeQuery);
                if (nodeRows != null) for (CmsTopicNode row : nodeRows) stored.addBean(row);
                if (revisions != null) {
                    CmsTopicContentRevision latest = revisions.selectLatestByTopicId(topicId);
                    if (latest != null) stored.addText(latest.getSnapshotJson());
                }
            }
        }
        return new MediaScope(false, stored);
    }

    /** Opens the ownership context of a template (or other stored content) save: the stored rows count as already present. */
    public MediaScope openStored(Object... storedContent) {
        StoredReferences stored = new StoredReferences();
        if (storedContent != null) for (Object content : storedContent) stored.addBean(content);
        return new MediaScope(false, stored);
    }

    /** Content already submitted or stored as a whole (review approval, admin edits): no new ownership refusal. */
    public MediaScope openSubmitted() {
        return new MediaScope(true, new StoredReferences());
    }

    /** One save's ownership context; bound to the current thread until closed. */
    public final class MediaScope implements AutoCloseable {
        private final MediaScope previous;
        private final boolean submitted;
        private final StoredReferences stored;
        private final Map<Long, Set<Long>> shopMembers = new HashMap<>();
        private final Map<Long, Map<String, Object>> assets = new HashMap<>();
        private boolean closed;

        private MediaScope(boolean submitted, StoredReferences stored) {
            this.submitted = submitted;
            this.stored = stored;
            this.previous = CURRENT.get();
            CURRENT.set(this);
        }

        @Override
        public void close() {
            if (closed) return;
            closed = true;
            if (previous == null) CURRENT.remove(); else CURRENT.set(previous);
        }
    }

    /** Stored references matched by asset: 'media-asset:<id>' and any (signed) address of the same storage object. */
    private static final class StoredReferences {
        private static final ObjectMapper JSON = new ObjectMapper();
        private final Set<Long> ids = new HashSet<>();
        private final Set<String> keys = new HashSet<>();

        void addBean(Object bean) {
            if (bean == null) return;
            if (bean instanceof String text) { addText(text); return; }
            BeanWrapper properties = new BeanWrapperImpl(bean);
            for (java.beans.PropertyDescriptor property : properties.getPropertyDescriptors()) {
                if (property.getPropertyType() != String.class || !properties.isReadableProperty(property.getName())) continue;
                Object value;
                try { value = properties.getPropertyValue(property.getName()); } catch (RuntimeException unreadable) { continue; }
                if (value instanceof String text) addText(text);
            }
        }

        void addText(String text) {
            if (text == null || text.trim().isEmpty()) return;
            Set<String> values = new HashSet<>();
            String value = text.trim();
            values.add(value);
            if (value.startsWith("{") || value.startsWith("[")) {
                try { collectTree(JSON.readTree(value), values); } catch (IOException notJson) { /* 整串已收录 */ }
            } else {
                java.util.Collections.addAll(values, value.split("[;,]"));
            }
            for (String candidate : values) add(candidate);
        }

        private void add(String candidate) {
            String value = candidate == null ? "" : candidate.trim();
            if (value.isEmpty()) return;
            if (value.matches(MEDIA_ASSET)) { ids.add(Long.valueOf(value.substring("media-asset:".length()))); return; }
            String key = AppMediaReferenceGuard.storageKeyOf(value);
            if (key != null) keys.add(key);
        }

        boolean contains(long id, Object objectKey) {
            return ids.contains(id) || (objectKey != null && keys.contains(objectKey.toString()));
        }
    }

    /**
     * A registered app upload in a play or template must belong to the owner, to the owner's shop (owner or active staff),
     * to a source template, or already be stored in the same content. Admin and system actors without a member owner,
     * official and bundled media and assets not owned by an app account keep today's rules.
     */
    private void requireOwned(Long owner, String safe, Set<String> inherited, String field) {
        if (owner == null || owner <= 0 || safe == null) return;
        String value = safe.trim();
        if (!value.matches(MEDIA_ASSET)) return;
        MediaScope scope = CURRENT.get();
        if (scope != null && scope.submitted) return;
        long id = Long.parseLong(value.substring("media-asset:".length()));
        if (scope != null && scope.stored.ids.contains(id)) return;
        Map<String, Object> asset = scope == null ? references.registeredAsset(value)
                : scope.assets.computeIfAbsent(id, ignored -> references.registeredAsset(value));
        if (asset == null || !"APP".equals(asset.get("ownerType"))) return;
        Object uploader = asset.get("memberId");
        if (uploader instanceof Number number && number.longValue() == owner) return;
        Object objectKey = asset.get("objectKey");
        if (scope != null && scope.stored.contains(id, objectKey)) return;
        if (inherited != null && !inherited.isEmpty()) {
            StoredReferences source = new StoredReferences();
            for (String reference : inherited) source.add(reference);
            if (source.contains(id, objectKey)) return;
        }
        if (uploader instanceof Number number) {
            Set<Long> shop = scope == null ? shopMembers(owner) : scope.shopMembers.computeIfAbsent(owner, this::shopMembers);
            if (shop.contains(number.longValue())) return;
        }
        String label = field == null || field.isBlank() ? "媒体" : field;
        throw new ServiceException(label + "：" + FOREIGN_MEDIA, 403);
    }

    /** Owner and active staff of the shop the owner runs or works for; empty when the owner has no shop. */
    private Set<Long> shopMembers(Long owner) {
        Set<Long> members = new HashSet<>();
        if (merchantAccess == null) return members;
        com.chengyinhub.business.access.merchant.MerchantAccessContext shop;
        try { shop = merchantAccess.resolve(owner); } catch (ServiceException noShop) { return members; }
        if (shop == null || shop.getMerchantId() == null) return members;
        if (shop.getOwnerMemberId() != null) members.add(shop.getOwnerMemberId());
        java.util.List<MerchantOperator> team = merchantOperators == null ? null
                : merchantOperators.selectTeamByMerchantId(shop.getMerchantId());
        if (team != null) for (MerchantOperator staff : team) {
            if (staff != null && MerchantOperator.STATUS_ACTIVE.equals(staff.getStatus()) && staff.getOperatorMemberId() != null)
                members.add(staff.getOperatorMemberId());
        }
        return members;
    }

    private java.util.List<String> listItems(String safe) {
        java.util.List<String> items = new java.util.ArrayList<>();
        if (safe == null || safe.trim().isEmpty()) return items;
        if (safe.trim().startsWith("[")) {
            try {
                for (JsonNode item : json.readTree(safe)) if (item.isTextual()) items.add(item.textValue());
            } catch (IOException invalid) { /* requireAttachments 已校验格式 */ }
            return items;
        }
        java.util.Collections.addAll(items, safe.split(";"));
        return items;
    }
}
