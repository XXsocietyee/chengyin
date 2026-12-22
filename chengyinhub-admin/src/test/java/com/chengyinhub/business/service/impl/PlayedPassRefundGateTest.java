package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsRegistration;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** review-1221 backend #10:自玩通行证开过局 / 记过站点之后不能自助全退。 */
class PlayedPassRefundGateTest {

    @Test
    void selfPlayPassOrderMatchesTheQuotaRule() {
        CmsRegistration pass = new CmsRegistration();
        pass.setOwnerType(1L);
        pass.setPurchaseKind(2);
        assertTrue(TeamGroupServiceImpl.selfPlayPassOrder(pass));

        CmsRegistration legacy = new CmsRegistration();
        legacy.setOwnerType(1L);
        legacy.setExpiresAt(new Date());
        assertTrue(TeamGroupServiceImpl.selfPlayPassOrder(legacy), "老单:无票档、有 90 天到期");

        CmsRegistration ticket = new CmsRegistration();
        ticket.setOwnerType(1L);
        ticket.setTicketId(5L);
        assertFalse(TeamGroupServiceImpl.selfPlayPassOrder(ticket));

        CmsRegistration activity = new CmsRegistration();
        activity.setOwnerType(2L);
        activity.setPurchaseKind(2);
        assertFalse(TeamGroupServiceImpl.selfPlayPassOrder(activity));
    }

    @Test
    void playedCheckRunsAfterTheWindowVerdictAndBeforeAnyRefund() throws Exception {
        String src = new String(Files.readAllBytes(Paths.get(
                "../chengyinhub-system/src/main/java/com/chengyinhub/business/service/impl/TeamGroupServiceImpl.java")), StandardCharsets.UTF_8);
        int window = src.indexOf("RefundPolicy.evaluateTopicFulfillmentWindow(");
        int played = src.indexOf("topicRouteRuntimeService.playedSince(r.getMemberId(), r.getOwnerId(), r.getPaymentTime())");
        int partial = src.indexOf("if (v.partial()) {", window);
        assertTrue(window > 0 && played > window && partial > played, "玩过检查必须在履约窗判定之后、算退款比例之前");
    }
}
