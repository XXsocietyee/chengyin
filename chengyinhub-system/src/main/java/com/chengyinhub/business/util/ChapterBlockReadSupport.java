package com.chengyinhub.business.util;

import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.OmsTicket;
import com.chengyinhub.common.constant.ProductType;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.ObjectReader;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 章节 blocks 读模型：解析已物化内容，或为未物化章节生成兼容块。
 * 本类只负责读取与旧渲染等价性，不校验或写回块结构。
 */
public final class ChapterBlockReadSupport
{
    static final String KEY_TYPE = "type";
    static final String KEY_CONTENT = "content";
    static final String KEY_NODE_ID = "nodeId";
    static final String TYPE_TEXT = "text";
    static final String TYPE_NODE = "node";
    /**
     * 梦块(预制人生 §3.2):一组图 + 每张一句话。读侧不做解释、原样透传;
     * 它**不是** node 块,所以既不截断 description 投影,也不参与节点归组。
     */
    static final String TYPE_DREAM = "dream";

    private static final Logger LOG = LoggerFactory.getLogger(ChapterBlockReadSupport.class);
    private static final TypeReference<List<Object>> BLOCK_LIST_TYPE = new TypeReference<List<Object>>() { };
    private static final ObjectReader BLOCK_READER = new ObjectMapper()
            .readerFor(BLOCK_LIST_TYPE)
            .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    private ChapterBlockReadSupport()
    {
    }

    /**
     * 已物化 blocks 原样解析；列为空或解析失败时，按 description + sortId 节点顺序现算。
     */
    public static List<Object> resolve(CmsTopicChapter chapter, List<CmsTopicNode> chapterNodes)
    {
        String stored = chapter.getBlocksJson();
        if (stored != null && !stored.trim().isEmpty())
        {
            try
            {
                List<Object> parsed = BLOCK_READER.readValue(stored);
                if (parsed != null)
                {
                    return parsed;
                }
            }
            catch (IOException | RuntimeException ignored)
            {
                warnInvalidBlocks(chapter.getId());
                return legacyFallback(chapter.getDescription(), chapterNodes);
            }
            warnInvalidBlocks(chapter.getId());
        }
        return legacyFallback(chapter.getDescription(), chapterNodes);
    }

    /** 从主题全量节点中筛出本章节点后解析，避免 Controller 重复承载归组规则。 */
    public static List<Object> resolveFromTopicNodes(CmsTopicChapter chapter, List<CmsTopicNode> topicNodes)
    {
        List<CmsTopicNode> chapterNodes = new ArrayList<>();
        if (topicNodes != null)
        {
            for (CmsTopicNode node : topicNodes)
            {
                if (chapter.getId() != null && chapter.getId().equals(node.getChapterId()))
                {
                    chapterNodes.add(node);
                }
            }
        }
        return resolve(chapter, chapterNodes);
    }

    /**
     * 新数据以 productType 为真源；存量 NULL 按最早一张有 mode 的票回落，无票则维持旧版线性默认值。
     */
    public static boolean shouldResolveBlocks(Integer productType, List<OmsTicket> tickets)
    {
        if (productType != null)
        {
            return productType == ProductType.ORIENTEERING
                    || productType == ProductType.FREE_EXPLORE;
        }
        if (tickets != null)
        {
            for (OmsTicket ticket : tickets)
            {
                if (ticket != null && ticket.getMode() != null)
                {
                    return ticket.getMode() == ProductType.ORIENTEERING
                            || ticket.getMode() == ProductType.FREE_EXPLORE;
                }
            }
        }
        return true;
    }

    /**
     * 玩家读模型只下发到首个未完成节点块（含该节点块），其后的正文与媒体不出服务端。
     *
     * <p>块类型在这里不做白名单 —— 已物化的块(含 dream)原样透传,截断点只由 node 块决定。
     * 写入侧的类型白名单在 {@code ChapterFlowCompiler};这里多拦一道只会让新块型静默消失。
     */
    public static List<Object> projectForPlayer(List<Object> blocks, Set<Long> completedNodeIds)
    {
        return projectForPlayer(blocks, completedNodeIds, java.util.Collections.<String>emptySet());
    }

