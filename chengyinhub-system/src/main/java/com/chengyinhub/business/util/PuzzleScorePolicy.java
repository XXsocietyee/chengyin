package com.chengyinhub.business.util;

/** 城市定向谜题分：与探索值、可兑换积分完全分离。 */
public final class PuzzleScorePolicy
{
    public static final String COMPLETION_SOLVED = "SOLVED";
    public static final String COMPLETION_REVEALED = "REVEALED";
    /**
     * 跳过：本题记 0 分、只算辅助完成。
     *
     * <p>必须与 SOLVED、REVEALED 分开存：写成 SOLVED 等于伪造答对，写成 REVEALED 会把
     * 「看了答案」与「直接跳过」混成一件事（两者结算口径不同，完局页也要分别解释）。
     */
    public static final String COMPLETION_SKIPPED = "SKIPPED";

    private PuzzleScorePolicy()
    {
    }

    public static int solvedScore(int hintLevel)
    {
        if (hintLevel <= 0)
        {
            return 100;
        }
        if (hintLevel == 1)
        {
            return 70;
        }
        return 40;
    }

    // ---------------------------------------------------------------------------------------
    // r17 #9 代价与计分(业主 D1 = C,2026-12-21):一次答对才满分;每答错一次 −15,底分 40;
    // 冷却由服务端执行,按 2/5/10 秒递增;ANSWER 级须先试 1 次或等 90 秒;PICK 机会 = 选项数 − 1;
    // 指认机会 1–2 次。本节只做纯计算,答错次数与时间由调用方从已落库的事实(play_attempt_log)给出。
    // ---------------------------------------------------------------------------------------

    /** 每答错一次扣的解谜分。 */
    public static final int WRONG_PENALTY = 15;
    /** 答对时的底分:答错再多次也不低于它(揭示 / 跳过仍是 0 分,不受底分保护)。 */
    public static final int SCORE_FLOOR = 40;
    /** 冷却阶梯:第 1 次错 2 秒、第 2 次 5 秒、第 3 次及以后 10 秒。 */
    private static final int[] COOLDOWN_STEPS_SEC = {2, 5, 10};
    /** ANSWER 级的等待门槛:没有作答过时,到站满 90 秒才可看答案。 */
    public static final int ANSWER_UNLOCK_IDLE_SEC = 90;
    /** ANSWER 级至少先作答几次。 */
    public static final int ANSWER_UNLOCK_ATTEMPTS = 1;
    /** 指认机会上限与缺省值(作者没写或写 0 时按 2 次)。 */
    public static final int ACCUSATION_MAX_TRIES = 2;

    /**
     * 带代价的答对得分:先按提示降档(100 / 70 / 40),再每答错一次 −15,不低于 {@link #SCORE_FLOOR}。
     * 第一次就答对且没看提示才是满分。
     */
    public static int solvedScore(int hintLevel, int wrongCount)
    {
        return applyWrongCost(solvedScore(hintLevel), wrongCount);
    }

    /** 在已算好的答对分(含提示降档)上再扣答错代价:每次 −15,不低于底分(原分低于底分时保持原分)。 */
    public static int applyWrongCost(int baseScore, int wrongCount)
    {
        int wrong = Math.max(0, wrongCount);
        if (wrong == 0) return baseScore;
        long penalized = (long) baseScore - (long) WRONG_PENALTY * wrong;
        return (int) Math.max(Math.min(baseScore, SCORE_FLOOR), penalized);
    }

    /** 再答错一次会扣多少(已到底分时为 0)。客户端在点之前显示「再错 −15」用的就是它。 */
    public static int nextWrongCost(int hintLevel, int wrongCount)
    {
        return nextWrongCostFrom(solvedScore(hintLevel), wrongCount);
    }

    /** 同 {@link #nextWrongCost},入参是已降档的答对分。 */
    public static int nextWrongCostFrom(int baseScore, int wrongCount)
    {
        return Math.max(0, applyWrongCost(baseScore, wrongCount) - applyWrongCost(baseScore, wrongCount + 1));
    }

    /** 已累计扣掉的答错分(用于成绩明细)。 */
    public static int wrongDeduction(int hintLevel, int wrongCount)
    {
        return Math.max(0, solvedScore(hintLevel) - solvedScore(hintLevel, wrongCount));
    }

    /** 第 {@code wrongCount} 次答错之后的冷却秒数:0 次 = 0;1 → 2;2 → 5;≥3 → 10。 */
    public static int cooldownSec(int wrongCount)
    {
        if (wrongCount <= 0) return 0;
        return COOLDOWN_STEPS_SEC[Math.min(wrongCount, COOLDOWN_STEPS_SEC.length) - 1];
    }

    /**
     * 服务端冷却剩余秒数(向上取整);不在冷却中返回 0。
     *
     * @param wrongCount   已答错次数
     * @param lastWrongAt  最近一次答错的服务端时间(毫秒);{@code null} = 没有答错记录
     * @param nowMillis    服务端当前时间(毫秒)
     */
    public static int retryAfterSec(int wrongCount, Long lastWrongAt, long nowMillis)
    {
        if (wrongCount <= 0 || lastWrongAt == null) return 0;
        long until = lastWrongAt + cooldownSec(wrongCount) * 1000L;
        long left = until - nowMillis;
        if (left <= 0) return 0;
        return (int) Math.min(Integer.MAX_VALUE, (left + 999) / 1000);
    }

    /** PICK 的机会数 = 选项数 − 1(至少 1 次):不能靠逐个点选穷举出满分。选项不足 2 个时不设上限(返回 0)。 */
    public static int pickMaxTries(int optionCount)
    {
        return optionCount >= 2 ? optionCount - 1 : 0;
    }

    /** 剩余机会;{@code maxTries <= 0} = 不限次,返回 {@code null}(不把「未知 / 不限」写成 0)。 */
    public static Integer triesLeft(int maxTries, int wrongCount)
    {
        if (maxTries <= 0) return null;
        return Math.max(0, maxTries - Math.max(0, wrongCount));
    }

    /** 指认的机会数:作者写 1 或 2 就照用,没写 / 写 0 / 超过 2 一律按 2。 */
    public static int accusationMaxTries(int configured)
    {
        if (configured <= 0) return ACCUSATION_MAX_TRIES;
        return Math.min(ACCUSATION_MAX_TRIES, configured);
    }

    /** ANSWER 级是否已解锁:先作答过至少 1 次,或到站已满 90 秒。 */
    public static boolean answerHintUnlocked(int attempts, long secondsSinceArrival)
    {
        return attempts >= ANSWER_UNLOCK_ATTEMPTS || secondsSinceArrival >= ANSWER_UNLOCK_IDLE_SEC;
    }

    /** ANSWER 级还要等几秒才解锁;已解锁返回 0。到站时间未知时({@code < 0})只认作答次数,返回门槛整值。 */
    public static int answerHintUnlockInSec(int attempts, long secondsSinceArrival)
    {
        if (attempts >= ANSWER_UNLOCK_ATTEMPTS) return 0;
        if (secondsSinceArrival < 0) return ANSWER_UNLOCK_IDLE_SEC;
        return (int) Math.max(0, ANSWER_UNLOCK_IDLE_SEC - secondsSinceArrival);
    }

    public static int revealedScore()
    {
        return 0;
    }

    /** 跳过与揭示同为 0 分，但完成方式分开记，不做「一律 0 分算通关」的合并。 */
    public static int skippedScore()
    {
        return 0;
    }
}
