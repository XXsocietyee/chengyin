package com.chengyinhub.business.dicerun.race;

import org.junit.jupiter.api.parallel.Execution;
import org.junit.jupiter.api.parallel.ExecutionMode;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.ArrayList;
import java.util.List;

/** 任务书第 2 条:两台手机同时做事。每一处能做的事两两都试,自己和自己也试,结果记成一张表。 */
@Execution(ExecutionMode.CONCURRENT)
class RacePairTest {
    static final int ROUNDS = Integer.getInteger("race.rounds", 8);

    static List<String> stages() { return RaceStage.NAMES; }

    @ParameterizedTest(name = "{0}")
    @MethodSource("stages")
    @Execution(ExecutionMode.CONCURRENT)
    void theOutcomeIsAlwaysOneOfTheTwoOrders(String name) {
        List<String> failed = new ArrayList<>();
        try (RaceWorld world = new RaceWorld()) {
            RaceStage stage = RaceStage.open(world, name);
            for (int a = 0; a < stage.steps.size(); a++) for (int b = a; b < stage.steps.size(); b++) {
                RaceStage.Step one = stage.steps.get(a), two = stage.steps.get(b);
                String row = name + " | " + one + " | " + two + " | ";
                try {
                    RaceReport.line("pairs", row + RaceChecks.pair(stage, one, two, ROUNDS) + " | 对");
                } catch (AssertionError wrong) {
                    failed.add(wrong.getMessage());
                    RaceReport.line("pairs", row + " | | | | 不对");
                }
            }
        }
        if (!failed.isEmpty()) throw new AssertionError(failed.size() + " 对不对:\n" + String.join("\n", failed));
    }
}
