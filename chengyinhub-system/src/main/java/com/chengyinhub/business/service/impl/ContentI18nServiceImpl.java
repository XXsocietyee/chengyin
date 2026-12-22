package com.chengyinhub.business.service.impl;

import java.lang.reflect.Array;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsPresetRoute;
import com.chengyinhub.business.domain.CmsPresetRouteNode;
import com.chengyinhub.business.domain.CmsPresetThemeStyle;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.GrowthBadge;
import com.chengyinhub.business.domain.vo.BadgeWallItemVO;
import com.chengyinhub.business.domain.vo.PublicTopicListVO;
import com.chengyinhub.business.domain.vo.TopicInfoVO;
import com.chengyinhub.business.domain.vo.TopicNodeVO;
import com.chengyinhub.business.mapper.ContentI18nMapper;
import com.chengyinhub.business.service.IContentI18nService;
import com.chengyinhub.common.i18n.ContentI18nResolver;
import com.fasterxml.jackson.databind.JavaType;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * 见 {@link IContentI18nService}。译文只在响应对象上覆盖，库里的中文不动。
 */
@Service
public class ContentI18nServiceImpl implements IContentI18nService
{
    private static final Logger log = LoggerFactory.getLogger(ContentI18nServiceImpl.class);

    /** 一种可译内容：所在表 + 取行键的属性（徽章墙按 badgeCode）。 */
    static final class Kind
    {
        final String table;
        final String idProperty;

        Kind(String table, String idProperty)
        {
            this.table = table;
            this.idProperty = idProperty;
        }
    }

    /** 登记的类型（子类自动继承，如 TopicChapterVO extends CmsTopicChapter）。 */
    private static final Map<Class<?>, Kind> KINDS = new LinkedHashMap<>();
    static
    {
        KINDS.put(CmsTopic.class, new Kind("cms_topic", "id"));
        KINDS.put(CmsTopicChapter.class, new Kind("cms_topic_chapter", "id"));
        KINDS.put(CmsTopicNode.class, new Kind("cms_topic_node", "id"));
        KINDS.put(CmsMemberTemplate.class, new Kind("cms_member_template", "id"));
        KINDS.put(GrowthBadge.class, new Kind("growth_badge", "id"));
        KINDS.put(CmsPresetRoute.class, new Kind("preset_route", "id"));
        KINDS.put(CmsPresetRouteNode.class, new Kind("preset_route_node", "id"));
        KINDS.put(CmsPresetThemeStyle.class, new Kind("preset_theme_style", "id"));
        KINDS.put(TopicInfoVO.class, new Kind("cms_topic", "id"));
        KINDS.put(TopicNodeVO.class, new Kind("cms_topic_node", "id"));
        KINDS.put(PublicTopicListVO.class, new Kind("cms_topic", "id"));
        KINDS.put(BadgeWallItemVO.class, new Kind("growth_badge", "badgeCode"));
    }

    /** 列名 → 额外的属性名（实体把 blocks 列拆成原文与解析后两份）。 */
    private static final Map<String, List<String>> ALIASES = Map.of(
            "blocks", List.of("blocks", "blocksJson"));

    private static final int MAX_DEPTH = 12;
    private static final int MAX_OBJECTS = 20000;
    private static final long CACHE_TTL_MS = 60_000L;
    private static final int CACHE_MAX = 50_000;

    private final ObjectMapper json = new ObjectMapper();
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();
    private final Map<Class<?>, Map<String, Field>> fieldCache = new ConcurrentHashMap<>();
    private volatile boolean columnMissingLogged;

    @Autowired(required = false)
    private ContentI18nMapper mapper;

    public ContentI18nServiceImpl()
    {
    }

    ContentI18nServiceImpl(ContentI18nMapper mapper)
    {
        this.mapper = mapper;
    }

    private static final class Cached
    {
        final String i18n;
        final long at;

        Cached(String i18n, long at)
        {
            this.i18n = i18n;
            this.at = at;
        }
    }

    // ------------------------------------------------------------------ public API

    @Override
    public void localizeGraph(Object root, String lang)
    {
        if (lang == null || root == null) return;
        List<Object> found = new ArrayList<>();
        collect(root, 0, Collections.newSetFromMap(new IdentityHashMap<>()), found);
        apply(lang, found);
    }

