package com.chengyinhub.business.dicerun.race;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 任务书第 4 条:旧的 seq 当重发,什么都不变;比现在大的 seq 不收;旧的版本号到站被挡下。还有同一个人两个主题一起开。 */
class RaceSeqTest {
    private static RaceWorld world;

    @BeforeAll static void open() { world = new RaceWorld(); }

    @AfterAll static void close() { world.close(); }

    @Test
    void heal() {
        Phone phone = RaceStage.open(world, "归零").copy();
        refusedAndUntouched("DR_BAD_REQUEST", phone, "heal", "what", "hp", "seq", 1);
        refusedAndUntouched("DR_BAD_REQUEST", phone, "heal", "what", "all", "seq", 1);
        refusedAndUntouched("DR_BAD_REQUEST", phone, "heal", "what", "sta", "seq", Integer.MAX_VALUE);
        assertTrue(phone.act("heal", "what", "all", "seq", 0).ok());
        oldOneChangesNothing(phone, "heal", "what", "all", "seq", 0);
        oldOneChangesNothing(phone, "heal", "what", "all", "seq", 1);
        oldOneChangesNothing(phone, "heal", "what", "hp", "seq", 0);
        oldOneChangesNothing(phone, "heal", "what", "sta", "seq", 0);
    }

    @Test
    void sideStory() {
        Phone phone = RaceStage.open(world, "剧情支线").copy();
        refusedAndUntouched("DR_BAD_REQUEST", phone, "side", "seq", 1, "payload", "{\"optionId\":\"a\"}");
        assertTrue(phone.act("side", "seq", 0, "payload", "{\"optionId\":\"a\"}").ok());
        oldOneChangesNothing(phone, "side", "seq", 0, "payload", "{\"optionId\":\"b\"}");
        refusedAndUntouched("DR_BAD_REQUEST", phone, "side", "seq", 2, "payload", "{\"optionId\":\"c\"}");
        assertTrue(phone.act("side", "seq", 1, "payload", "{\"optionId\":\"c\"}").ok());
        for (int seq = 0; seq < 4; seq++) oldOneChangesNothing(phone, "side", "seq", seq, "payload", "{\"optionId\":\"c\"}");
    }

    @Test
    void sideWithAnAnswer() {
        Phone phone = RaceStage.open(world, "选择支线").copy();
        refusedAndUntouched("DR_BAD_REQUEST", phone, "side", "seq", 1, "payload", "{\"optionId\":\"b\"}");
        assertTrue(phone.act("side", "seq", 0, "payload", "{\"optionId\":\"b\"}").ok());
        oldOneChangesNothing(phone, "side", "seq", 0, "payload", "{\"optionId\":\"b\"}");
        oldOneChangesNothing(phone, "side", "seq", 0, "payload", "{\"optionId\":\"a\"}");
        refusedAndUntouched("DR_BAD_REQUEST", phone, "side", "seq", 2, "payload", "{\"optionId\":\"b\"}");
    }

    @Test
    void check() {
        Phone phone = RaceStage.open(world, "路上能掷").copy();
        String wrong = "{\"order\":[\"o2\",\"o1\",\"o3\"]}", right = "{\"order\":[\"o1\",\"o2\",\"o3\"]}";
        refusedAndUntouched("DR_BAD_REQUEST", phone, "check", "stop", 4, "seq", 1, "payload", wrong);
        assertTrue(phone.act("check", "stop", 4, "seq", 0, "payload", wrong).ok());
        oldOneChangesNothing(phone, "check", "stop", 4, "seq", 0, "payload", wrong);
        oldOneChangesNothing(phone, "check", "stop", 4, "seq", 0, "payload", right);
        refusedAndUntouched("DR_BAD_REQUEST", phone, "check", "stop", 4, "seq", 2, "payload", right);
        assertTrue(phone.act("check", "stop", 4, "seq", 1, "payload", right).ok());
        oldOneChangesNothing(phone, "check", "stop", 4, "seq", 1, "payload", wrong);
        refusedAndUntouched("DR_ORDER", phone, "check", "stop", 5, "seq", 0, "payload", "{\"text\":\"等她来\"}");
    }

    @Test
    void hint() {
        Phone phone = RaceStage.open(world, "路上能掷").copy();
        refusedAndUntouched("DR_BAD_REQUEST", phone, "hint", "stop", 4, "seq", 1);
        assertTrue(phone.act("hint", "stop", 4, "seq", 0).ok());
        oldOneChangesNothing(phone, "hint", "stop", 4, "seq", 0);
        refusedAndUntouched("DR_ORDER", phone, "hint", "stop", 4, "seq", 1); // 手上那条还没看
        refusedAndUntouched("DR_BAD_REQUEST", phone, "hint", "stop", 4, "seq", 5);
    }

    @Test
    void arrivingWithAnOldOrAFutureVersion() {
        Phone phone = RaceStage.open(world, "路上能掷").copy();
        int now = phone.state().view().path("stateVersion").asInt();
        for (int version : new int[]{0, now - 1, now + 1}) {
            String before = phone.stored();
            assertEquals("ROUTE_CONFLICT", phone.arrive(4, "COMPLETED", false, "v" + version, version).code());
            assertEquals(before, phone.stored());
        }
        assertTrue(phone.arrive(4, "COMPLETED", false, "good", now).ok());
        String after = phone.stored();
        assertTrue(phone.arrive(4, "COMPLETED", false, "good", now).ok(), "同一次到站重发");
        assertEquals("ROUTE_CONFLICT", phone.arrive(4, "COMPLETED", false, "v" + (now - 1), now - 1).code(), "被挡下的那次不能因为重发就算数");
        assertEquals(after, phone.stored());
        phone.written();
    }

    @Test
    void twoThemesAtOnceAreTwoGames() {
        long member = world.member();
        for (int i = 0; i < 10; i++) {
            Phone one = world.phone(member, RaceTheme.STORY).dice(14), two = world.phone(member, RaceTheme.CHOICE).dice(9);
            List<Phone.Out> outs = RaceChecks.together(List.of(one, two), phone -> phone.act("start", "pet", "peng"));
            outs.forEach(RaceChecks::clean);
            JsonNode a = one.state().view(), b = two.state().view();
            assertEquals(14, a.path("start").path("n").asInt());
            assertEquals(9, b.path("start").path("n").asInt());
            assertNotEquals(a.path("sessionId"), b.path("sessionId"));
            one.written();
            two.written();
            member = world.member();
        }
    }

    private static void refusedAndUntouched(String code, Phone phone, String op, Object... args) {
        String before = phone.stored();
        int rows = phone.written();
        assertEquals(code, phone.act(op, args).code());
        assertEquals(before, phone.stored());
        assertEquals(rows, phone.written());
    }

    private static void oldOneChangesNothing(Phone phone, String op, Object... args) {
        JsonNode before = phone.state().view();
        int rows = phone.written();
        Phone.Out out = phone.act(op, args);
        assertEquals("", out.code());
        assertEquals(before, out.view());
        assertEquals(before, phone.state().view());
        assertEquals(rows, phone.written());
    }
}
