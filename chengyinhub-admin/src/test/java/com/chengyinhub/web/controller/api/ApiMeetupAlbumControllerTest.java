package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.album.MeetupAlbumFeatureGate;
import com.chengyinhub.business.service.album.MeetupAlbumService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.system.service.ISysConfigService;
import com.chengyinhub.web.controller.business.MeetupAlbumSupportController;
import java.lang.reflect.Method;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ApiMeetupAlbumControllerTest {

    private static ApiMeetupAlbumController controller(String flag, MeetupAlbumService service) {
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(MeetupAlbumFeatureGate.KEY)).thenReturn(flag);
        ApiMeetupAlbumController c = new ApiMeetupAlbumController();
        ReflectionTestUtils.setField(c, "albumService", service);
        ReflectionTestUtils.setField(c, "featureGate", new MeetupAlbumFeatureGate(config));
        return c;
    }

    @Test
    void switchIsOffByDefaultAndEveryRouteSaysSoBeforeTouchingData() {
        for (String flag : new String[] { null, "", "false", "yes", " true" }) {
            MeetupAlbumService service = mock(MeetupAlbumService.class);
            ApiMeetupAlbumController c = controller(flag, service);
            Map<String, Object> body = Map.of("activityId", "1", "photoId", "1", "token", "t", "shareId", "1");
            for (AjaxResult r : new AjaxResult[] { c.list(body), c.upload(null, "1", null), c.delete(body), c.takedown(body),
                    c.appeal(body), c.mine(body), c.createShare(body), c.revokeShare(body), c.openShare(body) }) {
                assertEquals(404, r.get(AjaxResult.CODE_TAG), "flag=" + flag);
                assertEquals("ALBUM_FEATURE_OFF", r.get("err"));
            }
            verifyNoInteractions(service);
        }
    }

    @Test
    void onWithoutLoginIsRefused() {
        MeetupAlbumService service = mock(MeetupAlbumService.class);
        AjaxResult r = controller("true", service).list(Map.of("activityId", "1"));
        assertEquals(401, r.get(AjaxResult.CODE_TAG));
        assertEquals("LOGIN_REQUIRED", r.get("err"));
        verifyNoInteractions(service);
    }

    /** App 侧只有合同里的九条路由;没有任何恢复/裁决入口 —— 主办方无法让被隐藏的照片回来。 */
    @Test
    void appRoutesMatchTheContractAndNoneCanRestore() {
        Set<String> routes = new TreeSet<>();
        for (Method m : ApiMeetupAlbumController.class.getDeclaredMethods()) {
            PostMapping post = m.getAnnotation(PostMapping.class);
            if (post != null) routes.add(post.value()[0]);
            assertTrue(m.getAnnotation(GetMapping.class) == null);
        }
        assertEquals(new TreeSet<>(Set.of("/list", "/upload", "/delete", "/takedown", "/appeal", "/mine",
                "/share/create", "/share/revoke", "/share/open")), routes);
        for (String route : routes) {
            assertFalse(route.contains("restore") || route.contains("decision"), route);
        }
    }

    /** 上传按会员限频(与 ApiCommonUploadRateLimitTest 同口径);其余路由不做图片处理,沿用全局保护。 */
    @Test
    void uploadIsRateLimitedPerMember() throws Exception {
        Method upload = ApiMeetupAlbumController.class.getMethod("upload",
                org.springframework.web.multipart.MultipartFile.class, String.class, String.class);
        com.chengyinhub.common.annotation.RateLimiter limiter =
                upload.getAnnotation(com.chengyinhub.common.annotation.RateLimiter.class);
        assertNotNull(limiter, "相册上传必须限频");
        assertEquals(com.chengyinhub.common.enums.LimitType.MEMBER, limiter.limitType());
        assertEquals(60, limiter.time());
        assertEquals(30, limiter.count());
    }

    @Test
    void supportRoutesHaveTheirOwnPermissions() throws Exception {
        Method decide = MeetupAlbumSupportController.class.getMethod("decide", Long.class, Map.class);
        assertEquals("@ss.hasPermi('business:meetupAlbum:review')", decide.getAnnotation(PreAuthorize.class).value());
        Method list = MeetupAlbumSupportController.class.getMethod("takedowns", String.class, int.class, int.class);
        assertEquals("@ss.hasPermi('business:meetupAlbum:list')", list.getAnnotation(PreAuthorize.class).value());
        Method photo = MeetupAlbumSupportController.class.getMethod("photo", Long.class);
        assertNotNull(photo.getAnnotation(PreAuthorize.class));
        assertEquals("@ss.hasPermi('business:meetupAlbum:list')", photo.getAnnotation(PreAuthorize.class).value());
    }
}
