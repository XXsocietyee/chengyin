package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** L13:kits.json 是唯一清单,服务端两张表与它漂移就红(客户端两端各有同名漂移测试)。 */
class KitManifestDriftTest {

    @Test
    void mainGameplaysMatchManifest() {
        assertEquals(new LinkedHashSet<>(GameplayOutcomeRules.MAIN_GAMEPLAYS), KitManifest.mainGameplays(),
                "MAIN_GAMEPLAYS 与 gameplay/kits.json 的 mainGameplay 不一致:两处要一起改");
    }

    @Test
    void supportMatrixRowsMatchManifest() {
        JsonNode view = GameplaySupportMatrix.view();
        Map<String, String> sections = new LinkedHashMap<>();
        for (String group : new String[] { "types", "addons" }) {
            for (JsonNode row : view.path(group)) sections.put(row.path("key").asText(), row.path("section").asText());
        }
        assertEquals(sections.keySet(), KitManifest.matrixKeys(), "GameplaySupportMatrix 行与 kits.json 的 matrix 不一致");
        for (JsonNode kit : KitManifest.kits()) {
            for (JsonNode key : kit.path("matrix")) {
                String section = sections.get(key.asText());
                // bingo 的能力行 section 为空串(进度呈现,不按段扫描)
                if (!"bingo".equals(key.asText())) {
                    assertEquals(kit.path("key").asText(), section, "能力行 " + key.asText() + " 的 section 与清单 key 不一致");
                }
            }
        }
    }

    @Test
    void manifestRowsAreWellFormed() {
        Set<String> kinds = new LinkedHashSet<>();
        for (JsonNode kind : KitManifest.root().path("kinds")) kinds.add(kind.asText());
        Set<String> keys = new LinkedHashSet<>();
        Set<String> clientTypes = new LinkedHashSet<>();
        for (JsonNode kit : KitManifest.kits()) {
            String key = kit.path("key").asText();
            assertTrue(keys.add(key), "kit key 重复:" + key);
            if (!kit.path("clientType").isNull()) {
                assertTrue(clientTypes.add(kit.path("clientType").asText()), "clientType 重复:" + key);
                assertTrue(kinds.contains(kit.path("kind").asText()), "kind 未登记:" + key);
            }
            assertTrue(Set.of("kit", "addon", "presentation").contains(kit.path("role").asText()), "role 不合法:" + key);
        }
        for (String presentation : new String[] { "accusation" }) {
            assertTrue(GameplaySupportMatrix.presentation(presentation), "呈现段登记与清单 role 不一致:" + presentation);
        }
    }
}
