package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.access.merchant.MerchantRoleCode;
import com.chengyinhub.business.collectible.CollectibleException;
import com.chengyinhub.business.collectible.CollectibleFeatureGate;
import com.chengyinhub.business.collectible.CollectibleMerchantService;
import com.chengyinhub.business.collectible.CollectiblePlayerService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 端点闸:未登录 401;开关关 = 404 COLLECTIBLE_DISABLED 且不碰服务;商家端先过商家权限;错误带稳定 errorCode。 */
class CollectibleEndpointGateTest {

    private static CollectibleFeatureGate gate(String value) {
        CollectibleFeatureGate gate = new CollectibleFeatureGate();
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(CollectibleFeatureGate.FLAG_KEY)).thenReturn(value);
        ReflectionTestUtils.setField(gate, "configService", config);
        return gate;
    }

    private static ApiCollectibleController player(Long member, CollectiblePlayerService service, CollectibleFeatureGate gate) {
        ApiCollectibleController c = new ApiCollectibleController() {
            @Override public Long getAppUserId() {
                if (member == null) throw new ServiceException("未登录", 401);
                return member;
            }
        };
        ReflectionTestUtils.setField(c, "playerService", service);
        ReflectionTestUtils.setField(c, "gate", gate);
        return c;
    }

    @Test
    void flagValuesFailClosed() {
        assertFalse(gate(null).enabled());
        assertFalse(gate("").enabled());
        assertFalse(gate("yes").enabled());
        assertTrue(gate(" TRUE ").enabled());
        assertTrue(gate("1").enabled());
        CollectibleFeatureGate broken = new CollectibleFeatureGate();
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(any())).thenThrow(new IllegalStateException("redis down"));
        ReflectionTestUtils.setField(broken, "configService", config);
        assertFalse(broken.enabled(), "读不到开关按关闭");
    }

    @Test
    void playerEndpointsAreClosedWhileFlagIsOff() {
        CollectiblePlayerService service = mock(CollectiblePlayerService.class);
        ApiCollectibleController c = player(7L, service, gate("false"));
        for (AjaxResult r : new AjaxResult[] {c.shop(5L), c.collect(Map.of("itemId", 1)), c.collection(null, null),
                c.cities(), c.item(1L), c.deleteFind(Map.of("findId", 1)), c.clearLocations()}) {
            assertEquals(404, r.get(AjaxResult.CODE_TAG));
            assertEquals(CollectibleException.DISABLED, r.get("errorCode"));
        }
        verifyNoInteractions(service);
    }

    @Test
    void playerEndpointsRequireLoginAndPassErrorsThrough() {
        CollectiblePlayerService service = mock(CollectiblePlayerService.class);
        assertEquals(401, player(null, service, gate("true")).collect(Map.of()).get(AjaxResult.CODE_TAG));
        verifyNoInteractions(service);

        when(service.collect(eq(7L), any())).thenThrow(new CollectibleException(409, CollectibleException.NOT_AVAILABLE, "它现在还没出现")
                .withData(Map.of("availability", "HIDDEN_NOT_NOW")));
        AjaxResult r = player(7L, service, gate("true")).collect(Map.of("itemId", 42));
        assertEquals(409, r.get(AjaxResult.CODE_TAG));
        assertEquals(CollectibleException.NOT_AVAILABLE, r.get("errorCode"));
        assertEquals(Map.of("availability", "HIDDEN_NOT_NOW"), r.get(AjaxResult.DATA_TAG));
    }

    @Test
    void merchantEndpointsCheckFlagThenMerchantPermission() {
        CollectibleMerchantService service = mock(CollectibleMerchantService.class);
        IMerchantAccessService access = mock(IMerchantAccessService.class);
        ApiMerchantCollectibleController c = new ApiMerchantCollectibleController() {
            @Override public Long getAppUserId() { return 11L; }
        };
        ReflectionTestUtils.setField(c, "collectibleService", service);
        ReflectionTestUtils.setField(c, "merchantAccessService", access);
        ReflectionTestUtils.setField(c, "gate", gate("false"));
        assertEquals(404, c.create(Map.of()).get(AjaxResult.CODE_TAG));
        verifyNoInteractions(service, access);

        ReflectionTestUtils.setField(c, "gate", gate("true"));
        when(access.require(11L, MerchantPermission.PROFILE_WRITE)).thenThrow(new ServiceException("无商家权限", 403));
        assertEquals(403, c.submit(Map.of("itemId", 1)).get(AjaxResult.CODE_TAG));
        verifyNoInteractions(service);

        MerchantAccessContext ctx = new MerchantAccessContext(11L, 5L, 11L, MerchantRoleCode.MERCHANT_CHECKIN);
        when(access.require(11L, MerchantPermission.BASIC_READ)).thenReturn(ctx);
        when(service.list(ctx)).thenReturn(Map.of("items", java.util.List.of()));
        AjaxResult ok = c.list();
        assertEquals(200, ok.get(AjaxResult.CODE_TAG));
        verify(service).list(ctx);
    }
}
