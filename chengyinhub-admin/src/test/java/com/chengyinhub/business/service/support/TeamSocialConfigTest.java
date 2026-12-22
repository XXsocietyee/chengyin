package com.chengyinhub.business.service.support;

import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** r17 L15:互补线索开关与集合点配置的发布期校验、建局冻结判定,以及不进公开投影。 */
class TeamSocialConfigTest {

    private final AdvancedGameConfigValidator validator = new AdvancedGameConfigValidator();

    private static final String ROLE_VIEWS = "\"roleViews\":{\"enabled\":true,%s"
            + "\"roles\":[{\"id\":\"A\",\"label\":\"甲\"},{\"id\":\"B\",\"label\":\"乙\"}],"
            + "\"views\":[{\"roleId\":\"A\",\"body\":\"一\"},{\"roleId\":\"B\",\"body\":\"二\"}]}";

    @Test
    void requiredFragmentsMustBeBoolean() {
        assertNotNull(validator.validateAndNormalize("{\"schemaVersion\":1," + String.format(ROLE_VIEWS, "\"requiredFragments\":true,") + "}"));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(
                "{\"schemaVersion\":1," + String.format(ROLE_VIEWS, "\"requiredFragments\":\"yes\",") + "}"));
    }

    @Test
    void rendezvousShapeIsChecked() {
        assertNotNull(validator.validateAndNormalize("{\"schemaVersion\":1,\"rendezvous\":{\"enabled\":true}}"));
        assertNotNull(validator.validateAndNormalize(
                "{\"schemaVersion\":1,\"rendezvous\":{\"enabled\":true,\"timeoutSec\":1800,\"title\":\"钟楼\"}}"));
        for (String bad : new String[]{"59", "1801", "\"600\"", "60.5"}) {
            assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(
                    "{\"schemaVersion\":1,\"rendezvous\":{\"enabled\":true,\"timeoutSec\":" + bad + "}}"), bad);
        }
        StringBuilder longText = new StringBuilder();
        for (int i = 0; i < 201; i++) longText.append('字');
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(
                "{\"schemaVersion\":1,\"rendezvous\":{\"enabled\":true,\"body\":\"" + longText + "\"}}"));
        // 关着的集合点不校验(老配置照旧)
        assertNotNull(validator.validateAndNormalize("{\"schemaVersion\":1,\"rendezvous\":{\"enabled\":false,\"timeoutSec\":1}}"));
    }

    @Test
    void rendezvousNeedsARunAndStaysOutOfThePublicProjection() throws Exception {
        String config = "{\"schemaVersion\":1,\"rendezvous\":{\"enabled\":true,\"body\":\"全员到齐\"}}";
        assertTrue(NodeJourneySnapshot.needsJourneyState(config));
        assertFalse(NodeJourneySnapshot.needsJourneyState("{\"schemaVersion\":1,\"rendezvous\":{\"enabled\":false}}"));
        String safe = AdvancedGamePublicProjection.safeConfigJson(config);
        assertFalse(safe != null && safe.contains("全员到齐"));
    }
}
