package com.chengyinhub.web.controller.business;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import org.aspectj.lang.JoinPoint;
import org.aspectj.lang.Signature;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.beans.factory.config.ConfigurableListableBeanFactory;
import org.springframework.context.support.StaticApplicationContext;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.access.expression.method.DefaultMethodSecurityExpressionHandler;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authorization.method.AuthorizationManagerBeforeMethodInterceptor;
import org.springframework.security.authorization.method.PreAuthorizeAuthorizationManager;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.servlet.HandlerMapping;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.service.impl.ChatRevisionRetentionService;
import com.chengyinhub.common.annotation.Log;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.domain.entity.AppUser;
import com.chengyinhub.common.core.domain.entity.SysUser;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.domain.model.LoginUser;
import com.chengyinhub.framework.aspectj.LogAspect;
import com.chengyinhub.framework.manager.AsyncManager;
import com.chengyinhub.framework.web.service.PermissionService;
import com.chengyinhub.system.domain.SysOperLog;
import com.chengyinhub.system.service.ISysOperLogService;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 客服查看消息修改记录的路由:权限单列、真按 {@code @ss.hasPermi} 判定(会员登录进不来),操作日志只有消息 id。
 */
class BusinessImRevisionRouteTest
{
    private static final String SECRET = "private old text of the sender";
    private static final long MESSAGE = 4242L;

    private final List<SysOperLog> persisted = new ArrayList<>();
    private ChatRevisionRetentionService revisions;
    private BusinessImController controller;
    private ScheduledExecutorService originalExecutor;
    private ConfigurableListableBeanFactory originalBeanFactory;

