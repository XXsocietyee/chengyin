package com.chengyinhub.business.dicerun.regress;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/** 每一种玩法各走一遍。 */
@ExtendWith(OwnClasses.class)
class OldThemeKitsTest {
    @Test void kits1() throws Exception { Golden.same("kits1"); }
    @Test void kits2() throws Exception { Golden.same("kits2"); }
    @Test void kits3() throws Exception { Golden.same("kits3"); }
}
