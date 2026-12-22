package com.chengyinhub.business.util;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PuzzleScorePolicyTest
{
    @Test
    void solvedWithoutHintScoresOneHundred()
    {
        assertEquals(100, PuzzleScorePolicy.solvedScore(0));
    }

    @Test
    void eachHintLowersOnlyThePuzzleScoreCap()
    {
        assertEquals(70, PuzzleScorePolicy.solvedScore(1));
        assertEquals(40, PuzzleScorePolicy.solvedScore(2));
    }

    @Test
    void answerRevealAlwaysScoresZero()
    {
        assertEquals(0, PuzzleScorePolicy.revealedScore());
    }

    @Test
    void unknownHintLevelsFailClosedAtTheLowestSolvedScore()
    {
        assertEquals(40, PuzzleScorePolicy.solvedScore(9));
    }

    // r17 #9(D1 = C):答错 −15、底分 40、冷却 2/5/10、ANSWER 门槛、PICK = 选项数 − 1、指认 1–2

    @Test
    void onlyFirstTryEarnsFullScoreAndEachWrongCostsFifteenDownToFloor()
    {
        assertEquals(100, PuzzleScorePolicy.solvedScore(0, 0));
        assertEquals(85, PuzzleScorePolicy.solvedScore(0, 1));
        assertEquals(70, PuzzleScorePolicy.solvedScore(0, 2));
        assertEquals(55, PuzzleScorePolicy.solvedScore(0, 3));
        assertEquals(40, PuzzleScorePolicy.solvedScore(0, 4));
        assertEquals(40, PuzzleScorePolicy.solvedScore(0, 99));
        assertEquals(55, PuzzleScorePolicy.solvedScore(1, 1));
        assertEquals(40, PuzzleScorePolicy.solvedScore(2, 3));
        assertEquals(100, PuzzleScorePolicy.solvedScore(0, -3));
    }

    @Test
    void costShownBeforeAnsweringStopsAtTheFloor()
    {
        assertEquals(15, PuzzleScorePolicy.nextWrongCost(0, 0));
        assertEquals(15, PuzzleScorePolicy.nextWrongCost(0, 3));
        assertEquals(0, PuzzleScorePolicy.nextWrongCost(0, 4));
        assertEquals(0, PuzzleScorePolicy.nextWrongCost(2, 0));
        assertEquals(30, PuzzleScorePolicy.wrongDeduction(0, 2));
        assertEquals(60, PuzzleScorePolicy.wrongDeduction(0, 9));
    }

    @Test
    void cooldownEscalatesTwoFiveTenAndIsComputedFromServerTime()
    {
        assertEquals(0, PuzzleScorePolicy.cooldownSec(0));
        assertEquals(2, PuzzleScorePolicy.cooldownSec(1));
        assertEquals(5, PuzzleScorePolicy.cooldownSec(2));
        assertEquals(10, PuzzleScorePolicy.cooldownSec(3));
        assertEquals(10, PuzzleScorePolicy.cooldownSec(8));
        long now = 1_000_000L;
        assertEquals(0, PuzzleScorePolicy.retryAfterSec(0, now, now));
        assertEquals(0, PuzzleScorePolicy.retryAfterSec(2, null, now));
        assertEquals(5, PuzzleScorePolicy.retryAfterSec(2, now, now));
        assertEquals(4, PuzzleScorePolicy.retryAfterSec(2, now - 1_200, now));
        assertEquals(0, PuzzleScorePolicy.retryAfterSec(1, now - 2_000, now));
        assertEquals(10, PuzzleScorePolicy.retryAfterSec(3, now - 1, now));
    }

    @Test
    void pickTriesAreOptionsMinusOneAndAccusationIsOneOrTwo()
    {
        assertEquals(3, PuzzleScorePolicy.pickMaxTries(4));
        assertEquals(1, PuzzleScorePolicy.pickMaxTries(2));
        assertEquals(0, PuzzleScorePolicy.pickMaxTries(1));
        assertEquals(Integer.valueOf(2), PuzzleScorePolicy.triesLeft(3, 1));
        assertEquals(Integer.valueOf(0), PuzzleScorePolicy.triesLeft(3, 5));
        assertNull(PuzzleScorePolicy.triesLeft(0, 2));
        assertEquals(2, PuzzleScorePolicy.accusationMaxTries(0));
        assertEquals(1, PuzzleScorePolicy.accusationMaxTries(1));
        assertEquals(2, PuzzleScorePolicy.accusationMaxTries(5));
    }

    @Test
    void answerLevelNeedsOneAttemptOrNinetySeconds()
    {
        assertFalse(PuzzleScorePolicy.answerHintUnlocked(0, 30));
        assertTrue(PuzzleScorePolicy.answerHintUnlocked(1, 0));
        assertTrue(PuzzleScorePolicy.answerHintUnlocked(0, 90));
        assertEquals(60, PuzzleScorePolicy.answerHintUnlockInSec(0, 30));
        assertEquals(0, PuzzleScorePolicy.answerHintUnlockInSec(1, 0));
        assertEquals(90, PuzzleScorePolicy.answerHintUnlockInSec(0, -1));
    }
}
