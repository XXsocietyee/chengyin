package com.chengyinhub.business.dicerun.regress;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

/** 单独断言 agreed.json 中新增的 check:card 与 configVersion 规则只放行预期内容。 */
class AgreedRulesTest {

    private static Agreed agreed(String theme) throws Exception {
        JsonNode rules = OldTheme.JSON.readTree(Golden.home().resolve("agreed.json").toFile());
        return new Agreed(rules, theme);
    }

    @Test
    void checkCardRowAllowsOnlyCheckCardOutcomeAndPrefix() throws Exception {
        Agreed agreed = agreed("unknown");
        String golden = "[{\"action_id\":\"go4\",\"outcome_code\":\"OK\"}]";
        String withCard = "[{\"action_id\":\"check:card:3\",\"outcome_code\":\"CHECK_CARD\"},{\"action_id\":\"go4\",\"outcome_code\":\"OK\"}]";
        String[] pair = agreed.withoutPair("055 库 这一局的动作", golden, withCard);
        assertEquals(pair[0], pair[1]);

        String wrongOutcome = "[{\"action_id\":\"check:card:3\",\"outcome_code\":\"OK\"},{\"action_id\":\"go4\",\"outcome_code\":\"OK\"}]";
        String[] bad1 = agreed.withoutPair("055 库 这一局的动作", golden, wrongOutcome);
        assertNotEquals(bad1[0], bad1[1]);

        String wrongPrefix = "[{\"action_id\":\"other:3\",\"outcome_code\":\"CHECK_CARD\"},{\"action_id\":\"go4\",\"outcome_code\":\"OK\"}]";
        String[] bad2 = agreed.withoutPair("055 库 这一局的动作", golden, wrongPrefix);
        assertNotEquals(bad2[0], bad2[1]);
    }

    @Test
    void configVersionAllowsOnlyExactValueOneOnNodesSteps() throws Exception {
        Agreed agreed = agreed("plain");
        String golden = "200 {\"data\":{\"routeState\":{\"version\":1}}}";
        String withV1 = "200 {\"data\":{\"routeState\":{\"version\":1,\"configVersion\":\"1\"}}}";
        String[] pair = agreed.withoutPair("021 站点列表", golden, withV1);
        assertEquals(pair[0], pair[1]);

        String withV2 = "200 {\"data\":{\"routeState\":{\"version\":1,\"configVersion\":\"2\"}}}";
        String[] badValue = agreed.withoutPair("021 站点列表", golden, withV2);
        assertNotEquals(badValue[0], badValue[1]);

        String[] badStep = agreed.withoutPair("028 主题详情", golden, withV1);
        assertNotEquals(badStep[0], badStep[1]);
    }

    @Test
    void shuffledRowsAllowOnlyADifferentOrder() throws Exception {
        Agreed agreed = agreed("plain");
        String golden = "{\"data\":{\"playKit\":{\"sort\":{\"items\":[{\"id\":\"a\"},{\"id\":\"b\"}]}}}}";
        String[] pair = agreed.withoutPair("042 sort 打开", golden, "{\"data\":{\"playKit\":{\"sort\":{\"items\":[{\"id\":\"b\"},{\"id\":\"a\"}]}}}}");
        assertEquals(pair[0], pair[1]);
        String[] bad = agreed.withoutPair("042 sort 打开", golden, "{\"data\":{\"playKit\":{\"sort\":{\"items\":[{\"id\":\"b\"},{\"id\":\"b\"}]}}}}");
        assertNotEquals(bad[0], bad[1]);
    }
}