    @BeforeEach
    void setUp() throws Exception
    {
        revisions = mock(ChatRevisionRetentionService.class);
        Map<String, Object> view = new LinkedHashMap<>();
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("previousContent", SECRET);
        row.put("newContent", SECRET + " edited");
        view.put("messageId", MESSAGE);
        view.put("revisions", List.of(row));
        when(revisions.listForSupport(eq(MESSAGE), any(Date.class))).thenReturn(view);
        controller = new BusinessImController();
        ReflectionTestUtils.setField(controller, "revisionService", revisions);

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/business/im/messages/" + MESSAGE + "/revisions");
        request.setAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE, "/business/im/messages/{messageId}/revisions");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));

        Class<?> springUtils = com.chengyinhub.common.utils.spring.SpringUtils.class;
        originalBeanFactory = (ConfigurableListableBeanFactory) ReflectionTestUtils.getField(springUtils, "beanFactory");
        ConfigurableListableBeanFactory beanFactory = mock(ConfigurableListableBeanFactory.class);
        ISysOperLogService operLogService = mock(ISysOperLogService.class);
        when(beanFactory.getBean(ISysOperLogService.class)).thenReturn(operLogService);
        doAnswer(call -> persisted.add(call.getArgument(0))).when(operLogService).insertOperlog(any(SysOperLog.class));
        ReflectionTestUtils.setField(springUtils, "beanFactory", beanFactory);
        ScheduledExecutorService direct = mock(ScheduledExecutorService.class);
        when(direct.schedule(any(Runnable.class), anyLong(), any(TimeUnit.class))).thenAnswer(call -> {
            call.<Runnable>getArgument(0).run();
            return mock(ScheduledFuture.class);
        });
        originalExecutor = (ScheduledExecutorService) ReflectionTestUtils.getField(AsyncManager.me(), "executor");
        ReflectionTestUtils.setField(AsyncManager.me(), "executor", direct);
    }

    @AfterEach
    void tearDown()
    {
        ReflectionTestUtils.setField(AsyncManager.me(), "executor", originalExecutor);
        ReflectionTestUtils.setField(com.chengyinhub.common.utils.spring.SpringUtils.class, "beanFactory", originalBeanFactory);
        SecurityContextHolder.clearContext();
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void theRouteHasItsOwnPermissionAndALogWithoutBodies() throws Exception
    {
        Method method = route();
        assertEquals("@ss.hasPermi('business:im:revision')", method.getAnnotation(PreAuthorize.class).value());
        assertEquals("/messages/{messageId}/revisions", method.getAnnotation(GetMapping.class).value()[0]);
        Log log = method.getAnnotation(Log.class);
        assertFalse(log.isSaveResponseData());
        assertFalse(log.isSaveRequestData());
    }

    @Test
    void staffWithThePermissionSeesTheRevisions()
    {
        authenticate(staff("business:im:revision"));

        AjaxResult result = secured().revisions(MESSAGE);

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        assertTrue(JSON.toJSONString(result).contains(SECRET));
    }

    @Test
    void staffWithoutThePermissionAndMembersAreRefused()
    {
        authenticate(staff("business:im:list", "business:audit:list"));
        assertThrows(RuntimeException.class, () -> secured().revisions(MESSAGE));

        AppUser appUser = new AppUser();
        appUser.setUserName("member");
        authenticate(new LoginAppUser(7L, appUser));
        assertThrows(RuntimeException.class, () -> secured().revisions(MESSAGE), "会员登录永远进不来");

        SecurityContextHolder.clearContext();
        assertThrows(RuntimeException.class, () -> secured().revisions(MESSAGE));
        verify(revisions, never()).listForSupport(anyLong(), any());
    }

    @Test
    void everyCallIsLoggedWithTheMessageIdOnlyAndNoText() throws Exception
    {
        authenticate(staff("business:im:revision"));
        LogAspect aspect = new LogAspect();
        JoinPoint joinPoint = mock(JoinPoint.class);
        Signature signature = mock(Signature.class);
        when(signature.getName()).thenReturn("revisions");
        when(joinPoint.getSignature()).thenReturn(signature);
        when(joinPoint.getTarget()).thenReturn(controller);
        when(joinPoint.getArgs()).thenReturn(new Object[] { MESSAGE });
        Log log = route().getAnnotation(Log.class);

        aspect.doBefore(joinPoint, log);
        AjaxResult result = controller.revisions(MESSAGE);
        aspect.doAfterReturning(joinPoint, log, result);

        assertEquals(1, persisted.size());
        SysOperLog entry = persisted.get(0);
        assertEquals("messageId=" + MESSAGE, entry.getOperParam());
        assertNull(entry.getJsonResult());
        assertEquals("/business/im/messages/{messageId}/revisions", entry.getOperUrl());
        assertEquals("查看消息修改记录", entry.getTitle());
        assertFalse(JSON.toJSONString(entry).contains(SECRET), "日志里不能有原文");
    }

    private BusinessImController secured()
    {
        StaticApplicationContext context = new StaticApplicationContext();
        context.getBeanFactory().registerSingleton("ss", new PermissionService());
        context.refresh();
        DefaultMethodSecurityExpressionHandler handler = new DefaultMethodSecurityExpressionHandler();
        handler.setApplicationContext(context);
        PreAuthorizeAuthorizationManager manager = new PreAuthorizeAuthorizationManager();
        manager.setExpressionHandler(handler);
        ProxyFactory factory = new ProxyFactory(controller);
        factory.setProxyTargetClass(true);
        factory.addAdvice(AuthorizationManagerBeforeMethodInterceptor.preAuthorize(manager));
        return (BusinessImController) factory.getProxy();
    }

    private static Method route() throws Exception
    {
        return BusinessImController.class.getDeclaredMethod("revisions", Long.class);
    }

    private static LoginUser staff(String... permissions)
    {
        SysUser user = new SysUser();
        user.setUserId(9L);
        user.setUserName("support");
        return new LoginUser(9L, 1L, user, Set.of(permissions));
    }

    private static void authenticate(Object principal)
    {
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(principal, null, Collections.emptyList()));
    }
}
