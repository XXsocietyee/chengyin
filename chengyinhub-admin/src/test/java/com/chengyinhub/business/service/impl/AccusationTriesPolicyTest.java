package com.chengyinhub.business.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** r17 #9:指认机会固定 1–2 次(没写按 2),普通问答保持作者原值。 */
class AccusationTriesPolicyTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private static JsonNode config(String qa, boolean accusation) throws Exception {
        String acc = accusation ? ",\"accusation\":{\"enabled\":true,\"suspects\":[{\"id\":\"a\"},{\"id\":\"b\"}]}" : "";
        return JSON.readTree("{\"qa\":" + qa + acc + "}");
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
    void ordinaryQaKeepsAuthorValue() throws Exception {
        JsonNode plain = config("{\"enabled\":true,\"mode\":\"PICK\",\"maxTries\":0}", false);
        assertEquals(0, AdvancedActionJudgement.qaAllowedTries(plain, plain.path("qa")));
        JsonNode type = config("{\"enabled\":true,\"mode\":\"TYPE\",\"maxTries\":4}", true);
        assertEquals(4, AdvancedActionJudgement.qaAllowedTries(type, type.path("qa")));
    }
}
