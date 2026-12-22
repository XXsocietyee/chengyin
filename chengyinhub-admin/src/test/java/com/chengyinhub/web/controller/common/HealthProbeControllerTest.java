package com.chengyinhub.web.controller.common;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chengyinhub.framework.web.health.ReadinessProbe;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class HealthProbeControllerTest {
    private static HealthProbeController controller(boolean db) {
        return new HealthProbeController(new ReadinessProbe(() -> db, () -> true, () -> true,
                Duration.ofMillis(200), Duration.ZERO, System::nanoTime));
    }

    @Test
    void liveIsAlwaysUp() throws Exception {
        MockMvcBuilders.standaloneSetup(controller(false)).build()
                .perform(get("/api/common/health/live"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"));
    }

    @Test
    void readyReports503WithoutDetailsWhenDatabaseDown() throws Exception {
        MockMvcBuilders.standaloneSetup(controller(false)).build()
                .perform(get("/api/common/health/ready"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value("DOWN"))
                .andExpect(jsonPath("$.checks.db").value("DOWN"))
                .andExpect(jsonPath("$.checks.redis").value("UP"))
                .andExpect(jsonPath("$.checks.oss").value("CONFIGURED"))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("jdbc"))));
    }

    @Test
    void readyIs200WhenUp() throws Exception {
        MockMvcBuilders.standaloneSetup(controller(true)).build()
                .perform(get("/api/common/health/ready"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"));
    }

    /** 回归:CI 启动冒烟曾因两个构造器无注入标注而 "No default constructor found"。走真实 Spring 构造器解析。 */
    @Test
    void springCanInstantiateControllerWithoutOptionalDependencies() {
        try (org.springframework.context.annotation.AnnotationConfigApplicationContext context =
                     new org.springframework.context.annotation.AnnotationConfigApplicationContext()) {
            context.registerBean(HealthProbeController.class);
            context.refresh();
            org.junit.jupiter.api.Assertions.assertEquals("UP", context.getBean(HealthProbeController.class).live().get("status"));
        }
    }
}