    @Override
    public void localize(String lang, Object... beans)
    {
        if (lang == null || beans == null) return;
        List<Object> found = new ArrayList<>();
        for (Object b : beans)
        {
            if (b instanceof Collection) { for (Object x : (Collection<?>) b) if (x != null && kindOf(x.getClass()) != null) found.add(x); }
            else if (b != null && kindOf(b.getClass()) != null) found.add(b);
        }
        apply(lang, found);
    }

    @Override
    public JsonNode localizeJson(String lang, String table, Long id, String column, JsonNode node)
    {
        if (lang == null || id == null || node == null || !(node.isObject() || node.isArray())) return node;
        ContentI18nResolver.Overlay ov = ContentI18nResolver.parse(load(table, Collections.singleton(id)).get(String.valueOf(id)), lang);
        JsonNode layer = ov.json(column);
        return layer == null ? node : ContentI18nResolver.merge(node.deepCopy(), layer);
    }

    @Override
    public String localizeJsonText(String lang, String table, Long id, String column, String text)
    {
        if (lang == null || id == null || text == null) return text;
        ContentI18nResolver.Overlay ov = ContentI18nResolver.parse(load(table, Collections.singleton(id)).get(String.valueOf(id)), lang);
        JsonNode layer = ov.json(column);
        return layer == null ? text : ContentI18nResolver.mergeJsonText(text, layer);
    }

    @Override
    public String contentLang(String lang, String table, Long id)
    {
        if (lang == null) return null;
        if (id == null) return ContentI18nResolver.ZH;
        if (ContentI18nResolver.ZH.equals(lang)) return ContentI18nResolver.ZH;
        ContentI18nResolver.Overlay ov = ContentI18nResolver.parse(load(table, Collections.singleton(id)).get(String.valueOf(id)), lang);
        return ov.isEmpty() ? ContentI18nResolver.ZH : lang;
    }

    // ------------------------------------------------------------------ graph walk

    private void collect(Object o, int depth, Set<Object> seen, List<Object> found)
    {
        if (o == null || depth > MAX_DEPTH || seen.size() > MAX_OBJECTS) return;
        Class<?> c = o.getClass();
        if (isLeaf(c) || !seen.add(o)) return;
        if (o instanceof Map)
        {
            for (Object v : ((Map<?, ?>) o).values()) collect(v, depth + 1, seen, found);
            return;
        }
        if (o instanceof Collection)
        {
            for (Object v : (Collection<?>) o) collect(v, depth + 1, seen, found);
            return;
        }
        if (c.isArray())
        {
            if (c.getComponentType().isPrimitive()) return;
            for (int i = 0; i < Array.getLength(o); i++) collect(Array.get(o, i), depth + 1, seen, found);
            return;
        }
        if (!c.getName().startsWith("com.chengyinhub.")) return;
        if (kindOf(c) != null) found.add(o);
        for (Field f : fields(c).values())
        {
            if (isLeaf(f.getType()) && !f.getType().equals(Object.class)) continue;
            try
            {
                collect(f.get(o), depth + 1, seen, found);
            }
            catch (IllegalAccessException | RuntimeException ignored)
            {
                // 无法读取的字段跳过，不影响响应
            }
        }
    }

    private static boolean isLeaf(Class<?> c)
    {
        return c.isPrimitive() || c.isEnum() || CharSequence.class.isAssignableFrom(c) || Number.class.isAssignableFrom(c)
                || Boolean.class.equals(c) || Character.class.equals(c) || java.util.Date.class.isAssignableFrom(c)
                || java.time.temporal.Temporal.class.isAssignableFrom(c) || JsonNode.class.isAssignableFrom(c)
                || c.getName().startsWith("java.lang.") && !Object.class.equals(c);
    }

    static Kind kindOf(Class<?> c)
    {
        for (Class<?> k = c; k != null && k != Object.class; k = k.getSuperclass())
        {
            Kind kind = KINDS.get(k);
            if (kind != null) return kind;
        }
        return null;
    }

    // ------------------------------------------------------------------ apply

