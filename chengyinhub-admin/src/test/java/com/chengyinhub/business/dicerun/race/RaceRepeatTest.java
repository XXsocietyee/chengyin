package com.chengyinhub.business.dicerun.race;

import org.junit.jupiter.api.function.Executable;
import org.junit.jupiter.api.parallel.Execution;
import org.junit.jupiter.api.parallel.ExecutionMode;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.ArrayList;
import java.util.List;

/** 任务书第 1、3 条:同一个请求连着发 10 次、8 个线程同一刻发;写到一半断电,再重发。 */
@Execution(ExecutionMode.CONCURRENT)
class RaceRepeatTest {
    static List<String> stages() { return RaceStage.NAMES; }

    @ParameterizedTest(name = "{0}")
    @MethodSource("stages")
    @Execution(ExecutionMode.CONCURRENT)
    void everyWriteCountsOnce(String name) {
        List<String> failed = new ArrayList<>();
        try (RaceWorld world = new RaceWorld()) {
            RaceStage stage = RaceStage.open(world, name);
            for (RaceStage.Step step : stage.steps) {
                tryIt(failed, step + ":连着发 10 次", () -> RaceChecks.tenTimes(stage, step));
                tryIt(failed, step + ":8 个线程同一刻", () -> {
                    int thrown = 0;
                    for (int i = 0; i < 5; i++) thrown += RaceChecks.eightAtOnce(stage, step);
                    if (thrown > 5) RaceReport.line("dice", "【" + name + "】" + step + ":5 轮留下 5 颗,没抢到的线程另外掷了 " + (thrown - 5) + " 颗(作废)");
                });
                tryIt(failed, step + ":登记以后断电", () -> RaceChecks.cutBeforeCommit(stage, step, Phone.At.AFTER_ACTION));
                tryIt(failed, step + ":写了状态、没提交就断电", () -> RaceChecks.cutBeforeCommit(stage, step, Phone.At.AFTER_SAVE));
                tryIt(failed, step + ":回应没发出去", () -> RaceChecks.cutAfterReply(stage, step));
            }
        }
        if (!failed.isEmpty()) throw new AssertionError(failed.size() + " 条没过:\n" + String.join("\n", failed));
    }

    private static void tryIt(List<String> failed, String what, Executable check) {
        try {
            check.execute();
        } catch (Throwable wrong) {
            failed.add(what + " → " + wrong);
        }
    }
}
