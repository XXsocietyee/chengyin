package com.chengyinhub.business.dicerun.regress;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/** 老检定、分岔和多结局、自由探索、组队。 */
@ExtendWith(OwnClasses.class)
class OldThemeRouteTest {
    @Test void check() throws Exception { Golden.same("check"); }
    @Test void branch() throws Exception { Golden.same("branch"); }
    @Test void explore() throws Exception { Golden.same("explore"); }
    @Test void team() throws Exception { Golden.same("team"); }
}