    private void apply(String lang, List<Object> beans)
    {
        if (beans.isEmpty()) return;
        // 1) 按表收集行键
        Map<String, Set<Object>> keysByTable = new LinkedHashMap<>();
        Map<Object, Object> keyOf = new IdentityHashMap<>();
        for (Object b : beans)
        {
            Kind k = kindOf(b.getClass());
            Object key = read(b, k.idProperty);
            if (key == null) continue;
            keyOf.put(b, key);
            keysByTable.computeIfAbsent(k.table + "#" + k.idProperty, t -> new LinkedHashSet<>()).add(key);
        }
        // 2) 批量取 i18n（zh 也查：用于标 contentLang=zh 时不需要，直接标）
        Map<String, Map<String, String>> loaded = new HashMap<>();
        if (!ContentI18nResolver.ZH.equals(lang))
        {
            for (Map.Entry<String, Set<Object>> e : keysByTable.entrySet())
            {
                String[] tk = e.getKey().split("#");
                loaded.put(e.getKey(), "badgeCode".equals(tk[1]) ? loadBadgesByCode(e.getValue()) : load(tk[0], toLongs(e.getValue())));
            }
        }
        // 3) 覆盖
        for (Object b : beans)
        {
            Kind k = kindOf(b.getClass());
            Object key = keyOf.get(b);
            if (key == null) continue;
            String raw = loaded.getOrDefault(k.table + "#" + k.idProperty, Collections.emptyMap()).get(String.valueOf(key));
            boolean applied = applyOverlay(b, ContentI18nResolver.parse(raw, lang));
            write(b, "contentLang", applied || alreadyLocalized(b, lang) ? lang : ContentI18nResolver.ZH);
        }
    }

    private boolean alreadyLocalized(Object b, String lang)
    {
        Object cur = read(b, "contentLang");
        return lang.equals(cur);
    }

    /** @return 是否至少覆盖了一个字段 */
    boolean applyOverlay(Object bean, ContentI18nResolver.Overlay ov)
    {
        if (ov.isEmpty()) return false;
        boolean any = false;
        Map<String, Field> fs = fields(bean.getClass());
        for (String column : ov.fields().keySet())
        {
            List<String> props = ALIASES.getOrDefault(column, List.of(ContentI18nResolver.camel(column)));
            for (String prop : props)
            {
                Field f = fs.get(prop);
                if (f == null) continue;
                try
                {
                    Object cur = f.get(bean);
                    if (cur == null) continue;
                    JsonNode layer = ov.json(column);
                    if (cur instanceof String)
                    {
                        String s = (String) cur;
                        if (layer != null)
                        {
                            String merged = ContentI18nResolver.mergeJsonText(s, layer);
                            if (!merged.equals(s)) { f.set(bean, merged); any = true; }
                        }
                        else
                        {
                            String t = ov.text(column, s);
                            if (t != null) { f.set(bean, t); any = true; }
                        }
                    }
                    else if (layer != null)
                    {
                        JsonNode src = json.valueToTree(cur);
                        JsonNode merged = ContentI18nResolver.merge(src.deepCopy(), layer);
                        if (!merged.equals(src))
                        {
                            JavaType type = json.getTypeFactory().constructType(f.getGenericType());
                            f.set(bean, json.convertValue(merged, type));
                            any = true;
                        }
                    }
                }
                catch (IllegalAccessException | IllegalArgumentException e)
                {
                    log.debug("content i18n skip {}.{}: {}", bean.getClass().getSimpleName(), prop, e.getMessage());
                }
            }
        }
        return any;
    }

    // ------------------------------------------------------------------ loading

    private Map<String, String> load(String table, Collection<Long> ids)
    {
        return cached(table, new ArrayList<>(ids), missing -> {
            Map<String, String> out = new HashMap<>();
            for (Map<String, Object> row : mapper.selectI18nByIds(table, missing))
            {
                Object id = row.get("id");
                Object v = row.get("i18n");
                if (id != null && v != null) out.put(String.valueOf(id), String.valueOf(v));
            }
            return out;
        });
    }

    private Map<String, String> loadBadgesByCode(Collection<Object> codes)
    {
        List<String> cs = new ArrayList<>();
        for (Object c : codes) cs.add(String.valueOf(c));
        return cached("growth_badge#code", cs, missing -> {
            Map<String, String> out = new HashMap<>();
            for (Map<String, Object> row : mapper.selectBadgeI18nByCodes(missing))
            {
                Object code = row.get("code");
                if (code == null) continue;
                String merged = badgeI18n((String) row.get("i18n"), (String) row.get("name_en"));
                if (merged != null) out.put(String.valueOf(code), merged);
            }
            return out;
        });
    }

