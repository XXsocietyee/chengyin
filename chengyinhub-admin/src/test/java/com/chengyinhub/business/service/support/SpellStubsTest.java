package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** 带框的字:框里面的笔画也要算进残笔,不能跟着框的空心一起丢掉。 */
class SpellStubsTest {
    @Test
    void strokesInsideAFrameAreKept() {
        assertEquals(5, SpellStubs.of('墙', false).path("d").size());
        for (JsonNode ring : SpellStubs.of('墙', false).path("d")) assertEquals(0, ring.size() % 2);
    }
}