    /**
     * 同上,并按玩家本局的标签过滤条件块(2026-09-24「选择有回响」):带 {@code when:{op:HAS_TAG,value}}
     * 的正文 / 内心声音,只有本局有这个标签才下发。没拿到本局(未开局 / 公开详情)= 空集合 = 条件块一律不下发 ——
     * 条件没满足的那句话本来就不该被看见,宁可少一句也不提前剧透。
     */
    public static List<Object> projectForPlayer(List<Object> blocks, Set<Long> completedNodeIds, Set<String> tags)
    {
        // 只有标签可用时:单条 HAS_TAG 照旧判,r17 放开的其余条件写法一律不下发(宁可少一句,不提前剧透)。
        return projectForPlayer(blocks, completedNodeIds, condition -> {
            if (!"HAS_TAG".equals(String.valueOf(condition.get("op")))) return false;
            Object tag = condition.get("value");
            return tags != null && tag != null && tags.contains(String.valueOf(tag));
        });
    }

    /**
     * r17 #13:按玩家本局完整状态判条件块(隔章回收):when / cond 可以是完整故事词汇,
     * 由路线图同一个条件引擎求值。判不了(配置坏 / 状态缺)= 不下发。
     */
    public static List<Object> projectForPlayer(List<Object> blocks, Set<Long> completedNodeIds,
            com.chengyinhub.business.service.support.TopicRouteEngine.State state)
    {
        return projectForPlayer(blocks, completedNodeIds, state, null);
    }

    /**
     * 同上,并认这一局读过的内心声音:{@code chapterId} 是这些块所在的章,这一章里报过的那一处只给定下的那一句。
     * 提到掷骰三个数的条件本身不下发;其余条件照旧带着。
     */
    public static List<Object> projectForPlayer(List<Object> blocks, Set<Long> completedNodeIds,
            com.chengyinhub.business.service.support.TopicRouteEngine.State state, Object chapterId)
    {
        if (state == null) return projectForPlayer(blocks, completedNodeIds, java.util.Collections.<String>emptySet());
        return projectForPlayer(blocks, completedNodeIds, passes(state), heardIn(blocks, state, chapterId),
                condition -> mentionsDice(CONDITION_JSON.valueToTree(condition)));
    }

    /**
     * /api/play/nodes 用:只写了 HAS_TAG 的块照 {@code tags} 判,下发和以前一字不差;别的条件、读过的声音才去取整份状态
     * ({@code run} 可以给 null = 没有局,那些块照旧不下发),并且条件本身不下发。
     */
    public static List<Object> projectForRun(List<Object> blocks, Set<Long> completedNodeIds, Set<String> tags,
            java.util.function.Supplier<com.chengyinhub.business.service.support.TopicRouteEngine.State> run, Object chapterId)
    {
        com.chengyinhub.business.service.support.TopicRouteEngine.State state = needsRun(blocks) ? run.get() : null;
        if (state == null) return projectForPlayer(blocks, completedNodeIds, tags);
        return projectForPlayer(blocks, completedNodeIds, passes(state), heardIn(blocks, state, chapterId),
                condition -> !isTagOnly(condition));
    }

    /** 走完回看用:同一个求值办法,条件一律不留在块上。 */
    public static List<Object> projectForHistory(List<Object> blocks, Set<Long> completedNodeIds,
            com.chengyinhub.business.service.support.TopicRouteEngine.State state, Object chapterId)
    {
        return projectForPlayer(blocks, completedNodeIds, passes(state), heardIn(blocks, state, chapterId), condition -> true);
    }

