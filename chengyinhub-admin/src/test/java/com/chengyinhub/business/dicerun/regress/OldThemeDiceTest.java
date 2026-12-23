package com.chengyinhub.business.dicerun.regress;

import org.junit.jupiter.api.Test;

/** 骰子关着的主题,和开局以后主题才开骰子的老局。 */
class OldThemeDiceTest {
    @Test void diceOff() throws Exception { Golden.same("diceOff"); }
    @Test void oldRun() throws Exception { Golden.same("oldRun", true); }
}
