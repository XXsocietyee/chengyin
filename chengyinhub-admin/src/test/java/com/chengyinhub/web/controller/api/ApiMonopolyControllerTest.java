package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.monopoly.IMonopolyBattleService;
import com.chengyinhub.business.service.monopoly.IMonopolyGameService;
import com.chengyinhub.business.service.monopoly.IMonopolySeasonService;
import com.chengyinhub.business.service.monopoly.MonopolyCommand;
import com.chengyinhub.business.service.monopoly.MonopolyErrors;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.bind.annotation.RequestMapping;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 控制器只做登录与参数形状:未登录 401、服务错误码原样透出、幂等键与设备号从请求头取。 */
class ApiMonopolyControllerTest
{
    IMonopolyGameService game = mock(IMonopolyGameService.class);
    IMonopolyBattleService battles = mock(IMonopolyBattleService.class);
    IMonopolySeasonService seasons = mock(IMonopolySeasonService.class);

    ApiMonopolyController controller(Long uid)
    {
        ApiMonopolyController c = spy(new ApiMonopolyController());
        ReflectionTestUtils.setField(c, "game", game);
        ReflectionTestUtils.setField(c, "battles", battles);
        ReflectionTestUtils.setField(c, "seasons", seasons);
        if (uid == null) doThrow(new IllegalStateException("no login")).when(c).getAppUserId();
        else doReturn(uid).when(c).getAppUserId();
        return c;
    }

    @Test
    void mountedUnderApiMonopoly()
    {
        assertArrayEquals(new String[]{"/api/monopoly"},
                ApiMonopolyController.class.getAnnotation(RequestMapping.class).value());
    }

    @Test
    void anonymousCallerGets401AndServiceIsNotTouched()
    {
        AjaxResult r = controller(null).me();
        assertEquals(401, r.get("code"));
        verifyNoInteractions(game);
    }

    @Test
    void headersBecomeIdempotencyKeyAndDevice()
    {
        when(game.checkin(eq(7L), eq(5L), any())).thenReturn(Map.of("rentPaid", 5));
        ApiMonopolyController.ActionBody body = new ApiMonopolyController.ActionBody();
        body.setLat(31.2);
        body.setLng(121.4);
        body.setAccuracy(8d);
        body.setPhotoUrl("https://img.example.invalid/p.jpg");
        body.setRequestId("body-request-id");
        AjaxResult r = controller(7L).checkin(5L, body, "header-request-id", "device-0001");
        assertEquals(200, r.get("code"));
        ArgumentCaptor<MonopolyCommand> cmd = ArgumentCaptor.forClass(MonopolyCommand.class);
        verify(game).checkin(eq(7L), eq(5L), cmd.capture());
        assertEquals("header-request-id", cmd.getValue().requestId(), "请求头优先于 body");
        assertEquals("device-0001", cmd.getValue().deviceId());
        assertEquals(31.2, cmd.getValue().location().lat());
        assertFalse(cmd.getValue().raise());
    }

    @Test
    void serviceErrorCodeIsPassedThrough()
    {
        when(battles.attack(eq(7L), eq(5L), any())).thenThrow(MonopolyErrors.conflict("SHOP_PROTECTED", "保护中"));
        AjaxResult r = controller(7L).attack(5L, null, "req-00000001", "device-0001");
        assertEquals(409, r.get("code"));
        assertEquals("SHOP_PROTECTED", r.get("errorCode"));
    }

    @Test
    void badPathIdsAndCoordinatesAreRejectedBeforeService()
    {
        ApiMonopolyController c = controller(7L);
        assertEquals(500, c.shop(0L).get("code"));
        assertEquals(500, c.nearby(null, 121.4, null).get("code"));
        assertEquals(500, c.nearby(91d, 121.4, null).get("code"));
        assertEquals(500, c.offers("all").get("code"));
        verifyNoInteractions(game, battles);
    }
}