    private static boolean isTagOnly(Map<?, ?> condition)
    {
        return "HAS_TAG".equals(String.valueOf(condition.get("op")));
    }

    private static final String[] CONDITION_FIELDS = { "when", "cond" };

    /** 这一块在这个字段上的条件,没有是 null。叙事段(beat)的 when 不在这里判;台词块(type=line)的条件叫 cond,口径同 when。 */
    private static Map<?, ?> conditionOf(Map<?, ?> block, String field)
    {
        boolean judged = "when".equals(field) ? block.get("beat") == null : "line".equals(block.get(KEY_TYPE));
        return judged && block.get(field) instanceof Map ? (Map<?, ?>) block.get(field) : null;
    }

    private static boolean needsRun(List<Object> blocks)
    {
        if (blocks == null) return false;
        for (Object item : blocks)
        {
            if (!(item instanceof Map)) continue;
            Map<?, ?> block = (Map<?, ?>) item;
            for (String field : CONDITION_FIELDS)
            {
                Map<?, ?> condition = conditionOf(block, field);
                if (condition != null && !isTagOnly(condition)) return true;
            }
            if (voicePlace(block) != null) return true;
        }
        return false;
    }

    /** 内心声音写的「哪一处」;不是声音或没写是 null。 */
    private static String voicePlace(Map<?, ?> block)
    {
        return "voice".equals(block.get(KEY_TYPE)) && block.get("at") instanceof String ? (String) block.get("at") : null;
    }

    /** 这一章里读过的几处各定了哪一句。定下的那块已经不在这一章里的不算,照条件重挑。 */
    private static Map<String, String> heardIn(List<Object> blocks,
            com.chengyinhub.business.service.support.TopicRouteEngine.State state, Object chapterId)
    {
        Map<String, String> heard = new java.util.HashMap<>();
        if (blocks == null || chapterId == null || state.getHeardVoices().isEmpty()) return heard;
        for (Object item : blocks)
        {
            if (!(item instanceof Map)) continue;
            String at = voicePlace((Map<?, ?>) item);
            String key = at == null ? null : state.getHeardVoices().get(chapterId + ":" + at);
            if (key != null && key.equals(((Map<?, ?>) item).get("key"))) heard.put(at, key);
        }
        return heard;
    }

    /** 整份状态下判一条条件:路线图同一个条件引擎,掷骰的三个数先换成它认得的变量。判不了 = 不满足。 */
    private static java.util.function.Predicate<Map<?, ?>> passes(
            com.chengyinhub.business.service.support.TopicRouteEngine.State state)
    {
        com.chengyinhub.business.service.support.TopicRouteEngine engine = new com.chengyinhub.business.service.support.TopicRouteEngine();
        return condition -> {
            try
            {
                com.fasterxml.jackson.databind.JsonNode rule = CONDITION_JSON.valueToTree(condition);
                com.chengyinhub.business.service.support.TopicRouteEngine.State seen = state;
                if (mentionsDice(rule))
                {
                    seen = state.copy();
                    com.fasterxml.jackson.databind.JsonNode stat = state.getDiceRun().path("stat");
                    if (stat.isObject())
                    {
                        for (String var : DICE_VARS) seen.getVariables().put(var, stat.path(var.substring(5)).numberValue());
                    }
                    else
                    {
                        seen.getVariables().put(DICE_NONE, 0);
                        rule = withoutDice(rule, false);
                    }
                }
                return engine.conditionsPass(CONDITION_JSON.createArrayNode().add(rule), seen);
            }
            catch (RuntimeException unusable)
            {
                return false;
            }
        };
    }

    /** 正文条件里掷骰的三个数,取自 state.diceRun.stat。发布校验认的也是这三个名字。 */
    public static final Set<String> DICE_VARS = Set.of("dice.hp", "dice.sta", "dice.luck");
    private static final String DICE_NONE = "dice.none";

