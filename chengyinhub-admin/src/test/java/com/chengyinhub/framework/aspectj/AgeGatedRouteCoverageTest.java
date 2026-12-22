package com.chengyinhub.framework.aspectj;

import java.io.IOException;
import java.lang.reflect.Constructor;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.dto.TeamEventCommand;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.common.annotation.AgeGated;
import com.chengyinhub.common.core.domain.entity.AppUser;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.enums.AgeGatedFeature;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 年龄门禁覆盖:每条与已门禁接口"同一效果"的 App 路由都必须门禁,或列在 {@link #OPEN_QUESTIONS} 等业主拍板。
 * 新增一条同效果但未门禁的路由,{@link #everyRouteWithAGatedEffectIsGatedOrAnOpenQuestion} 会失败。
 */
class AgeGatedRouteCoverageTest
{
    private static final long TEEN = 9L;
    private static final long ADULT = 1L;
    private static final long UNRECORDED = 2L;

    /** 注解门禁的路由(类、方法、功能)。 */
    private static final Object[][] ANNOTATED = {
        { ApiClubController.class, "join", AgeGatedFeature.CLUB_JOIN },
        { ApiRegistrationController.class, "createRegistration", AgeGatedFeature.EVENT_REGISTRATION },
        { ApiMarketingGroupCheckoutController.class, "create", AgeGatedFeature.EVENT_REGISTRATION },
        { ApiOfficialEventController.class, "signup", AgeGatedFeature.EVENT_REGISTRATION },
        { ApiRegistrationController.class, "pay", AgeGatedFeature.PAID_ORDER },
        { ApiRegistrationController.class, "payApp", AgeGatedFeature.PAID_ORDER },
        { ApiRegistrationController.class, "payWeb", AgeGatedFeature.PAID_ORDER },
        { ApiMarketingProductController.class, "pay", AgeGatedFeature.PAID_ORDER },
        { ApiPlatformPassController.class, "create", AgeGatedFeature.PAID_ORDER },
        { ApiPlatformPassController.class, "pay", AgeGatedFeature.PAID_ORDER },
        { ApiWorkshopController.class, "purchase", AgeGatedFeature.PAID_ORDER },
        { ApiWorkshopController.class, "pay", AgeGatedFeature.PAID_ORDER },
        { ApiClubMembershipController.class, "renew", AgeGatedFeature.PAID_ORDER },
        { ApiClubMembershipController.class, "resumeInvoice", AgeGatedFeature.PAID_ORDER },
        { ApiHostTipController.class, "prepare", AgeGatedFeature.PAID_ORDER },
        { ApiImController.class, "start", AgeGatedFeature.DM_NON_CONNECTION },
        { ApiRoamShareController.class, "publish", AgeGatedFeature.PUBLIC_LOCATION },
        { ApiMerchantClaimController.class, "submit", AgeGatedFeature.MERCHANT_SIDE },
        { ApiMerchantController.class, "merchantRegistration", AgeGatedFeature.MERCHANT_SIDE },
        { ApiMerchantOperatorController.class, "accept", AgeGatedFeature.MERCHANT_SIDE },
        { ApiTemplateController.class, "publish", AgeGatedFeature.STUDIO_PUBLISH },
        { ApiTemplateController.class, "submitTemplateToMarket", AgeGatedFeature.STUDIO_PUBLISH },
    };

    /** 方法体内按参数门禁(只拦有该效果的分支),各有专门用例。 */
    private static final List<String> BODY_GATED = List.of(
            "ApiImController#send", "ApiRoamController#changePresenceVisibility",
            "ApiOfficialEventController#signupCommand", "ApiTemplateController#updateTemplateLibraryStatus");

    /** 同效果、未门禁、需要业主拍板的路由(问题写在 PR 描述里)。拍板门禁后从这里移走。 */
    private static final Map<String, String> OPEN_QUESTIONS = new LinkedHashMap<>();
    static
    {
        OPEN_QUESTIONS.put("ApiActivityController#publish", "do user activities count as studio publish?");
        OPEN_QUESTIONS.put("ApiCoopController#handle", "accepting a coop invite opens a 1:1 chat between contract parties: is that a connection?");
        OPEN_QUESTIONS.put("ApiCoopController#contact", "coop contract parties chat: is that a connection?");
        OPEN_QUESTIONS.put("ApiCoopController#depositCreate", "club/merchant deposit: does PAID_ORDER cover business payers?");
        OPEN_QUESTIONS.put("ApiCoopController#depositCreateApp", "same as depositCreate");
        OPEN_QUESTIONS.put("ApiMerchantCommerceController#createOrder", "merchant staff paying for the shop: PAID_ORDER or MERCHANT_SIDE?");
    }

    /** 产生被门禁效果的服务调用(出现在路由方法体内即视为同效果)。 */
    private static final Map<AgeGatedFeature, List<String>> EFFECT_MARKERS = new LinkedHashMap<>();
    static
    {
        EFFECT_MARKERS.put(AgeGatedFeature.DM_NON_CONNECTION, List.of("imService.startSingle(", "imService.send("));
        EFFECT_MARKERS.put(AgeGatedFeature.CLUB_JOIN, List.of("clubMemberService.requestJoin(", "joinCore("));
        EFFECT_MARKERS.put(AgeGatedFeature.EVENT_REGISTRATION, List.of("registrationCheckoutService.createOrReplay(",
                "groupCheckoutService.create(", "officialEventService.signup(", "commandReceipts.execute(uid(), \"SIGNUP\""));
        EFFECT_MARKERS.put(AgeGatedFeature.PAID_ORDER, List.of("registrationCheckoutService.retryPayment(",
                "registrationCheckoutService.retryNativePayment(", "purchaseService.prepareCashPayment(",
                "service.preparePayment(", "service.createOrder(", "workshop.purchase(", "workshop.preparePayment(",
                "clubMembershipService.renew(", "clubMembershipService.resumeInvoice(", "hostTipService.prepare(",
                "coopInviteService.prepareDeposit(", "commerceService.createOrder("));
        EFFECT_MARKERS.put(AgeGatedFeature.PUBLIC_LOCATION, List.of("snapshotService.publish(",
                "updatePresenceVisibility(sid, memberId, true)"));
        EFFECT_MARKERS.put(AgeGatedFeature.MERCHANT_SIDE, List.of("claimService.submit(",
                "mmsMerchantService.insertMmsMerchant(", "merchantOperatorService.accept("));
        EFFECT_MARKERS.put(AgeGatedFeature.STUDIO_PUBLISH, List.of("publishOnce(",
                "templatePublishService.submitTemplateToMarket(", "templatePublishService.updateTemplateLibraryStatus("));
    }

    private static final Path API_SOURCES = Paths.get("src/main/java/com/chengyinhub/web/controller/api");

    @AfterEach
    void clearLogin()
    {
        SecurityContextHolder.clearContext();
    }

    @Test
    void annotatedRoutesCarryTheirFeature()
    {
        for (Object[] row : ANNOTATED)
        {
            Method method = route((Class<?>) row[0], (String) row[1]);
            AgeGated gated = method.getAnnotation(AgeGated.class);
            assertNotNull(gated, row[0] + "#" + row[1]);
            assertEquals(row[2], gated.value(), row[0] + "#" + row[1]);
        }
    }

    @Test
    void annotatedRoutesRefuseMinorBandsAndPassAdultsAndUnrecordedAccounts() throws Exception
    {
        for (Object[] row : ANNOTATED)
        {
            Class<?> type = (Class<?>) row[0];
            Method method = route(type, (String) row[1]);
            Object proxy = proxied(newController(type));
            String label = type.getSimpleName() + "#" + method.getName();
            assertTrue(deniedByAge(() -> invokeWithDefaults(proxy, method, TEEN)), label + " teen");
            assertFalse(deniedByAge(() -> invokeWithDefaults(proxy, method, ADULT)), label + " adult");
            assertFalse(deniedByAge(() -> invokeWithDefaults(proxy, method, UNRECORDED)), label + " unrecorded");
        }
    }

    @Test
    void presenceVisibilityGatesOnlyTurningItOn()
    {
        ApiRoamController roam = withGate(new ApiRoamController());
        login(TEEN);
        assertTrue(deniedByAge(() -> roam.changePresenceVisibility("5", true, "roam-presence-v1")));
        assertFalse(deniedByAge(() -> roam.changePresenceVisibility("5", false, null)));
        for (long caller : new long[] { ADULT, UNRECORDED })
        {
            login(caller);
            assertFalse(deniedByAge(() -> roam.changePresenceVisibility("5", true, "roam-presence-v1")));
        }
    }

    @Test
    void officialSignupCommandGatesOnlyTheSignupAction()
    {
        ApiOfficialEventController events = withGate(new ApiOfficialEventController());
        login(TEEN);
        assertTrue(deniedByAge(() -> events.signupCommand(command("signup"))));
        assertFalse(deniedByAge(() -> events.signupCommand(command("attendance-claim"))));
        for (long caller : new long[] { ADULT, UNRECORDED })
        {
            login(caller);
            assertFalse(deniedByAge(() -> events.signupCommand(command("signup"))));
        }
    }

    @Test
    void templateLibraryStatusGatesOnlyRelisting()
    {
        ApiTemplateController templates = withGate(new ApiTemplateController());
        login(TEEN);
        assertTrue(deniedByAge(() -> templates.updateTemplateLibraryStatus("3", "1", null)));
        assertFalse(deniedByAge(() -> templates.updateTemplateLibraryStatus("3", "3", null)));
        assertFalse(deniedByAge(() -> templates.updateTemplateLibraryStatus("3", "2", null)));
        for (long caller : new long[] { ADULT, UNRECORDED })
        {
            login(caller);
            assertFalse(deniedByAge(() -> templates.updateTemplateLibraryStatus("3", "1", null)));
        }
    }

    @Test
    void everyRouteWithAGatedEffectIsGatedOrAnOpenQuestion() throws IOException
    {
        TreeSet<String> ungated = new TreeSet<>();
        TreeSet<String> seen = new TreeSet<>();
        try (Stream<Path> files = Files.list(API_SOURCES))
        {
            for (Path file : (Iterable<Path>) files.filter(p -> p.toString().endsWith("Controller.java")).sorted()::iterator)
            {
                String simple = file.getFileName().toString().replace(".java", "");
                Class<?> type;
                try
                {
                    type = Class.forName("com.chengyinhub.web.controller.api." + simple);
                }
                catch (ClassNotFoundException notAClass)
                {
                    continue;
                }
                String source = Files.readString(file);
                for (Method method : type.getDeclaredMethods())
                {
                    if (!isRoute(method))
                    {
                        continue;
                    }
                    String body = bodiesOf(source, method.getName());
                    List<AgeGatedFeature> effects = new ArrayList<>();
                    EFFECT_MARKERS.forEach((feature, markers) -> {
                        if (markers.stream().anyMatch(body::contains)) effects.add(feature);
                    });
                    if (effects.isEmpty())
                    {
                        continue;
                    }
                    String key = simple + "#" + method.getName();
                    seen.add(key);
                    boolean gated = method.isAnnotationPresent(AgeGated.class) || body.contains("ageGate.checkCurrentMember(");
                    if (!gated && !OPEN_QUESTIONS.containsKey(key))
                    {
                        ungated.add(key + " " + effects);
                    }
                    if (gated && OPEN_QUESTIONS.containsKey(key))
                    {
                        ungated.add(key + " is gated now: remove it from OPEN_QUESTIONS");
                    }
                }
            }
        }
        assertTrue(ungated.isEmpty(), "route with an age-gated effect but no gate: " + ungated);
        for (String key : OPEN_QUESTIONS.keySet())
        {
            assertTrue(seen.contains(key), "OPEN_QUESTIONS entry no longer has the effect: " + key);
        }
        for (String key : BODY_GATED)
        {
            assertTrue(seen.contains(key), "body-gated route lost its effect marker: " + key);
        }
        for (Object[] row : ANNOTATED)
        {
            String key = ((Class<?>) row[0]).getSimpleName() + "#" + row[1];
            assertTrue(seen.contains(key), "annotated route has no effect marker (update EFFECT_MARKERS): " + key);
        }
    }

    // ---------------------------------------------------------------- helpers

    private static boolean isRoute(Method method)
    {
        return method.isAnnotationPresent(PostMapping.class) || method.isAnnotationPresent(GetMapping.class)
                || method.isAnnotationPresent(PutMapping.class) || method.isAnnotationPresent(DeleteMapping.class)
                || method.isAnnotationPresent(PatchMapping.class) || method.isAnnotationPresent(RequestMapping.class);
    }

    private static final Pattern MEMBER_START = Pattern.compile("(?m)^    (?:@|public |protected |private |/\\*\\*|//)");

    /** 同名方法(含重载)的方法体,按 4 空格缩进的成员边界切分。 */
    private static String bodiesOf(String source, String name)
    {
        StringBuilder out = new StringBuilder();
        Matcher decl = Pattern.compile("(?m)^    (?:public|protected|private)[^;=\\n]*?\\b" + Pattern.quote(name) + "\\s*\\(")
                .matcher(source);
        while (decl.find())
        {
            Matcher next = MEMBER_START.matcher(source);
            int end = next.find(decl.end()) ? next.start() : source.length();
            out.append(source, decl.start(), end).append('\n');
        }
        return out.toString();
    }

    private static Method route(Class<?> type, String name)
    {
        return Arrays.stream(type.getDeclaredMethods())
                .filter(m -> m.getName().equals(name) && isRoute(m))
                .findFirst().orElseThrow(() -> new AssertionError(type.getSimpleName() + "#" + name + " is not a route"));
    }

    private static AgeGateAspect gate()
    {
        UmsMemberMapper mapper = mock(UmsMemberMapper.class);
        when(mapper.selectAgeRecordById(TEEN)).thenReturn(record("TEEN_EARLY"));
        when(mapper.selectAgeRecordById(ADULT)).thenReturn(record("ADULT"));
        when(mapper.selectAgeRecordById(UNRECORDED)).thenReturn(record(null));
        @SuppressWarnings("unchecked")
        ObjectProvider<UmsMemberMapper> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(mapper);
        return new AgeGateAspect(provider, false);
    }

    private static UmsMember record(String band)
    {
        UmsMember member = new UmsMember();
        member.setAgeBand(band);
        return member;
    }

    private static <T> T withGate(T controller)
    {
        ReflectionTestUtils.setField(controller, "ageGate", gate());
        return controller;
    }

    private static Object proxied(Object target)
    {
        AspectJProxyFactory factory = new AspectJProxyFactory(target);
        factory.setProxyTargetClass(true);
        factory.addAspect(gate());
        return factory.getProxy();
    }

    private static Object newController(Class<?> type) throws Exception
    {
        Constructor<?> ctor = Arrays.stream(type.getConstructors())
                .min((a, b) -> Integer.compare(a.getParameterCount(), b.getParameterCount()))
                .orElseThrow();
        Object[] args = Arrays.stream(ctor.getParameterTypes()).map(p -> p.isPrimitive() ? null : mock(p)).toArray();
        return ctor.newInstance(args);
    }

    private static void invokeWithDefaults(Object target, Method method, long caller) throws Throwable
    {
        login(caller);
        Object[] args = Arrays.stream(method.getParameterTypes()).map(AgeGatedRouteCoverageTest::defaultValue).toArray();
        try
        {
            target.getClass().getMethod(method.getName(), method.getParameterTypes()).invoke(target, args);
        }
        catch (InvocationTargetException e)
        {
            throw e.getCause();
        }
    }

    private static Object defaultValue(Class<?> type)
    {
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }

    private static TeamEventCommand command(String action)
    {
        TeamEventCommand command = new TeamEventCommand();
        command.setAction(action);
        command.setTargetId(7L);
        return command;
    }

    private static void login(long memberId)
    {
        AppUser user = new AppUser();
        user.setUserId(memberId);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(new LoginAppUser(user), null, List.of()));
    }

    private interface Call
    {
        void run() throws Throwable;
    }

    /** true = 被年龄门禁拒绝;其它结果(成功、业务报错、空依赖异常)都算"过了门禁"。 */
    private static boolean deniedByAge(Call call)
    {
        try
        {
            call.run();
            return false;
        }
        catch (ServiceException e)
        {
            return AgeGateAspect.DENIED_MESSAGE.equals(e.getMessage());
        }
        catch (Throwable other)
        {
            return false;
        }
    }
}
