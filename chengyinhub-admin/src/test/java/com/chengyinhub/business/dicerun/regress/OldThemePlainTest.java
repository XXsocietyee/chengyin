package com.chengyinhub.business.dicerun.regress;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/** 没有规则的、只有老规则的、有不认识的字段的。 */
@ExtendWith(OwnClasses.class)
class OldThemePlainTest {
    @Test void plain() throws Exception { Golden.same("plain"); }
    @Test void rules() throws Exception { Golden.same("rules"); }
    @Test void unknown() throws Exception { Golden.same("unknown"); }
}
