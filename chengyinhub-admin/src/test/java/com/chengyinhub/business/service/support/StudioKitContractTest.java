package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class StudioKitContractTest {
    record Vector(String kind, String a, String b, List<String> cards, int number,
                  List<String> pass, List<String> fail, String extra) {}

    @Test void sharedMobileAnswersMatchTheTrustedProjection() throws Exception {
        var json = new ObjectMapper();
        var now = Instant.parse("2026-12-20T03:00:00Z");
        var source = getClass().getResourceAsStream("/fixtures/studio-kit-vectors.json");
        assertNotNull(source);
        Vector[] rows;
        try (source) { rows = json.readValue(source, Vector[].class); }
        assertEquals(42, rows.length);
        assertEquals(StudioKitRules.kinds(), Arrays.stream(rows).map(Vector::kind).collect(Collectors.toSet()));
        var document = json.createObjectNode().put("format", "chein.studio/1");
        var scenes = document.putObject("story").put("title", "雾城美术馆").put("style", "paper").putArray("scenes");
        for (Vector v : rows) {
            var board = new StudioKitRules.Board(v.kind(), v.cards(), "观察", v.number(), UUID.randomUUID());
            assertTrue(StudioKitRules.accepts(board, v.a(), v.b(), v.pass(), now), v.kind());
            assertFalse(StudioKitRules.accepts(board, v.a(), v.b(), v.fail(), now), v.kind());
            assertEquals(v.extra(), StudioKitRules.consequence(board, v.b(), v.pass()), v.kind());
            scenes.addObject().put("id", UUID.randomUUID().toString()).put("game", "kit").put("items", v.kind())
                    .put("clueA", v.a()).put("clueB", v.b()).put("route", "both")
                    .put("prompt", "观察").put("payoff", "得到展签").put("hint", "");
        }
        var preview = new StudioPreviewService().inspect(json.writeValueAsBytes(document));
        assertTrue(preview.playable(), () -> preview.issues().toString());
        assertEquals(42, preview.requiredGames().size());
        assertTrue(preview.requiredGames().stream().allMatch(k -> k.key().startsWith("kit.") && k.version() == 1));
        assertEquals(58, StudioCapability.catalog().size());
        assertFalse(StudioCapability.supports("kit.unknown"));
    }
}