    /** 徽章已有 name_en 列：i18n 里没写 badge_name 时用它补上。 */
    String badgeI18n(String i18n, String nameEn)
    {
        try
        {
            com.fasterxml.jackson.databind.node.ObjectNode root = i18n == null || i18n.isBlank()
                    ? json.createObjectNode() : (com.fasterxml.jackson.databind.node.ObjectNode) json.readTree(i18n);
            if (nameEn != null && !nameEn.isBlank())
            {
                JsonNode existing = root.get(ContentI18nResolver.EN);
                com.fasterxml.jackson.databind.node.ObjectNode en = existing instanceof com.fasterxml.jackson.databind.node.ObjectNode
                        ? (com.fasterxml.jackson.databind.node.ObjectNode) existing : root.putObject(ContentI18nResolver.EN);
                if (!en.has("badge_name")) en.put("badge_name", nameEn);
            }
            return root.isEmpty() ? null : json.writeValueAsString(root);
        }
        catch (Exception e)
        {
            return i18n;
        }
    }

    private <K> Map<String, String> cached(String table, List<K> keys, Function<List<K>, Map<String, String>> loader)
    {
        Map<String, String> out = new HashMap<>();
        if (keys.isEmpty() || mapper == null) return out;
        long now = System.currentTimeMillis();
        List<K> missing = new ArrayList<>();
        for (K k : keys)
        {
            Cached c = cache.get(table + ":" + k);
            if (c != null && now - c.at < CACHE_TTL_MS) { if (c.i18n != null) out.put(String.valueOf(k), c.i18n); }
            else missing.add(k);
        }
        if (missing.isEmpty()) return out;
        Map<String, String> fetched;
        try
        {
            fetched = loader.apply(missing);
        }
        catch (RuntimeException e)
        {
            // 列尚未落库（先发 jar 后跑迁移）等情况：本次按中文返回，不影响接口
            if (!columnMissingLogged)
            {
                columnMissingLogged = true;
                log.warn("content i18n unavailable for {} (migration_content_i18n_preset_tables_20261222 applied?): {}", table, e.getMessage());
            }
            return out;
        }
        if (cache.size() > CACHE_MAX) cache.clear();
        for (K k : missing)
        {
            String v = fetched.get(String.valueOf(k));
            cache.put(table + ":" + k, new Cached(v, now));
            if (v != null) out.put(String.valueOf(k), v);
        }
        return out;
    }

    private static List<Long> toLongs(Collection<Object> keys)
    {
        List<Long> out = new ArrayList<>();
        for (Object k : keys)
        {
            if (k instanceof Number) out.add(((Number) k).longValue());
            else
            {
                try { out.add(Long.parseLong(String.valueOf(k))); } catch (NumberFormatException ignored) { }
            }
        }
        return out;
    }

    // ------------------------------------------------------------------ reflection

    private Map<String, Field> fields(Class<?> c)
    {
        return fieldCache.computeIfAbsent(c, cls -> {
            Map<String, Field> m = new LinkedHashMap<>();
            for (Class<?> k = cls; k != null && k != Object.class; k = k.getSuperclass())
            {
                for (Field f : k.getDeclaredFields())
                {
                    if (Modifier.isStatic(f.getModifiers()) || m.containsKey(f.getName())) continue;
                    try
                    {
                        f.setAccessible(true);
                        m.put(f.getName(), f);
                    }
                    catch (RuntimeException ignored)
                    {
                        // 模块封装的字段不可访问：跳过
                    }
                }
            }
            return m;
        });
    }

    private Object read(Object bean, String prop)
    {
        Field f = fields(bean.getClass()).get(prop);
        if (f == null) return null;
        try
        {
            return f.get(bean);
        }
        catch (IllegalAccessException e)
        {
            return null;
        }
    }

    private void write(Object bean, String prop, Object value)
    {
        Field f = fields(bean.getClass()).get(prop);
        if (f == null || !f.getType().isInstance(value)) return;
        try
        {
            f.set(bean, value);
        }
        catch (IllegalAccessException ignored)
        {
            // 不可写：不标 contentLang
        }
    }
}
