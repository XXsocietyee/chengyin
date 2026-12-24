package com.chengyinhub.web.service.play;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.JourneyStory;
import com.chengyinhub.business.domain.PlayerObjectCard;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.PlayerObjectCardMapper;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.ObjectCardService;
import com.chengyinhub.business.service.support.AppMediaReferenceGuard;
import com.chengyinhub.business.service.support.DiceRunExtras;
import com.chengyinhub.business.service.support.DiceRunRules;
import com.chengyinhub.business.service.support.NodeJourneySnapshot;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.commons.lang3.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;

/**
 * 战报里的「护照」四样:steps、badgeTotal、cards、missed。只读,只看调用方已经验过归属的那一局。
 * 哪样没有或读不出来就没有哪个键,四样都没有是 null;不影响战报别的字段。
 */
final class PlayerRunBook {
    private static final Logger log = LoggerFactory.getLogger(PlayerRunBook.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    /** 一次取本人最近这么多张卡再挑这一局的。一站最多一张,到不了这个数。 */
    private static final int CARDS = 1000;

    private final PlayerObjectCardMapper cardMapper;
    private final ICmsMemberTemplateService templates;
    private final AppMediaReferenceGuard media;

    PlayerRunBook(PlayerObjectCardMapper cardMapper, ICmsMemberTemplateService templates, AppMediaReferenceGuard media) {
        this.cardMapper = cardMapper;
        this.templates = templates;
        this.media = media;
    }

    /**
     * @param session   这一局;只有历史进度、没有局时是 null
     * @param frozen    这一局建局时的快照,读不出来是 null
     * @param liveNodes 主题现行的站点,快照里没有冻结站点内容时才用
     * @param doneNodes 这一局走完的站
     * @param finished  这一局已经走完;没走完不给 missed
     */
    Map<String, Object> read(Long memberId, CmsTopic topic, TopicRouteSession session, JsonNode frozen,
                             List<CmsTopicNode> liveNodes, Collection<Long> doneNodes, boolean finished) {
        Map<String, Object> book = new LinkedHashMap<>();
        put(book, "steps", topic, () -> steps(session));
        put(book, "badgeTotal", topic, () -> badgeTotal(topic, session, frozen, liveNodes));
        put(book, "cards", topic, () -> cards(memberId, doneNodes));
        if (finished) put(book, "missed", topic, () -> missed(session, frozen));
        return book.isEmpty() ? null : book;
    }

    private static void put(Map<String, Object> book, String key, CmsTopic topic, Callable<Object> part) {
        try {
            Object value = part.call();
            if (value != null) book.put(key, value);
        } catch (Exception unavailable) {
            log.warn("护照的 {} 读取失败,本次不出 topicId={}", key, topic.getId(), unavailable);
        }
    }

    // ---- 步数 ----

    /**
     * 这一局至少走了多少步。局里没有存总步数,只有同步微信运动时的增量,分别记在当时开着的每一章和每个念头上:
     * 章从开章记到收章,念头从得到记到想通(到 need 封顶)。几份可能是同一段路,加起来会重复,所以取最大的一份。
     * 从没同步过、或只同步过一次(只有基线)是 null。
     */
    private static Integer steps(TopicRouteSession session) throws Exception {
        JsonNode state = state(session);
        if (!state.path("variables").has("sys.steps.day")) return null;
        int most = 0;
        for (Map.Entry<String, JsonNode> one : state.path("variables").properties()) {
            if (one.getKey().startsWith("thought.")) most = Math.max(most, one.getValue().asInt());
        }
        for (JsonNode chapter : state.path("themeRuntime").path("chapters")) most = Math.max(most, chapter.path("steps").asInt());
        return most > 0 ? most : null;
    }

    // ---- 勋章 ----

    /** 同 id 或同名算一枚。站点勋章没起名的按站算,不拿统一的兜底名去并。 */
    private Integer badgeTotal(CmsTopic topic, TopicRouteSession session, JsonNode frozen, List<CmsTopicNode> liveNodes)
            throws Exception {
        Badges badges = new Badges();
        if (StringUtils.isNotBlank(topic.getFinishMedalName())) badges.add(null, topic.getFinishMedalName());

        for (JsonNode item : themeConfig(topic, frozen).path("items")) {
            if ("MEDAL".equals(item.path("kind").asText())) badges.add(item.path("id").asText(), item.path("name").asText());
        }

        String frozenStory = session == null ? null : NodeJourneySnapshot.journeyStory(session.getConfigSnapshotJson());
        JourneyStory story = JourneyStory.parse(frozenStory != null ? frozenStory : topic.getJourneyStoryJson());
        if (story != null && story.getEnding() != null && story.getEnding().getBadges() != null) {
            for (JourneyStory.Badge badge : story.getEnding().getBadges()) {
                if (badge != null) badges.add(badge.getId(), badge.getTitle());
            }
        }

        if (NodeJourneySnapshot.hasContentSnapshots(frozen)) {
            for (Map.Entry<String, JsonNode> one : frozen.path(NodeJourneySnapshot.NODE_ANSWERS_KEY).properties()) {
                station(badges, one.getKey(), NodeJourneySnapshot.contentTemplate(one.getValue()));
            }
        } else {
            Set<Long> ids = new LinkedHashSet<>();
            for (CmsTopicNode node : liveNodes) if (node.getTemplateId() != null && node.getTemplateId() > 0L) ids.add(node.getTemplateId());
            Map<Long, CmsMemberTemplate> byId = new LinkedHashMap<>();
            if (!ids.isEmpty()) for (CmsMemberTemplate one : templates.selectCmsMemberTemplateByIds(new ArrayList<>(ids))) byId.put(one.getId(), one);
            for (CmsTopicNode node : liveNodes) station(badges, String.valueOf(node.getId()), byId.get(node.getTemplateId()));
        }
        return badges.count > 0 ? badges.count : null;
    }

    private static void station(Badges badges, String nodeId, CmsMemberTemplate template) {
        if (template != null && !StringUtils.isAllBlank(template.getMedalName(), template.getMedalImg())) {
            badges.add("node:" + nodeId, template.getMedalName());
        }
    }

    private static final class Badges {
        private final Set<String> ids = new HashSet<>();
        private final Set<String> names = new HashSet<>();
        private int count;

        void add(String id, String name) {
            String code = StringUtils.trimToNull(id), title = StringUtils.trimToNull(name);
            if (code == null && title == null) return;
            boolean fresh = code == null || ids.add(code);
            if (title != null && !names.add(title)) fresh = false;
            if (fresh) count++;
        }
    }

    // ---- 卡 ----

    /** 本人在这一局走完的站上拍成的藏品卡。图还没过审、看不到的,只给名字。 */
    private List<Map<String, Object>> cards(Long memberId, Collection<Long> doneNodes) {
        if (cardMapper == null || doneNodes.isEmpty()) return null;
        Set<String> origins = new HashSet<>();
        for (Long nodeId : doneNodes) origins.add(String.valueOf(nodeId));
        List<Map<String, Object>> out = new ArrayList<>();
        for (PlayerObjectCard card : cardMapper.selectByMember(memberId, null, 0, CARDS)) {
            if (!ObjectCardService.ORIGIN_PLAY.equals(card.getOriginType()) || !origins.contains(card.getOriginId())) continue;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("name", card.getTitle());
            String image = visible(card.getCutoutUrl(), memberId);
            if (image == null) image = visible(card.getSourceUrl(), memberId);
            if (image != null) row.put("image", image);
            out.add(row);
        }
        return out.isEmpty() ? null : out;
    }

    private String visible(String reference, Long memberId) {
        return media == null || StringUtils.isBlank(reference) ? null : StringUtils.trimToNull(media.visibleUrl(reference, memberId));
    }

    // ---- 漏掉的 ----

    /** 能捡到、这一局没捡到的物品编号。掷骰的物品和主题背包都看,编号各和自己那个接口给的一样;绝不带名字、图和站。 */
    private static List<String> missed(TopicRouteSession session, JsonNode frozen) throws Exception {
        if (session == null || frozen == null) return null;
        JsonNode state = state(session);
        Set<String> out = new LinkedHashSet<>();

        DiceRunRules dice = DiceRunRules.frozen(frozen);
        // 没分过点就是没掷过,这一局照没有掷骰走完,没有物品可漏
        if (dice != null && state.path("diceRun").hasNonNull("points")) out.addAll(DiceRunExtras.missed(dice, state.path("diceRun")));

        JsonNode acquired = state.path("themeRuntime").path("acquired");
        if (acquired.isObject()) {
            Set<String> given = new HashSet<>();
            given(frozen, false, given);
            for (JsonNode item : frozen.path("themeConfig").path("items")) {
                String id = item.path("id").asText();
                if ("ITEM".equals(item.path("kind").asText()) && given.contains(id) && acquired.path(id).asInt() < 1) out.add(id);
            }
        }
        return out.isEmpty() ? null : new ArrayList<>(out);
    }

    /** 快照里真会发的物品:各处的 grants、initialGrants、彩蛋的 rewards,和 ADD_ITEM 效果。没选中的场景不算。 */
    private static void given(JsonNode at, boolean gift, Set<String> out) {
        if (at.isArray()) {
            for (JsonNode one : at) given(one, gift, out);
        } else if (at.isObject()) {
            if ((gift || "ADD_ITEM".equals(at.path("op").asText())) && at.path("itemId").isTextual()) out.add(at.path("itemId").asText());
            for (Map.Entry<String, JsonNode> one : at.properties()) {
                String key = one.getKey();
                if ("themeDefinition".equals(key) || "scenes".equals(key)) continue;
                given(one.getValue(), "grants".equals(key) || "initialGrants".equals(key) || "rewards".equals(key), out);
            }
        }
    }

    // ---- 里面用的 ----

    private static JsonNode state(TopicRouteSession session) throws Exception {
        return session == null || StringUtils.isBlank(session.getStateJson()) ? JSON.createObjectNode() : JSON.readTree(session.getStateJson());
    }

    /** 有快照只认快照里的;没有才看主题现行发布的那一份。 */
    private static JsonNode themeConfig(CmsTopic topic, JsonNode frozen) throws Exception {
        if (frozen != null) return frozen.path("themeConfig");
        String live = topic.getPublishedThemeRuntimeConfigJson();
        return StringUtils.isBlank(live) ? JSON.createObjectNode() : JSON.readTree(live);
    }
}
