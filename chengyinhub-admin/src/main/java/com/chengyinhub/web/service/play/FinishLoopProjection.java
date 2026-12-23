package com.chengyinhub.web.service.play;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.JourneyStory;
import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.dto.PublicCatalogQuery;
import com.chengyinhub.business.domain.vo.PlayerRunReportVO;
import com.chengyinhub.business.domain.vo.PublicContentCatalogItemVO;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.IPlayJourneyStoryService;
import com.chengyinhub.business.service.IPublicContentCatalogService;
import com.chengyinhub.business.service.support.NodeJourneySnapshot;
import com.chengyinhub.business.service.support.SecondRouteOffer;
import com.chengyinhub.business.util.PuzzleScorePolicy;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.commons.lang3.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * r17 L12(roadmap #16)完局循环:只在<b>已通关</b>的本局战报上追加四个只读字段,全部由服务端算,
 * 小程序与 App 只渲染(单一真源),不各自拼。
 *
 * <ul>
 *   <li>{@code rating}:路线评级 S/A/B,只读战报里已持久化的谜题分(L09 改计分后自动跟随,本类不另算分)。</li>
 *   <li>{@code shareGrid}:无剧透战绩格 —— 只有每站一格的完成方式,没有站名、答案、结局。{@code text} 是唯一的分享文本。</li>
 *   <li>{@code endingGallery}:结局图鉴 —— 达成的亮、未达成的只给剪影;全城占比只在样本 ≥ 30 人时给,只读聚合,不建表。</li>
 *   <li>{@code nextRoute}:同城、没买过、没走过、在售的下一条付费路线;48 小时第二条优惠的折后价由 {@link SecondRouteOffer} 给出。</li>
 * </ul>
 *
 * <p><b>分享从不发奖励</b>:本类没有任何写语句,也不读写分享事实;战绩格只是文本。
 * 任一段读失败只少那一段,不影响战报主体。
 */
@Service
public class FinishLoopProjection {

    /** 全城占比的最小样本(业主路线图 #16)。 */
    static final int GALLERY_MIN_SAMPLE = 30;
    /** 结局图鉴回看本人最近多少局。 */
    static final int GALLERY_OWN_RUNS = 20;
    /** 聚合缓存:同一主题 10 分钟内只聚合一次。 */
    static final long SHARE_CACHE_MILLIS = 10L * 60L * 1000L;
    static final String GRADE_S = "S", GRADE_A = "A", GRADE_B = "B";
    static final int S_PERCENT = 90, A_PERCENT = 70;

    /** 战绩格的格子码(两端按码画),以及分享文本里的同一格。 */
    static final String CELL_PERFECT = "PERFECT", CELL_HINTED = "HINTED", CELL_REVEALED = "REVEALED",
            CELL_SKIPPED = "SKIPPED", CELL_DONE = "DONE";
    private static final Map<String, String> CELL_GLYPH = Map.of(
            CELL_PERFECT, "🟩", CELL_HINTED, "🟨", CELL_REVEALED, "🟧", CELL_SKIPPED, "⬜", CELL_DONE, "🟦");

    private static final Logger log = LoggerFactory.getLogger(FinishLoopProjection.class);
    private static final ObjectMapper JSON = new ObjectMapper();

    @Autowired(required = false)
    private TopicRouteSessionMapper routeSessions;
    @Autowired(required = false)
    private IPublicContentCatalogService catalog;
    @Autowired(required = false)
    private PlayCompletionFacts completionFacts;
    @Autowired(required = false)
    private PlayerBadgeMapper playerBadgeMapper;
    @Autowired(required = false)
    private SecondRouteOffer secondRouteOffer;
    @Autowired(required = false)
    private IPlayJourneyStoryService journeyStories;

    private final Map<Long, Shares> shareCache = new ConcurrentHashMap<>();

    record Shares(int sample, Map<String, Integer> players, long at) { }

    /** 已通关局才调用。 */
    public void apply(PlayerRunReportVO vo, Long memberId, CmsTopic topic, TopicRouteSession session, Date now) {
        if (vo == null || topic == null) return;
        vo.setRating(rating(vo.getScore(), Boolean.TRUE.equals(vo.getLegitimate())));
        vo.setShareGrid(shareGrid(topic.getName(), vo));
        try {
            vo.setEndingGallery(endingGallery(memberId, topic, session, now));
        } catch (RuntimeException e) {
            log.warn("结局图鉴读取失败,本次不出 topicId={}", topic.getId(), e);
        }
        try {
            vo.setNextRoute(nextRoute(memberId, topic, now));
        } catch (RuntimeException e) {
            log.warn("下一条路线读取失败,本次不出 topicId={}", topic.getId(), e);
        }
    }

    // ------------------------------------------------------------------ 评级

    /** 谜题分占满分的比例:≥90% 且没看答案/没跳过 = S;≥70% = A;其余 B。没有权威分 = null(不出评级,不拿 0 冒充)。 */
    static Map<String, Object> rating(PlayerRunReportVO.Score score, boolean legitimate) {
        if (score == null || !PlayerRunReportVO.SCORE_SCORED.equals(score.getState()) || score.getScore() == null
                || score.getScoredNodes() == null || score.getScoredNodes() <= 0) return null;
        int full = score.getScoredNodes() * PuzzleScorePolicy.solvedScore(0);
        int percent = (int) Math.floor(Math.max(0, score.getScore()) * 100.0 / full);
        String grade = percent >= S_PERCENT && legitimate ? GRADE_S : percent >= A_PERCENT ? GRADE_A : GRADE_B;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("grade", grade);
        out.put("percent", Math.min(100, percent));
        out.put("basis", "PUZZLE_SCORE_RATIO");
        out.put("thresholds", Map.of(GRADE_S, S_PERCENT, GRADE_A, A_PERCENT));
        return out;
    }

    // ------------------------------------------------------------------ 战绩格

    static String cellOf(PlayerRunReportVO.NodeScore node) {
        String mode = node.getCompletionMode();
        if (PuzzleScorePolicy.COMPLETION_SKIPPED.equals(mode)) return CELL_SKIPPED;
        if (PuzzleScorePolicy.COMPLETION_REVEALED.equals(mode)) return CELL_REVEALED;
        if (node.getScore() == null) return CELL_DONE;
        return node.getScore() >= PuzzleScorePolicy.solvedScore(0) ? CELL_PERFECT : CELL_HINTED;
    }

    static Map<String, Object> shareGrid(String topicName, PlayerRunReportVO vo) {
        List<String> cells = new ArrayList<>();
        if (vo.getNodes() != null) for (PlayerRunReportVO.NodeScore node : vo.getNodes()) {
            if (node != null) cells.add(cellOf(node));
        }
        if (cells.isEmpty()) return null;
        StringBuilder glyphs = new StringBuilder();
        for (String c : cells) glyphs.append(CELL_GLYPH.get(c));
        List<String> facts = new ArrayList<>();
        if (vo.getTotalNodes() != null && vo.getTotalNodes() > 0) facts.add(vo.getCompletedNodes() + "/" + vo.getTotalNodes() + " 站");
        if (vo.getElapsedSeconds() != null && vo.getElapsedSeconds() > 0) facts.add("用时 " + clock(vo.getElapsedSeconds()));
        Object grade = vo.getRating() == null ? null : vo.getRating().get("grade");
        if (grade != null) facts.add("评级 " + grade);
        String title = "城瘾" + (StringUtils.isBlank(topicName) ? "" : " · " + topicName.trim());
        String text = title + "\n" + glyphs + (facts.isEmpty() ? "" : "\n" + String.join(" · ", facts));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("cells", cells);
        out.put("text", text);
        out.put("rewarded", Boolean.FALSE); // 合规:分享不附任何奖励,两端据此不写「分享得奖」
        return out;
    }

    static String clock(int seconds) {
        int h = seconds / 3600, m = (seconds % 3600) / 60;
        return h > 0 ? h + " 小时 " + m + " 分" : Math.max(1, m) + " 分钟";
    }

    // ------------------------------------------------------------------ 结局图鉴

    /** 结局目录:优先读本局冻结的剧情结局(code/title),没有就读主题玩法配置里的结局(id/title)。 */
    static List<String[]> endingCatalog(CmsTopic topic, TopicRouteSession session) {
        List<String[]> out = new ArrayList<>();
        String frozen = session == null ? null : NodeJourneySnapshot.journeyStory(session.getConfigSnapshotJson());
        String raw = frozen != null ? frozen : topic.getJourneyStoryJson();
        if (StringUtils.isNotBlank(raw)) {
            try {
                JourneyStory story = JourneyStory.parse(raw);
                if (story != null && story.getEnding() != null && story.getEnding().getEndings() != null) {
                    for (JourneyStory.EndingCase c : story.getEnding().getEndings()) {
                        if (c != null && StringUtils.isNotBlank(c.getCode())) out.add(new String[]{c.getCode(), c.getTitle()});
                    }
                }
            } catch (RuntimeException ignored) {
                // 剧情不规范时退回玩法配置
            }
        }
        if (out.isEmpty() && StringUtils.isNotBlank(topic.getPublishedThemeRuntimeConfigJson())) {
            try {
                JsonNode endings = JSON.readTree(topic.getPublishedThemeRuntimeConfigJson()).path("endings");
                if (endings.isArray()) for (JsonNode e : endings) {
                    String id = e.path("id").asText("");
                    if (!id.isEmpty()) out.add(new String[]{id, e.path("title").asText(null)});
                }
            } catch (Exception ignored) {
                // 配置读不出 = 没有图鉴
            }
        }
        return out;
    }

    Map<String, Object> endingGallery(Long memberId, CmsTopic topic, TopicRouteSession session, Date now) {
        if (routeSessions == null) return null;
        List<String[]> catalogRows = endingCatalog(topic, session);
        if (catalogRows.size() < 2) return null; // 只有一个结局没有可收集的
        Set<String> achieved = new HashSet<>();
        for (String raw : routeSessions.selectEndingResults(memberId, topic.getId())) {
            try {
                String id = JSON.readTree(raw).path("endingId").asText("");
                if (!id.isEmpty()) achieved.add(id);
            } catch (Exception ignored) {
                // 跳过坏行
            }
        }
        // 没有玩法配置的路线不存终态结局(themeRuntime.result),结局页是现算的:本人已通关的局按同一套取法补上,否则刚看完结局仍显示 0/N。
        if (journeyStories != null) for (TopicRouteSession run : routeSessions.selectHistoryPage(memberId, topic.getId(), null, GALLERY_OWN_RUNS)) {
            try {
                String code = journeyStories.endingCode(topic, run);
                if (code != null) achieved.add(code);
            } catch (RuntimeException ignored) {
                // 跳过坏行
            }
        }
        Shares shares = shares(topic.getId(), now);
        boolean showShare = shares != null && shares.sample() >= GALLERY_MIN_SAMPLE;
        List<Map<String, Object>> items = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        int got = 0;
        for (String[] row : catalogRows) {
            if (!seen.add(row[0])) continue;
            boolean on = achieved.contains(row[0]);
            if (on) got++;
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", row[0]);
            item.put("achieved", on);
            // 未达成只给剪影:不下发标题,防剧透
            item.put("title", on ? row[1] : null);
            if (showShare) {
                int players = shares.players().getOrDefault(row[0], 0);
                item.put("sharePercent", Math.round(players * 100f / shares.sample()));
            }
            items.add(item);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("items", items);
        out.put("achieved", got);
        out.put("total", items.size());
        out.put("sampleShown", showShare);
        out.put("minSample", GALLERY_MIN_SAMPLE);
        return out;
    }

    private Shares shares(Long topicId, Date now) {
        long at = now == null ? System.currentTimeMillis() : now.getTime();
        Shares cached = shareCache.get(topicId);
        if (cached != null && at - cached.at() < SHARE_CACHE_MILLIS) return cached;
        int sample = routeSessions.countEndingPlayers(topicId);
        Map<String, Integer> players = new HashMap<>();
        List<Map<String, Object>> rows = routeSessions.selectEndingShares(topicId);
        if (rows != null) for (Map<String, Object> row : rows) {
            Object id = row.get("endingId"), n = row.get("players");
            if (id != null && n instanceof Number) players.put(String.valueOf(id), ((Number) n).intValue());
        }
        Shares fresh = new Shares(sample, players, at);
        shareCache.put(topicId, fresh);
        return fresh;
    }

    // ------------------------------------------------------------------ 下一条路线

    Map<String, Object> nextRoute(Long memberId, CmsTopic topic, Date now) {
        if (catalog == null || StringUtils.isBlank(topic.getCityCode())) return null;
        PublicCatalogQuery query = new PublicCatalogQuery();
        query.setCityCode(topic.getCityCode().trim());
        List<PublicContentCatalogItemVO> rows = catalog.list(query);
        if (rows == null || rows.isEmpty()) return null;
        Set<Long> finished = new HashSet<>();
        if (playerBadgeMapper != null) {
            List<PlayerBadge> badges = playerBadgeMapper.selectListByMember(memberId);
            if (badges != null) for (PlayerBadge b : badges) {
                if (b != null && b.getBadgeCode() != null && b.getBadgeCode().startsWith("TOPIC_FINISH_")) {
                    try { finished.add(Long.valueOf(b.getBadgeCode().substring("TOPIC_FINISH_".length()))); }
                    catch (NumberFormatException ignored) { /* 非数字码不参与 */ }
                }
            }
        }
        for (PublicContentCatalogItemVO row : rows) {
            Long id = row == null ? null : row.getId();
            if (id == null || id.equals(topic.getId()) || SecondRouteOffer.isCarol(id) || finished.contains(id)) continue;
            if (!"ON_SALE".equals(row.getSaleState()) || !"SELF_PLAY_PASS".equals(row.getPriceUnit())) continue;
            BigDecimal price = row.getPriceFrom();
            if (price == null || price.signum() <= 0) continue;
            if (completionFacts != null && completionFacts.hasSelfPlayRegistration(memberId, id)) continue; // 已拥有
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("topicId", id);
            out.put("title", row.getName());
            out.put("cover", StringUtils.isBlank(row.getImgUrl()) ? null : row.getImgUrl().split("[,;]")[0]);
            out.put("meta", row.getSubtitle());
            out.put("price", price);
            SecondRouteOffer.Offer offer = secondRouteOffer == null ? null : secondRouteOffer.resolve(memberId, id, now);
            if (offer != null) {
                Map<String, Object> o = new LinkedHashMap<>();
                o.put("percentOff", offer.percentOff());
                o.put("price", offer.apply(price));
                o.put("expiresAt", offer.expiresAt());
                // D9:iOS 小程序与原价单同一条支付路;折后价在 iOS 付不了时为 false,小程序 iOS 端不展示优惠。
                o.put("iosPayable", secondRouteOffer.payableOnIos(id, offer.apply(price)));
                out.put("offer", o);
            }
            return out;
        }
        return null;
    }
}