    private static boolean mentionsDice(com.fasterxml.jackson.databind.JsonNode condition)
    {
        if (DICE_VARS.contains(condition.path("var").asText())) return true;
        if (condition.path("condition").isObject() && mentionsDice(condition.get("condition"))) return true;
        for (com.fasterxml.jackson.databind.JsonNode child : condition.path("conditions")) if (mentionsDice(child)) return true;
        return false;
    }

    /**
     * 没开掷骰、还没分点:比那三个数的一律按不满足,写在 NOT 里也一样,不会因为取反就放出来。
     * 所以取反奇数次的地方换成恒真,别处换成恒假,再交给同一个条件引擎。
     */
    private static com.fasterxml.jackson.databind.JsonNode withoutDice(com.fasterxml.jackson.databind.JsonNode condition, boolean negated)
    {
        if (DICE_VARS.contains(condition.path("var").asText()))
        {
            return CONDITION_JSON.createObjectNode().put("op", "EQ").put("var", DICE_NONE).put("value", negated ? 0 : 1);
        }
        if (condition.path("condition").isObject())
        {
            ((com.fasterxml.jackson.databind.node.ObjectNode) condition).set("condition",
                    withoutDice(condition.get("condition"), "NOT".equals(condition.path("op").asText()) != negated));
        }
        if (condition.path("conditions").isArray())
        {
            com.fasterxml.jackson.databind.node.ArrayNode children = (com.fasterxml.jackson.databind.node.ArrayNode) condition.get("conditions");
            for (int i = 0; i < children.size(); i++) children.set(i, withoutDice(children.get(i), negated));
        }
        return condition;
    }

    private static final com.fasterxml.jackson.databind.ObjectMapper CONDITION_JSON = new com.fasterxml.jackson.databind.ObjectMapper();

    private static List<Object> projectForPlayer(List<Object> blocks, Set<Long> completedNodeIds,
            java.util.function.Predicate<Map<?, ?>> passes)
    {
        return projectForPlayer(blocks, completedNodeIds, passes, java.util.Collections.<String, String>emptyMap(), condition -> false);
    }

    /** heard:这一章读过的几处定的是哪一句。hides:哪些条件不留在下发的块上。 */
    private static List<Object> projectForPlayer(List<Object> blocks, Set<Long> completedNodeIds,
            java.util.function.Predicate<Map<?, ?>> passes, Map<String, String> heard,
            java.util.function.Predicate<Map<?, ?>> hides)
    {
        List<Object> projected = new ArrayList<>();
        if (blocks == null)
        {
            return projected;
        }
        // 条件正文未下发时，紧随它的物品也不能出现在更早的段落后。
        boolean previousTextVisible = false;
        for (Object item : blocks)
        {
            boolean anchored = previousTextVisible;
            previousTextVisible = false;
            if (item instanceof Map<?, ?> marker && "storyPickup".equals(marker.get(KEY_TYPE)) && !anchored) continue;
            Object shown = item;
            if (item instanceof Map)
            {
                String at = voicePlace((Map<?, ?>) item);
                boolean settled = at != null && heard.containsKey(at);
                if (settled && !heard.get(at).equals(((Map<?, ?>) item).get("key"))) continue;
                boolean dropped = false;
                for (String field : CONDITION_FIELDS)
                {
                    Map<?, ?> condition = conditionOf((Map<?, ?>) item, field);
                    if (condition == null) continue;
                    if (!settled && !passes.test(condition))
                    {
                        dropped = true;
                        break;
                    }
                    if (hides.test(condition))
                    {
                        Map<Object, Object> bare = new LinkedHashMap<>((Map<?, ?>) shown);
                        bare.remove(field);
                        shown = bare;
                    }
                }
                if (dropped) continue;
            }
            projected.add(shown);
            if (!(item instanceof Map))
            {
                continue;
            }
            Map<?, ?> block = (Map<?, ?>) item;
            previousTextVisible = TYPE_TEXT.equals(block.get(KEY_TYPE)) && block.get("beat") == null
                    && !Boolean.TRUE.equals(block.get("optional"));
            if (!TYPE_NODE.equals(block.get(KEY_TYPE)))
            {
                continue;
            }
            Long nodeId = toLong(block.get(KEY_NODE_ID));
            if (nodeId == null || completedNodeIds == null || !completedNodeIds.contains(nodeId))
            {
                break;
            }
        }
        return projected;
    }

