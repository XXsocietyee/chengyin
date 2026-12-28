package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.dto.ChapterBlockDTO;
import com.chengyinhub.business.domain.dto.ChapterDTO;
import com.chengyinhub.business.exception.ChapterFlowValidationException;
import com.chengyinhub.business.util.ChapterBlockReadSupport;
import com.chengyinhub.business.util.JourneyReviewTexts;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class ChapterStoryPickupTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private ChapterDTO chapter() throws Exception {
        return JSON.readValue("""
                {"schemaVersion":1,"blocks":[
                  {"type":"text","key":"t1","content":"甲"},
                  {"type":"text","key":"t2","content":"乙","when":{"op":"HAS_TAG","value":"tag.t"}},
                  {"type":"storyPickup","key":"p1","storyPickup":true,
                   "item":{"id":"i_1","name":"物","img":"media-asset:1"}}]}
                """, ChapterDTO.class);
    }

    private ChapterFlowCompiler.CompiledChapter compile(ChapterDTO chapter) {
        return ChapterFlowCompiler.compileChapterFlow(List.of(chapter)).getChapters().get(0);
    }

    @Test
    void roundTripPreservesKeysAndRequiresVisibleParagraph() throws Exception {
        ChapterDTO chapter = chapter();
        var compiled = compile(chapter);
        assertEquals("甲", compiled.getDescription());
        String stored = compiled.materializeBlocks(List.of());
        CmsTopicChapter row = new CmsTopicChapter();
        row.setBlocksJson(stored);
        List<Object> blocks = ChapterBlockReadSupport.resolve(row, List.of());
        JsonNode marker = JSON.valueToTree(blocks.get(2));
        assertEquals("storyPickup", marker.path("type").asText());
        assertEquals("p1", marker.path("key").asText());
        assertTrue(marker.path("storyPickup").booleanValue());
        assertEquals(chapter.getBlocks().get(2).getItem(), marker.path("item"));
        assertEquals(1, ChapterBlockReadSupport.projectForPlayer(blocks, Set.of()).size());
        assertEquals(blocks, ChapterBlockReadSupport.projectForPlayer(blocks, Set.of(), Set.of("tag.t")));
        chapter.getBlocks().set(2, JSON.treeToValue(marker, ChapterBlockDTO.class));
        assertEquals(stored, compile(chapter).materializeBlocks(List.of()));
        assertTrue(JourneyReviewTexts.collectChapterNarrativeBlocks(List.of(chapter)).stream()
                .anyMatch(e -> "物".equals(e.getText())));
        assertTrue(JourneyReviewTexts.collectChapterBlocks(stored, 1).stream()
                .anyMatch(e -> "物".equals(e.getText())));
    }

    @Test
    void rejectsOrphansDuplicatesAndItemEffects() throws Exception {
        ChapterDTO chapter = chapter();
        ChapterBlockDTO marker = chapter.getBlocks().get(2);
        chapter.setBlocks(List.of(marker));
        assertThrows(ChapterFlowValidationException.class, () -> compile(chapter));
        assertThrows(ChapterFlowValidationException.class, () ->
                ChapterFlowCompiler.compileChapterFlow(List.of(chapter(), chapter())));
        for (String field : List.of("stat", "quantity", "from", "grant", "in")) {
            ChapterDTO invalid = chapter();
            ((ObjectNode) invalid.getBlocks().get(2).getItem()).put(field, 1);
            assertThrows(ChapterFlowValidationException.class, () -> compile(invalid));
        }
        ChapterDTO forged = chapter();
        forged.getBlocks().get(2).setStoryPickup(JSON.getNodeFactory().textNode("true"));
        assertThrows(ChapterFlowValidationException.class, () -> compile(forged));
        ChapterDTO embedded = chapter();
        embedded.getBlocks().get(0).setItem(marker.getItem());
        assertThrows(ChapterFlowValidationException.class, () -> compile(embedded));
        ChapterDTO invalid = chapter();
        ObjectNode item = (ObjectNode) invalid.getBlocks().get(2).getItem();
        item.put("img", "/../x");
        assertThrows(ChapterFlowValidationException.class, () -> compile(invalid));
        item.remove("img");
        assertFalse(JSON.readTree(compile(invalid).materializeBlocks(List.of())).at("/2/item").has("img"));
        item.put("id", "");
        assertThrows(ChapterFlowValidationException.class, () -> compile(invalid));
    }

    @Test
    void catalogIdentityAndDiceGiftsAreSeparate() throws Exception {
        List<ChapterDTO> chapters = List.of(chapter());
        ObjectNode theme = JSON.createObjectNode();
        ObjectNode entry = theme.putArray("items").addObject().put("id", "i_1")
                .put("kind", "ITEM").put("name", "物").put("image", "media-asset:1");
        ChapterFlowCompiler.checkPickupRefs(chapters, theme, null);
        entry.put("kind", "MEDAL");
        assertThrows(ChapterFlowValidationException.class, () -> ChapterFlowCompiler.checkPickupRefs(chapters, theme, null));
        entry.put("kind", "ITEM").put("name", "异");
        assertThrows(ChapterFlowValidationException.class, () -> ChapterFlowCompiler.checkPickupRefs(chapters, theme, null));
        ObjectNode dice = JSON.createObjectNode();
        dice.putObject("loseGive").putObject("mid").put("id", "i_1");
        assertThrows(ChapterFlowValidationException.class, () -> ChapterFlowCompiler.checkPickupRefs(chapters, null, dice));
    }
}
