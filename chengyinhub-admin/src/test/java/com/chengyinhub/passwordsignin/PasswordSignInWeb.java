package com.chengyinhub.passwordsignin;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.ThrowableProxyUtil;
import ch.qos.logback.core.read.ListAppender;
import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.service.support.AppMediaReferenceGuard;
import com.chengyinhub.framework.config.AppMediaOutputConfiguration;
import com.chengyinhub.framework.config.ApplicationConfig;
import com.chengyinhub.framework.config.FilterConfig;
import com.chengyinhub.framework.config.SecurityConfig;
import com.chengyinhub.framework.config.properties.PermitAllUrlProperties;
import com.chengyinhub.framework.security.filter.JwtAuthenticationTokenFilter;
import com.chengyinhub.framework.security.handle.AuthenticationEntryPointImpl;
import com.chengyinhub.framework.security.handle.LogoutSuccessHandlerImpl;
import com.chengyinhub.framework.web.exception.GlobalExceptionHandler;
import com.chengyinhub.framework.web.service.AppTokenService;
import com.chengyinhub.framework.web.service.PasswordSignInService;
import com.chengyinhub.framework.web.service.SysPermissionService;
import com.chengyinhub.framework.web.service.TokenService;
import com.chengyinhub.system.mapper.SysUserMapper;
import com.chengyinhub.system.service.ISysMenuService;
import com.chengyinhub.system.service.ISysRoleService;
import com.chengyinhub.web.controller.api.ApiPasswordSignInController;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.Filter;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.http.converter.autoconfigure.HttpMessageConvertersAutoConfiguration;
import org.springframework.boot.http.converter.autoconfigure.ServerHttpMessageConvertersCustomizer;
import org.springframework.boot.jackson2.autoconfigure.Jackson2AutoConfiguration;
import org.springframework.boot.jackson2.autoconfigure.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverters;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.DefaultMockMvcBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.charset.StandardCharsets;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** 密码登录测试共用的 HTTP 层：真实过滤器（XSS、可重复读、Security + JWT）、真实 application.yml、真实全局异常处理。 */
final class PasswordSignInWeb implements AutoCloseable {
    static final String SIGN_IN = "/api/login/password";
    static final String STATUS = "/api/user/login-password/status";
    static final String SEND_CODE = "/api/user/login-password/send-code";
    static final String SET = "/api/user/login-password/set";

    final AnnotationConfigWebApplicationContext context = new AnnotationConfigWebApplicationContext();
    private final MockMvc mvc;

