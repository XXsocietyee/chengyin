package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.PlayAttemptLogMapper;
import org.junit.jupiter.api.Test;

import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** r17 #9 代价读侧:由服务端答错事实算出答前代价、冷却与剩余机会。 */
class AnswerCostReaderTest {

    @Test
    void firstTryShowsFullScoreAndFifteenPointCost() {
        Map<String, Object> view = AnswerCostReader.view(100, AnswerCostReader.WrongStats.NONE, 0, 0L);
        assertEquals(100, view.get("scoreIfCorrect"));
        assertEquals(15, view.get("nextWrongCost"));
        assertEquals(0, view.get("retryAfterSec"));
        assertFalse(view.containsKey("triesLeft"));
        assertEquals("答对 +100 · 答错 −15", view.get("line"));
        assertEquals("答对 +40 · 已到底分 · 机会用完", AnswerCostReader.line(40, 0, 4, 0));
    }

    @Test
    void afterTwoWrongsServerCooldownAndPickTriesComeFromFacts() {
        long now = 10_000L;
        Map<String, Object> view = AnswerCostReader.view(100, new AnswerCostReader.WrongStats(2, now - 1_000L), 3, now);
        assertEquals(70, view.get("scoreIfCorrect"));
        assertEquals(15, view.get("nextWrongCost"));
        assertEquals(4, view.get("retryAfterSec"));
        assertEquals(3, view.get("maxTries"));
        assertEquals(1, view.get("triesLeft"));
        assertEquals("答对 +70 · 再错 −15 · 还剩 1 次", view.get("line"));
    }

    @Test
    void statsReadFromAttemptLogAndFailSoft() {
        PlayAttemptLogMapper mapper = mock(PlayAttemptLogMapper.class);
        Date last = new Date(5_000L);
        when(mapper.selectAnswerWrongStats(eq(1L), eq(2L), eq(3L), eq(0L), any()))
                .thenReturn(Map.of("wrongCount", 2L, "lastWrongAt", last));
        when(mapper.selectAnswerWrongStatsByTopic(eq(1L), eq(2L), eq(0L), any()))
                .thenReturn(List.of(Map.of("nodeId", 3L, "wrongCount", 1L, "lastWrongAt", last)));
        AnswerCostReader reader = new AnswerCostReader(mapper);
        assertEquals(new AnswerCostReader.WrongStats(2, 5_000L), reader.stats(1L, 2L, 3L, 0L, last));
        assertEquals(1, reader.statsByNode(1L, 2L, 0L, last).get(3L).wrongCount());
        when(mapper.selectAnswerWrongStats(eq(9L), any(), any(), any(), any())).thenThrow(new IllegalStateException("db"));
        assertEquals(AnswerCostReader.WrongStats.NONE, reader.stats(9L, 2L, 3L, 0L, last));
        // r17 R3A:不知道开局时间 = 一条都不数,绝不把历史上的答错算进来
        assertEquals(AnswerCostReader.WrongStats.NONE, reader.stats(1L, 2L, 3L, 0L, null));
        assertEquals(Map.of(), reader.statsByNode(1L, 2L, 0L, null));
        assertEquals(3, AnswerCostReader.optionCount("a", "b", " ", "d"));
    }
}
