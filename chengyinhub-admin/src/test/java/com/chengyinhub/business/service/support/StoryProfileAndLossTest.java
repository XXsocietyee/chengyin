package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.JourneyRules;
import com.chengyinhub.business.domain.dto.ChapterDTO;
import com.chengyinhub.business.domain.dto.TopicUpdateDTO;
import com.chengyinhub.business.util.JourneyReviewTexts;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class StoryProfileAndLossTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String RULES = """
            {"schemaVersion":1,"diceRun":{"enabled":true,"afterStop":1,"lostLines":[" 甲 ","乙"],
             "loseGive":{"mid":{"id":"g1","name":"物","img":"media-asset:12"}}}}
            """;

    @Test
    void profileBindsNewChaptersAndFollowsOwnedIdsOnRebuild() throws Exception {
        TopicUpdateDTO form = JSON.readValue("""
                {"castConfig":{"enabled":true,"cast":[{"id":"c_abcdef","name":"甲","color":"#E8604C",
                 "gender":"女","identity":" 职业 ","clues":[{"text":"公开"},{"text":"后续","intro":true,"chapterNo":2}]}]}}
                """, TopicUpdateDTO.class);
        JsonNode raw = form.getCastConfig();
        assertEquals(3, JourneyReviewTexts.collectCast(JSON.getNodeFactory().textNode(raw.toString())).size());
        String draft = CastConfigSupport.normalize(raw);
        assertEquals(draft, CastConfigSupport.normalize(JSON.getNodeFactory().textNode(draft)));
        ChapterDTO opening = new ChapterDTO();
        opening.setOpening(true);
        List<ChapterDTO> chapters = List.of(opening, new ChapterDTO(), new ChapterDTO());
        String saved = CastConfigSupport.bindClueChapters(draft, chapters, ids(Map.of()));
        JsonNode cfg = CastConfigSupport.parse(saved);
        assertEquals(13, cfg.at("/cast/0/clues/1/chapterId").asInt());
        assertFalse(saved.contains("chapterNo"));
        assertThrows(ServiceException.class, () -> CastConfigSupport.checkClueChapters(cfg, Set.of(12L)));
        CastConfigSupport.checkClueChapters(cfg, Set.of(13L));
        assertThrows(ServiceException.class, () -> CastConfigSupport.bindClueChapters(saved, chapters, ids(Map.of())));
        JsonNode rebuilt = CastConfigSupport.parse(CastConfigSupport.bindClueChapters(saved, chapters, ids(Map.of(13L, 12L))));
        JsonNode locked = CastConfigSupport.playerView(rebuilt, Set.of(13L));
        assertFalse(locked.toString().contains("后续"));
        assertEquals(1, locked.at("/cast/0/lockedCount").asInt());
        JsonNode open = CastConfigSupport.playerView(rebuilt, Set.of(12L)).at("/cast/0");
        assertEquals("女", open.path("gender").asText());
        assertEquals("职业", open.path("identity").asText());
        assertEquals("后续", open.at("/clues/1/text").asText());
        ObjectNode intro = (ObjectNode) raw.at("/cast/0/clues/1");
        intro.put("text", "字".repeat(120));
        assertNotNull(CastConfigSupport.normalize(raw));
        intro.put("text", "字".repeat(121));
        assertThrows(ServiceException.class, () -> CastConfigSupport.normalize(raw));
        intro.put("text", "甲").put("chapterId", 13);
        assertThrows(ServiceException.class, () -> CastConfigSupport.normalize(raw));
        intro.remove("chapterId");
        ((ObjectNode) raw.at("/cast/0")).put("gender", "x");
        assertThrows(ServiceException.class, () -> CastConfigSupport.normalize(raw));
    }

    private TopicAuthoredGraphIds ids(Map<Long, Long> old) {
        return new TopicAuthoredGraphIds(null, List.of(), Map.of(), Map.of(), Map.of(), Set.of(), old, List.of(11L, 12L, 13L));
    }

    @Test
    void onlyConfirmedLossCanBeCollectedOnce() throws Exception {
        JourneyRulesValidator validator = new JourneyRulesValidator();
        String draft = validator.validateAndNormalize(RULES, false);
        String saved = validator.validateAndNormalize(draft, true);
        assertEquals(draft, saved);
        assertFalse(JourneyInitialState.publicRules(saved).contains("甲"));
        assertThrows(ServiceException.class, () -> DiceRunRules.checkGiftMedia(saved, img -> { throw new ServiceException("拒绝"); }));
        ObjectNode snapshot = JSON.createObjectNode();
        snapshot.set("journeyRules", JSON.valueToTree(JourneyRules.parse(saved)));
        DiceRunRules rules = DiceRunRules.frozen(snapshot);
        DiceRunEngine.Road road = new DiceRunEngine.Road(2, 2, false);
        ObjectNode run = DiceRunEngine.state(null);
        DiceRunEngine.start(rules, run, "peng", () -> 12);
        DiceRunEngine.points(rules, run, 3, 8, 1);
        DiceRunEngine.stop(rules, run, road, 1, "story", false, false);
        ObjectNode win = run.deepCopy();
        DiceRunEngine.roll(rules, win, road, "mid", () -> 20);
        DiceRunExtras.lose(rules, win, run);
        assertFalse(view(rules, win, road).toString().contains("g1"));
        assertFalse(view(rules, win, road).has("lostLines"));

        DiceRunEngine.roll(rules, run, road, "mid", () -> 4);
        ObjectNode take = JSON.createObjectNode().put("from", "mid").put("do", "take").put("stop", 1);
        assertFalse(view(rules, run, road).has("lostLines"));
        assertThrows(DiceRunEngine.Refusal.class, () -> DiceRunExtras.apply(rules, run, "item", take, null));
        ObjectNode before = run.deepCopy();
        DiceRunEngine.accept(rules, run, "mid");
        DiceRunExtras.lose(rules, run, before);
        JsonNode pending = view(rules, run, road);
        assertEquals("甲", pending.at("/lostLines/0").asText());
        assertEquals("g1", pending.at("/lostItem/id").asText());
        assertFalse(pending.get("lostSceneSeen").asBoolean());
        assertTrue(pending.get("items").isEmpty());
        assertThrows(DiceRunEngine.Refusal.class, () -> DiceRunExtras.apply(rules, run, "item", take.deepCopy().put("stop", 2), null));
        ObjectNode resumed = (ObjectNode) JSON.readTree(run.toString());
        assertTrue(DiceRunExtras.apply(rules, resumed, "item", take, null));
        assertFalse(DiceRunExtras.apply(rules, resumed, "item", take, null));
        assertTrue(view(rules, resumed, road).get("lostSceneSeen").asBoolean());
        assertEquals(1, resumed.path("items").size());
        assertEquals("bag", resumed.at("/items/0/in").asText());
    }

    private JsonNode view(DiceRunRules rules, ObjectNode run, DiceRunEngine.Road road) {
        return DiceRunView.full(rules, JSON.createObjectNode(), null, run, road, null, null);
    }
}
