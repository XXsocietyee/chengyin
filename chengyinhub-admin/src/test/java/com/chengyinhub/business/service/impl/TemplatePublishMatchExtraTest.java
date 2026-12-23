package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

/** 拿下发内容重新发布:连线多出来的几条要分回 extra。 */
class TemplatePublishMatchExtraTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test void mixedInItemsGoBackToExtraAndKeepTheEditedLabel() throws Exception {
        ObjectNode sent = (ObjectNode) JSON.readTree(
                "{\"right\":[{\"id\":\"x0\",\"label\":\"改过的名字\"},{\"id\":\"r1\",\"label\":\"一\"},{\"id\":\"r2\",\"label\":\"二\"}]}");
        TemplatePublishServiceImpl.splitMatchExtra(sent, JSON.readTree("[{\"id\":\"x0\",\"label\":\"原来的名字\"}]"));
        assertEquals(JSON.readTree("{\"right\":[{\"id\":\"r1\",\"label\":\"一\"},{\"id\":\"r2\",\"label\":\"二\"}],"
                + "\"extra\":[{\"id\":\"x0\",\"label\":\"改过的名字\"}]}"), sent);
    }

    @Test void aMatchWithoutExtraIsLeftAlone() throws Exception {
        ObjectNode sent = (ObjectNode) JSON.readTree("{\"right\":[{\"id\":\"r1\",\"label\":\"一\"}]}");
        TemplatePublishServiceImpl.splitMatchExtra(sent, JSON.readTree("{}").path("extra"));
        assertFalse(sent.has("extra"));
        assertEquals(1, sent.path("right").size());
    }
}
