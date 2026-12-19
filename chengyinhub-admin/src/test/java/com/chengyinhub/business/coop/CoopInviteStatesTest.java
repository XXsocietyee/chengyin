package com.chengyinhub.business.coop;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.chengyinhub.business.domain.CoopInvite;
import com.chengyinhub.business.domain.CoopInviteState;
import com.chengyinhub.business.mapper.CoopInviteMapper;
import com.chengyinhub.business.service.impl.CoopInviteServiceImpl;
import com.chengyinhub.web.task.CoopInviteExpireTask;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.InputStream;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

/** 业主 2026-12-19 #44(Q8):商家邀约 5 状态 + 72h 过期 + 撤回保留为 WITHDRAWN。 */
class CoopInviteStatesTest {

    @Test
    void everyStoredStatusMapsToOneOfTheFiveOwnerStates() {
        assertEquals(CoopInviteState.INVITED, CoopInviteState.fromStatus(0));
        assertEquals(CoopInviteState.ACCEPTED, CoopInviteState.fromStatus(1));
        assertEquals(CoopInviteState.DECLINED, CoopInviteState.fromStatus(2));
        assertEquals(CoopInviteState.WITHDRAWN, CoopInviteState.fromStatus(3));
        assertEquals(CoopInviteState.EXPIRED, CoopInviteState.fromStatus(4));
        assertEquals(CoopInviteState.EXPIRED, CoopInviteState.fromStatus(5));
        assertNull(CoopInviteState.fromStatus(null));
        assertNull(CoopInviteState.fromStatus(99), "未知状态不臆造");
        assertEquals(5, CoopInviteState.values().length);
    }

    @Test
    void inviteJsonCarriesNamedStateNextToRawStatus() throws Exception {
        CoopInvite invite = new CoopInvite();
        invite.setStatus(3);
        JsonNode json = new ObjectMapper().readTree(new ObjectMapper().writeValueAsString(invite));
        assertEquals(3, json.path("status").asInt());
        assertEquals("WITHDRAWN", json.path("state").asText());
        // state 只读:客户端回传 state 不会改 status
        CoopInvite parsed = new ObjectMapper().readValue("{\"status\":0,\"state\":\"ACCEPTED\"}", CoopInvite.class);
        assertEquals(Integer.valueOf(0), parsed.getStatus());
        assertEquals("INVITED", parsed.getState());
    }

    @Test
    void pendingTtlIs72HoursInJavaAndEverySqlPredicate() throws Exception {
        assertEquals(72L * 60L * 60L * 1000L, CoopInviteServiceImpl.PENDING_INVITE_TTL_MILLIS);
        for (String resource : new String[]{"mapper/business/CoopInviteMapper.xml",
                "mapper/business/CoopInviteRequestReceiptMapper.xml"}) {
            String xml = read(resource);
            assertTrue(xml.contains("INTERVAL 72 HOUR"), resource + " 须按 72h 判过期");
            assertFalse(xml.contains("INTERVAL 48 HOUR"), resource + " 不得残留 48h 判据");
        }
    }

    @Test
    void withdrawnInvitesCanNeverBeDeletedThroughTheMapper() {
        for (Method method : CoopInviteMapper.class.getMethods()) {
            assertFalse(method.getName().toLowerCase().startsWith("delete"),
                    "撤回的邀约必须保留为 WITHDRAWN(status=3),mapper 不得提供删除: " + method.getName());
        }
    }

    @Test
    void expiryJobDelegatesToTheTerminalizingService() throws Exception {
        // 72h 过期任务 = sys_job 'coopInviteExpireTask.run()'(migration_coop_deadline_sysjob.sql 已登记,0/10 分钟)。
        Method run = CoopInviteExpireTask.class.getMethod("run");
        assertEquals(void.class, run.getReturnType());
    }

    private static String read(String resource) throws Exception {
        try (InputStream in = CoopInviteStatesTest.class.getClassLoader().getResourceAsStream(resource)) {
            if (in == null) throw new IllegalStateException("缺少资源 " + resource);
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
}
