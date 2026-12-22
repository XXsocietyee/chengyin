package com.chengyinhub.web.service.play;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** r17-L10 #15:companionLine 有 Cast 时读 journey_story_json.lines[castId][slot],否则回落 npc_line_cache(null)。 */
class CompanionCastLineTest {
    private static final String CAST = "{\"enabled\":true,\"cast\":[{\"id\":\"c_aaa111\",\"name\":\"沈青\",\"color\":\"#3D8BFD\"},"
            + "{\"id\":\"c_bbb222\",\"name\":\"老周\",\"color\":\"#E8604C\"}]}";
    private static final String STORY = "{\"schemaVersion\":1,\"lines\":{\"c_bbb222\":{\"near\":[{\"text\":\"快到了\",\"audioUrl\":\"https://x.test/v.mp3\",\"as\":\"call\",\"ai\":true}],"
            + "\"trust\":\"我记住了\"},\"c_aaa111\":{\"trust\":\"嗯\"},\"c_gone99\":{\"dwell\":\"删掉的角色\"}}}";

    @Test
    void firstCastInPlaybillOrderWithThatSlot() {
        Map<String, Object> m = PlayPlayerQueryApplication.castLine(CAST, STORY, "near", null);
        assertEquals("快到了", m.get("line")); assertEquals("c_bbb222", m.get("castId")); assertEquals("老周", m.get("speaker"));
        assertEquals("https://x.test/v.mp3", m.get("audioUrl")); assertEquals("call", m.get("as")); assertEquals(Boolean.TRUE, m.get("ai"));
        assertEquals("嗯", PlayPlayerQueryApplication.castLine(CAST, STORY, "trust", null).get("line"), "人物表顺序:沈青在前");
    }

    @Test
    void preferredCastWinsForTrust() {
        assertEquals("我记住了", PlayPlayerQueryApplication.castLine(CAST, STORY, "trust", "c_bbb222").get("line"));
    }

    @Test
    void fallsBackWhenCastOffDeletedOrUnwritten() {
        assertNull(PlayPlayerQueryApplication.castLine(null, STORY, "near", null));
        assertNull(PlayPlayerQueryApplication.castLine(CAST.replace("true", "false"), STORY, "near", null));
        assertNull(PlayPlayerQueryApplication.castLine(CAST, STORY, "dwell", null), "角色已删:不出名字也不出台词");
        assertNull(PlayPlayerQueryApplication.castLine(CAST, STORY, "explore_first", null));
        assertNull(PlayPlayerQueryApplication.castLine(CAST, "not json", "near", null));
        assertTrue(PlayPlayerQueryApplication.castLine(CAST, STORY, "near", "c_gone99").containsKey("castId"));
    }
}
