package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import static org.junit.jupiter.api.Assertions.*;

class StudioAuthorSchemaTest {
    private static final ObjectMapper JSON = new ObjectMapper().enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS);
    private static final Set<String> REQUIRED = Set.of("id", "game", "prompt", "items", "payoff", "route", "hint", "clueA", "clueB");

    private static Set<String> keys(JsonNode node) {
        var result = new HashSet<String>();
        node.fieldNames().forEachRemaining(result::add);
        return result;
    }

    private static Set<String> strings(JsonNode array) {
        assertTrue(array.isArray());
        var result = new HashSet<String>();
        for (JsonNode v : array) assertTrue(v.isTextual() && result.add(v.textValue()));
        return result;
    }

    private static void closed(JsonNode node, Set<String> required, Set<String> allowed) {
        assertEquals("object", node.path("type").asText());
        assertEquals(JSON.getNodeFactory().booleanNode(false), node.path("additionalProperties"));
        assertEquals(required, strings(node.path("required")));
        assertEquals(allowed, keys(node.path("properties")));
    }

    private static JsonNode rule(JsonNode scene, String game, String items) {
        for (var rule : scene.path("allOf")) {
            var condition = rule.at("/if/properties");
            var gameTest = condition.path("game");
            if (!game.equals(gameTest.path("const").textValue()) &&
                    !(gameTest.has("enum") && strings(gameTest.get("enum")).contains(game))) continue;
            if (items == null ? !condition.has("items") : items.equals(condition.at("/items/const").textValue())) return rule;
        }
        throw new AssertionError(game + "/" + items);
    }

    private static Pattern pattern(JsonNode node) {
        assertTrue(node.path("pattern").isTextual());
        return Pattern.compile(node.get("pattern").textValue());
    }

    @Test void exportsBothClosedFormatsWithExactlyTheCurrentAuthorCatalog() throws Exception {
        assertThrows(IllegalArgumentException.class, () -> StudioAuthorSchema.document(0));
        assertThrows(IllegalArgumentException.class, () -> StudioAuthorSchema.document(3));
        for (int version : List.of(1, 2)) {
            var bytes = JSON.writeValueAsBytes(StudioAuthorSchema.document(version));
            assertArrayEquals(bytes, JSON.writeValueAsBytes(StudioAuthorSchema.document(version)));
            var schema = JSON.readTree(bytes);
            assertEquals("https://json-schema.org/draft/2020-12/schema", schema.path("$schema").asText());
            assertEquals("urn:chein:studio:" + version, schema.path("$id").asText());
            assertEquals("chein.studio/" + version, schema.at("/properties/format/const").asText());
            assertEquals(512 * 1024, schema.path("x-chein-maxBytes").intValue());
            assertTrue(schema.path("$comment").asText().contains("/api/studio/preview"));
            var catalog = schema.path("x-chein-capabilities");
            assertEquals(59, strings(catalog).size());
            assertEquals(JSON.valueToTree(StudioCapability.catalog().stream().map(StudioCapability::key).toList()), catalog);
            closed(schema, Set.of("format", "story"), Set.of("format", "story"));
            var story = schema.at("/properties/story");
            var storyKeys = Set.of("title", "style", "scenes");
            closed(story, storyKeys, storyKeys);
            assertEquals(96, story.at("/properties/title/maxLength").intValue());
            assertEquals(Set.of("paper", "cyber", "stardust", "survival"), strings(story.at("/properties/style/enum")));
            var array = story.at("/properties/scenes");
            assertEquals(1, array.path("minItems").intValue());
            assertEquals(128, array.path("maxItems").intValue());
            assertEquals("#/$defs/scene", array.at("/items/$ref").asText());
            var scene = schema.at("/$defs/scene");
            var members = new HashSet<>(REQUIRED);
            if (version == 2) members.add("echo");
            closed(scene, REQUIRED, members);
            assertEquals(Set.of("both", "first", "second"), strings(scene.at("/properties/route/enum")));
            assertEquals(Set.of("quiz", "order", "find", "scratch", "fork", "shake", "partners", "field", "kit"),
                    strings(scene.at("/properties/game/enum")));
            assertEquals(Set.of("site", "director", "sound", "beacon", "dial", "walk", "filter", "tape", "clip", "duet"),
                    strings(schema.at("/$defs/field/enum")));
            assertEquals(42, StudioKitRules.kinds().size());
            assertEquals(StudioKitRules.kinds(), strings(schema.at("/$defs/kit/enum")));
            for (String kind : List.of("field", "kit")) {
                assertEquals("#/$defs/" + kind, rule(scene, kind, null).at("/then/properties/items/$ref").asText());
            }
            if (version == 1) {
                assertFalse(array.has("contains"));
                assertFalse(schema.path("$defs").has("echo"));
            } else {
                assertEquals(1, array.path("minContains").intValue());
                assertEquals(Set.of("echo"), strings(array.at("/contains/required")));
                assertEquals("#/$defs/echo", scene.at("/properties/echo/$ref").asText());
                var dependency = scene.at("/dependentSchemas/echo/properties");
                assertEquals("both", dependency.at("/route/const").asText());
                assertEquals("fork", dependency.at("/game/not/const").asText());
                var echo = schema.at("/$defs/echo");
                var fields = Set.of("source", "first", "second");
                closed(echo, fields, fields);
                assertEquals(scene.at("/properties/id"), echo.at("/properties/source"));
                assertEquals(300, echo.at("/properties/first/maxLength").intValue());
                assertEquals(echo.at("/properties/first"), echo.at("/properties/second"));
                assertTrue(pattern(echo.at("/properties/first/not")).matcher("上行\n下行").find());
            }
            Files.createDirectories(Path.of("target"));
            Files.write(Path.of("target", "studio-author-v" + version + ".schema.json"), bytes);
        }
    }

    @Test void rulesSeparateOrdinaryTextFromPrivateClipDataAndCountNonblankChoices() {
        JsonNode schema = JSON.valueToTree(StudioAuthorSchema.document(2));
        var scene = schema.at("/$defs/scene");
        var clip = rule(scene, "field", "clip");
        var keyRule = pattern(clip.at("/then/properties/clueA"));
        var protectedText = pattern(clip.at("/else/properties/clueA/not"));
        String receipt = "bc".repeat(32);
        for (String key : List.of("audio:1:0:" + receipt, "video:" + Long.MAX_VALUE + ":" + Long.MAX_VALUE + ":" + receipt)) {
            assertTrue(keyRule.matcher(key).find());
            assertTrue(protectedText.matcher("提示" + key).find());
            assertTrue(pattern(scene.at("/properties/clueB/not")).matcher(key).find());
        }
        for (String invalid : List.of("audio:0:0:", "video:01:1:", "audio:1:01:", "VIDEO:1:0:", "image:1:0:")) {
            assertFalse(keyRule.matcher(invalid + receipt).find());
        }
        assertFalse(keyRule.matcher("video:1:0:" + receipt + "\n").find());
        assertEquals(1, clip.at("/then/properties/clueB/minLength").intValue());
        assertEquals("both", rule(scene, "fork", null).at("/then/properties/route/const").asText());
        for (String game : List.of("quiz", "order", "find", "partners", "fork")) {
            var pattern = pattern(rule(scene, game, null).at("/then/properties/items"));
            for (String input : List.of("", "甲", "甲\n　\r\n", "甲\n乙", "甲\n乙\n丙", "\n甲\r\n　\n乙\u2028",
                    "一\n二\n三\n四\n五\n六\n七\n八", "一\n二\n三\n四\n五\n六\n七\n八\n九")) {
                int count = StudioPreviewService.lines(input).size();
                assertEquals(count >= 2 && count <= ("fork".equals(game) ? 2 : 8), pattern.matcher(input).find());
            }
        }
    }

    @Test void sharedManuscriptsMatchTheirDeclaredFormatAndBackendSemantics() throws Exception {
        var originals = Map.of("kite.json", 2, "lowtide.json", 1, "shadowstage.json", 1, "wintergarden.json", 1);
        var names = new HashSet<String>();
        var files = new PathMatchingResourcePatternResolver().getResources("classpath:/fixtures/studio24/*.json");
        for (var file : files) {
            String name = file.getFilename();
            assertNotNull(name);
            assertTrue(names.add(name), name);
            try (var stream = file.getInputStream()) {
                assertNotNull(stream);
                byte[] data = stream.readAllBytes();
                var result = new StudioPreviewService().inspect(data);
                assertTrue(result.playable(), name);
                var doc = JSON.readTree(data);
                var scenes = doc.at("/story/scenes");
                assertEquals(24, scenes.size());
                int version = 1;
                for (var row : scenes) if (row.has("echo")) version = 2;
                if (originals.containsKey(name)) assertEquals(originals.get(name).intValue(), version, name);
                JsonNode schema = JSON.valueToTree(StudioAuthorSchema.document(version));
                assertEquals(schema.at("/properties/format/const"), doc.path("format"));
                var scene = schema.at("/$defs/scene");
                var catalog = strings(schema.path("x-chein-capabilities"));
                for (var row : scenes) {
                    assertTrue(keys(row).containsAll(strings(scene.path("required"))));
                    assertTrue(keys(scene.path("properties")).containsAll(keys(row)));
                    assertTrue(pattern(scene.at("/properties/id")).matcher(row.get("id").textValue()).find());
                    assertTrue(catalog.contains(StudioComplexity.type(row)));
                }
                assertEquals(4, result.paths().size(), name);
                assertEquals(4, result.complexity().paths().size(), name);
                for (String first : List.of("first", "second")) {
                    for (String second : List.of("first", "second")) {
                        checkPath(scenes, result, first, second);
                    }
                }
            }
        }
        assertTrue(names.containsAll(originals.keySet()));
    }

    private static void checkPath(JsonNode scenes, StudioPreviewService.Report result, String first, String second) {
        var expected = new ArrayList<Integer>();
        int forks = 0, partners = 0, duets = 0;
        for (int i = 0; i < scenes.size(); i++) {
            var row = scenes.get(i);
            String route = row.required("route").textValue();
            if (!"both".equals(route)) {
                assertTrue(forks > 0);
                if (!route.equals(forks == 1 ? first : second)) continue;
            }
            expected.add(i + 1);
            String game = row.required("game").textValue();
            if ("fork".equals(game)) forks++;
            if ("partners".equals(game)) partners++;
            if ("field".equals(game) && "duet".equals(row.get("items").textValue())) duets++;
        }
        assertEquals(2, forks);
        assertEquals(2, partners);
        assertEquals(20, expected.size());
        String key = first + "/" + second;
        assertTrue(result.paths().contains(new StudioPreviewService.Path(key, expected)), key);
        var path = result.complexity().paths().stream().filter(p -> key.equals(p.route())).findFirst().orElseThrow();
        assertEquals(expected.size(), path.scenes());
        assertEquals(partners + duets, path.partners());
        assertEquals(partners, path.interactions().getOrDefault("partners", 0).intValue());
        assertEquals(duets, path.interactions().getOrDefault("field.duet", 0).intValue());
    }
}
