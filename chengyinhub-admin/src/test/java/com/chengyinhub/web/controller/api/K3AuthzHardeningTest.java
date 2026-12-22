package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.PmsProduct;
import com.chengyinhub.business.service.IPmsProductService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.page.TableDataInfo;
import com.chengyinhub.common.enums.LimitType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** K3-1224 授权与输入加固的负向回归。 */
class K3AuthzHardeningTest {

    @AfterEach
    void clearRequest() {
        RequestContextHolder.resetRequestAttributes();
        com.github.pagehelper.PageHelper.clearPage();
    }

    // ---- 俱乐部 joined/nearby 列表不得带出主理人联系电话、地点、资质与审核信息 ----
    @Test
    void nonOwnerClubRowsDropPrivateOnboardingFields() {
        Club club = new Club();
        club.setId(9L);
        club.setName("夜跑团");
        club.setPhone("13800000000");
        club.setAddress("某路某号");
        club.setExperience("自述");
        club.setJoinReason("理由");
        club.setCaseImages("case.png");
        club.setCertImages("cert.png");
        club.setRejectReason("驳回");
        club.setAuditBy("auditor");
        club.setAuditTime(new java.util.Date());
        club.setRemark("内部备注");

        Club served = ApiClubController.redactForNonOwner(club);

        assertEquals("夜跑团", served.getName());
        assertNull(served.getPhone());
        assertNull(served.getAddress());
        assertNull(served.getExperience());
        assertNull(served.getJoinReason());
        assertNull(served.getCaseImages());
        assertNull(served.getCertImages());
        assertNull(served.getRejectReason());
        assertNull(served.getAuditBy());
        assertNull(served.getAuditTime());
        assertNull(served.getRemark());
    }

    // ---- 匿名商品列表不得带出 create_by/update_by(商家员工 member id) ----
    @Test
    void anonymousProductListOmitsAuditColumns() {
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
        PmsProduct row = new PmsProduct();
        row.setId(1L);
        row.setCreateBy("77");
        row.setUpdateBy("78");
        IPmsProductService products = mock(IPmsProductService.class);
        when(products.selectPmsProductList(any())).thenReturn(new ArrayList<>(List.of(row)));
        ApiProductController controller = new ApiProductController();
        ReflectionTestUtils.setField(controller, "pmsProductService", products);

        AjaxResult result = controller.productList(null, null);

        PmsProduct served = (PmsProduct) ((TableDataInfo) result.get(AjaxResult.DATA_TAG)).getRows().get(0);
        assertNull(served.getCreateBy());
        assertNull(served.getUpdateBy());
    }

    // ---- 私信、评论、举报、申诉、客服工单必须限频 ----
    @Test
    void socialWriteEndpointsAreRateLimited() {
        assertLimited(ApiSupportController.class, "submitTicket", LimitType.IP, 5);
        assertLimited(ApiImController.class, "send", LimitType.MEMBER, 30);
        assertLimited(ApiImController.class, "start", LimitType.MEMBER, 10);
        assertLimited(ApiImController.class, "report", LimitType.MEMBER, 10);
        assertLimited(ApiCommunityPostController.class, "comment", LimitType.MEMBER, 20);
        assertLimited(ApiCommunityPostController.class, "report", LimitType.MEMBER, 10);
        assertLimited(ApiCommunityPostController.class, "appeal", LimitType.MEMBER, 5);
        for (String path : new String[] {"/reports/submit", "/reports/appeal", "/contributions/submit",
                "/contributions/supplement", "/safety/ratings"}) {
            Method m = Arrays.stream(ApiCommunityTrustController.class.getDeclaredMethods())
                    .filter(x -> x.isAnnotationPresent(PostMapping.class))
                    .filter(x -> Arrays.asList(x.getAnnotation(PostMapping.class).value()).contains(path))
                    .findFirst().orElseThrow(() -> new AssertionError("no " + path));
            RateLimiter limiter = m.getAnnotation(RateLimiter.class);
            assertNotNull(limiter, path);
            assertEquals(LimitType.MEMBER, limiter.limitType(), path);
            assertTrue(limiter.count() <= 10, path);
        }
    }

    private static void assertLimited(Class<?> type, String name, LimitType limitType, int maxCount) {
        Method m = Arrays.stream(type.getDeclaredMethods())
                .filter(x -> x.getName().equals(name) && x.isAnnotationPresent(PostMapping.class))
                .findFirst().orElseThrow(() -> new AssertionError(type.getSimpleName() + "#" + name));
        RateLimiter limiter = m.getAnnotation(RateLimiter.class);
        assertNotNull(limiter, type.getSimpleName() + "#" + name + " 缺少 @RateLimiter");
        assertEquals(limitType, limiter.limitType());
        assertEquals(60, limiter.time());
        assertTrue(limiter.count() <= maxCount);
    }
}