    PasswordSignInWeb(Map<String, Object> overrides, Class<?>... storage) throws Exception {
        Map<String, Object> properties = new HashMap<>(Map.of("token.secret", "unit-test-secret-".repeat(6)));
        properties.putAll(overrides);
        context.setServletContext(new MockServletContext());
        context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("test", properties));
        new YamlPropertySourceLoader().load("application", new ClassPathResource("application.yml"))
                .forEach(context.getEnvironment().getPropertySources()::addLast);
        context.register(Web.class);
        context.register(storage);
        context.refresh();
        DefaultMockMvcBuilder builder = MockMvcBuilders.webAppContextSetup(context);
        add(builder, context.getBean("xssFilterRegistration", FilterRegistrationBean.class));
        builder.addFilters(context.getBean("springSecurityFilterChain", Filter.class));
        add(builder, context.getBean("someFilterRegistration", FilterRegistrationBean.class));
        mvc = builder.build();
    }

    @SuppressWarnings("unchecked")
    private static void add(DefaultMockMvcBuilder builder, FilterRegistrationBean<?> registration) {
        builder.addFilter(registration.getFilter(), null, registration.getInitParameters(),
                EnumSet.of(DispatcherType.REQUEST), registration.getUrlPatterns().toArray(String[]::new));
    }

    MockHttpServletResponse raw(String path, String token, String address, String body) {
        // 生产里 DispatcherServlet 映射在 /，servletPath 就是完整路径；XssFilter 按它排除。
        MockHttpServletRequestBuilder request = post(path).servletPath(path).contentType(MediaType.APPLICATION_JSON)
                .header("X-Real-IP", address);
        if (body != null) request.content(body.getBytes(StandardCharsets.UTF_8));
        if (token != null) request.header("Authorization", "Bearer " + token);
        try {
            return mvc.perform(request).andReturn().getResponse();
        } catch (Exception failure) {
            throw new AssertionError(failure);
        }
    }

    JSONObject call(String path, String token, Object body) {
        return call(path, token, "203.0.113.1", body);
    }

    JSONObject call(String path, String token, String address, Object body) {
        MockHttpServletResponse response = raw(path, token, address, body == null ? null : JSON.toJSONString(body));
        return JSON.parseObject(new String(response.getContentAsByteArray(), StandardCharsets.UTF_8));
    }

    JSONObject signIn(String phone, String password, String address) {
        return call(SIGN_IN, null, address, Map.of("phone", phone, "password", password));
    }

    @Override
    public void close() {
        context.close();
    }

    /** 全部日志（Lettuce 与 Netty 的 TRACE 除外：那一级会打印每条 Redis 报文）。 */
    static final class Logs implements AutoCloseable {
        private final Logger root = (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
        private final Map<Logger, Level> before = new HashMap<>();
        private final ListAppender<ILoggingEvent> appender = new ListAppender<>();

        Logs() {
            level(root, Level.DEBUG);
            for (String name : List.of("com.chengyinhub", "org.springframework", "com.alibaba.druid", "druid.sql")) {
                level((Logger) LoggerFactory.getLogger(name), Level.TRACE);
            }
            for (String name : List.of("io.netty", "io.lettuce")) level((Logger) LoggerFactory.getLogger(name), Level.DEBUG);
            appender.start();
            root.addAppender(appender);
        }

        private void level(Logger logger, Level level) {
            before.put(logger, logger.getLevel());
            logger.setLevel(level);
        }

        String text() {
            StringBuilder text = new StringBuilder();
            for (ILoggingEvent event : List.copyOf(appender.list)) {
                text.append(event.getLoggerName()).append(' ').append(event.getFormattedMessage()).append('\n');
                if (event.getThrowableProxy() != null) text.append(ThrowableProxyUtil.asString(event.getThrowableProxy()));
            }
            return text.toString();
        }

        @Override
        public void close() {
            root.detachAppender(appender);
            before.forEach(Logger::setLevel);
        }
    }

    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @ImportAutoConfiguration({Jackson2AutoConfiguration.class, HttpMessageConvertersAutoConfiguration.class})
    @Import({SecurityConfig.class, PermitAllUrlProperties.class, JwtAuthenticationTokenFilter.class,
            AuthenticationEntryPointImpl.class, FilterConfig.class, GlobalExceptionHandler.class,
            AppTokenService.class, PasswordSignInService.class, ApiPasswordSignInController.class})
    static class Web implements WebMvcConfigurer {
        @Autowired private ObjectProvider<ServerHttpMessageConvertersCustomizer> json;

        /** 与 Spring Boot 相同：转换器由 application.yml 的 preferred-json-mapper 决定，不用测试默认的 Jackson 3。 */
        @Override
        public void configureMessageConverters(HttpMessageConverters.ServerBuilder builder) {
            json.orderedStream().forEach(customizer -> customizer.customize(builder));
        }

        @Bean
        Jackson2ObjectMapperBuilderCustomizer applicationJson() {
            return new ApplicationConfig().jacksonObjectMapperCustomization();
        }

        @Bean
        Jackson2ObjectMapperBuilderCustomizer reviewedMediaOutput() {
            return new AppMediaOutputConfiguration(mock(AppMediaReferenceGuard.class)).reviewedMediaOutput();
        }

        @Bean TokenService tokenService() { return mock(TokenService.class); }
        @Bean UserDetailsService userDetailsService() { return username -> null; }
        @Bean LogoutSuccessHandlerImpl logoutSuccessHandler() { return mock(LogoutSuccessHandlerImpl.class); }
        // 上面几个替身类自己声明的依赖，容器仍会去找
        @Bean SysUserMapper sysUserMapper() { return mock(SysUserMapper.class); }
        @Bean SysPermissionService sysPermissionService() { return mock(SysPermissionService.class); }
        @Bean ISysRoleService sysRoleService() { return mock(ISysRoleService.class); }
        @Bean ISysMenuService sysMenuService() { return mock(ISysMenuService.class); }
        @Bean CorsFilter corsFilter() { return new CorsFilter(new UrlBasedCorsConfigurationSource()); }
    }
}
