package com.chengyinhub.business.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** r17 #9:指认机会固定 1–2 次(没写按 2),只对带计分版本号的快照(R3A);老快照与普通问答保持作者原值。 */
class AccusationTriesPolicyTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private static JsonNode config(String qa, boolean accusation) throws Exception {
        String acc = accusation ? ",\"accusation\":{\"enabled\":true,\"suspects\":[{\"id\":\"a\"},{\"id\":\"b\"}]}" : "";
        return JSON.readTree("{\"answerScoringVersion\":1,\"qa\":" + qa + acc + "}");
    }

    @Test
    void accusationTriesAreOneOrTwo() throws Exception {
        String unlimited = "{\"enabled\":true,\"mode\":\"PICK\",\"maxTries\":0}";
        JsonNode accusation = config(unlimited, true);
        assertEquals(2, AdvancedActionJudgement.qaAllowedTries(accusation, accusation.path("qa")));
        JsonNode one = config("{\"enabled\":true,\"mode\":\"PICK\",\"maxTries\":1}", true);
        assertEquals(1, AdvancedActionJudgement.qaAllowedTries(one, one.path("qa")));
        JsonNode many = config("{\"enabled\":true,\"mode\":\"PICK\",\"maxTries\":5}", true);
        assertEquals(2, AdvancedActionJudgement.qaAllowedTries(many, many.path("qa")));
    }

    @Test
    void snapshotsFromBeforeTheReleaseStayAsAuthored() throws Exception {
        for (int written : new int[] {0, 1, 5}) {
            com.fasterxml.jackson.databind.node.ObjectNode old = (com.fasterxml.jackson.databind.node.ObjectNode)
                    config("{\"enabled\":true,\"mode\":\"PICK\",\"maxTries\":" + written + "}", true);
            old.remove("answerScoringVersion");
            assertEquals(written, AdvancedActionJudgement.qaAllowedTries(old, old.path("qa")));
        }
    }

    /** 发布闸与判题同一口径:指认可写 0 / 1 / 2;普通问答仍必须免费重答。 */
    @Test
    void publicationGateAcceptsExactlyWhatTheJudgeWillHonour() throws Exception {
        TopicRoutePublicationCompiler compiler = new TopicRoutePublicationCompiler(
                null, null, null, null, java.time.Clock.systemUTC(), JSON, null, null);
        for (int written = 0; written <= 5; written++) {
            String qa = "{\"enabled\":true,\"mode\":\"PICK\",\"maxTries\":" + written + "}";
            JsonNode accusation = config(qa, true), plain = config(qa, false);
            boolean honoured = written == 0 || AdvancedActionJudgement.qaAllowedTries(accusation, accusation.path("qa")) == written;
            assertEquals(honoured, publishes(compiler, accusation), "指认 maxTries=" + written);
            assertEquals(written == 0, publishes(compiler, plain), "普通问答 maxTries=" + written);
        }
    }

    private static boolean publishes(TopicRoutePublicationCompiler compiler, JsonNode config) {
        try {
            org.springframework.test.util.ReflectionTestUtils.invokeMethod(compiler, "validateObjectiveGroup", config);
            return true;
        } catch (RuntimeException refused) {
            return false;
        }
    }

    @Test
    void ordinaryQaKeepsAuthorValue() throws Exception {
        JsonNode plain = config("{\"enabled\":true,\"mode\":\"PICK\",\"maxTries\":0}", false);
        assertEquals(0, AdvancedActionJudgement.qaAllowedTries(plain, plain.path("qa")));
        JsonNode type = config("{\"enabled\":true,\"mode\":\"TYPE\",\"maxTries\":4}", true);
        assertEquals(4, AdvancedActionJudgement.qaAllowedTries(type, type.path("qa")));
    }
}