    private static Long toLong(Object value)
    {
        if (value instanceof Number)
        {
            return ((Number) value).longValue();
        }
        try
        {
            return value == null ? null : Long.valueOf(String.valueOf(value));
        }
        catch (NumberFormatException ignored)
        {
            return null;
        }
    }

    /** V1 故事流只覆盖 required=1 的章节；可选章继续按旧路径读取。 */
    public static boolean isRequiredChapter(CmsTopicChapter chapter)
    {
        return chapter != null && Integer.valueOf(1).equals(chapter.getRequired());
    }

    /** 文本块的段落语义必须与旧玩家端按连续换行拆段、trim、去空段一致。 */
    static List<String> textParagraphs(List<?> blocks)
    {
        List<String> paragraphs = new ArrayList<>();
        if (blocks == null)
        {
            return paragraphs;
        }
        for (Object item : blocks)
        {
            if (!(item instanceof Map))
            {
                continue;
            }
            Map<?, ?> block = (Map<?, ?>) item;
            if (!TYPE_TEXT.equals(block.get(KEY_TYPE)))
            {
                continue;
            }
            Object content = block.get(KEY_CONTENT);
            String text = content == null ? "" : String.valueOf(content);
            paragraphs.addAll(paragraphs(text));
        }
        return paragraphs;
    }

    /** 一块正文拆成几段:一个换行就是一段,空行不算。手机故事页照同一个办法拆。 */
    public static List<String> paragraphs(String text)
    {
        List<String> out = new ArrayList<>();
        for (String part : text.split("\\n+"))
        {
            String value = part.trim();
            if (!value.isEmpty())
            {
                out.add(value);
            }
        }
        return out;
    }

    private static List<Object> legacyFallback(String description, List<CmsTopicNode> nodes)
    {
        List<Object> blocks = new ArrayList<>();
        Map<String, Object> text = new LinkedHashMap<>();
        text.put(KEY_TYPE, TYPE_TEXT);
        text.put(KEY_CONTENT, description);
        blocks.add(text);

        List<CmsTopicNode> ordered = new ArrayList<>();
        if (nodes != null)
        {
            ordered.addAll(nodes);
        }
        ordered.sort(ChapterBlockReadSupport::compareNodes);
        for (CmsTopicNode node : ordered)
        {
            Map<String, Object> nodeBlock = new LinkedHashMap<>();
            nodeBlock.put(KEY_TYPE, TYPE_NODE);
            nodeBlock.put(KEY_NODE_ID, node.getId());
            blocks.add(nodeBlock);
        }
        return blocks;
    }

    private static int compareNodes(CmsTopicNode left, CmsTopicNode right)
    {
        int bySort = compareNullable(left.getSortId(), right.getSortId());
        return bySort != 0 ? bySort : compareNullable(left.getId(), right.getId());
    }

    /** null sortId 没有可证明的顺序，固定排末尾；同值再按 id，避免数据库返回顺序摇摆。 */
    private static int compareNullable(Long left, Long right)
    {
        if (left == right)
        {
            return 0;
        }
        if (left == null)
        {
            return 1;
        }
        if (right == null)
        {
            return -1;
        }
        return left.compareTo(right);
    }

    private static void warnInvalidBlocks(Long chapterId)
    {
        LOG.warn("章节 blocks 解析失败，按未物化数据兜底: chapterId={}", chapterId);
    }
}
