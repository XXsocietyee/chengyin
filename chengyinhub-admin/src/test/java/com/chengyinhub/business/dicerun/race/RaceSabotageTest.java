package com.chengyinhub.business.dicerun.race;

import com.chengyinhub.business.dicerun.race.RaceWorld.Broken;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 任务书第 7 条:三处故意写坏,前面那些检查必须抓得住,而且是因为该抓的那件事。 */
class RaceSabotageTest {
    @Test
    void savingWithoutLookingAtTheVersionLosesTheOtherPhone() {
        try (RaceWorld world = new RaceWorld()) {
            RaceStage stage = RaceStage.open(world, "路上能掷");
            RaceStage.Step deed = step(stage, "小游戏 4"), wrong = step(stage, "答错 4");
            RaceChecks.pair(stage, deed, wrong, 0);
            world.broken = Broken.IGNORES_VERSION;
            caught("第三种结果", () -> RaceChecks.pair(stage, deed, wrong, 0));
        }
    }

    @Test
    void notWritingTheActionDownIsCaughtBothWays() {
        try (RaceWorld world = new RaceWorld()) {
            RaceStage stage = RaceStage.open(world, "路上能掷");
            RaceStage.Step roll = step(stage, "掷路上 8");
            RaceChecks.tenTimes(stage, roll);
            RaceChecks.eightAtOnce(stage, roll);
            world.broken = Broken.SKIPS_ACTION;
            caught("登记了", () -> RaceChecks.tenTimes(stage, roll));
            // 没有那一行可认,抢输的线程只能说「同时改了」。真线程有时会恰好排成一队,多跑几轮
            caught("8 个线程的错误码不一样", () -> { for (int i = 0; i < 30; i++) try {
                RaceChecks.eightAtOnce(stage, roll);
            } catch (AssertionError one) { if (!String.valueOf(one.getMessage()).contains("登记了")) throw one; } });
        }
    }

    @Test
    void answeringBeforeSavingIsCaughtWhenThePowerGoesOut() {
        try (RaceWorld world = new RaceWorld()) {
            RaceStage stage = RaceStage.open(world, "结尾能掷");
            RaceStage.Step roll = step(stage, "掷结尾 7");
            RaceChecks.cutAfterReply(stage, roll);
            world.broken = Broken.REPLIES_BEFORE_SAVING;
            caught("重启以后库里没有", () -> RaceChecks.cutAfterReply(stage, roll));
        }
    }

    private static RaceStage.Step step(RaceStage stage, String name) {
        return stage.steps.stream().filter(one -> one.name().equals(name)).findFirst().orElseThrow();
    }

    private static void caught(String why, Executable check) {
        AssertionError found = assertThrows(AssertionError.class, check, "写坏了却没抓住");
        assertTrue(String.valueOf(found.getMessage()).contains(why), "抓是抓住了,但不是因为「" + why + "」:" + found.getMessage());
    }
}
