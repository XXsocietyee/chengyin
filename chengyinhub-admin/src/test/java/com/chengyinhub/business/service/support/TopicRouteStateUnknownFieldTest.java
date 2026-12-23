package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 后端退回旧版:新版写过的局(state_json 里多了 diceRun)照样读得回来,别的字段一个不少。 */
class TopicRouteStateUnknownFieldTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test void aRunWrittenByANewerBackendCanStillGoOn() throws Exception {
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setStatus("RUNNING");
        state.setCurrentNodeId(9002L);
        state.setNodeOrder(List.of(9001L, 9002L));
        state.getCompletedNodeIds().add(9001L);
        state.getVariables().put("hp", 3);
        JsonNode mine = JSON.valueToTree(state);
        ObjectNode newer = mine.deepCopy();
        newer.putObject("diceRun").put("v", 1).put("pet", "peng").putArray("order").add(9001).add(9002);

        TopicRouteEngine.State read = JSON.readValue(newer.toString(), TopicRouteEngine.State.class);

        assertEquals("RUNNING", read.getStatus());
        assertEquals(Long.valueOf(9002L), read.getCurrentNodeId());
        assertTrue(read.getCompletedNodeIds().contains(9001L));
        assertEquals(mine, JSON.valueToTree(read), "除了不认识的,写回去和原来一样");
    }
}
