package com.chengyinhub.web.controller.api;

import org.junit.jupiter.api.Test;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.bind.annotation.RequestMapping;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** F2 P1:匿名可遍历门店手机号/网址的 /api/merchant/ops/public-detail 已删除,只剩登录后的开通前置检查。 */
class ApiMerchantOpsControllerTest {

    @Test
    void publicDetailEndpointIsGone() {
        List<String> paths = new ArrayList<>();
        for (Method m : ApiMerchantOpsController.class.getDeclaredMethods()) {
            RequestMapping mapping = AnnotatedElementUtils.findMergedAnnotation(m, RequestMapping.class);
            if (mapping != null) paths.addAll(Arrays.asList(mapping.path()));
        }
        assertEquals(List.of("/prerequisites"), paths);
    }
}
