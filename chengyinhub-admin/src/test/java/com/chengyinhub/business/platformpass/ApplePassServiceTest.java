package com.chengyinhub.business.platformpass;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.chengyinhub.business.appleiap.AppleNotificationRouter;
import com.chengyinhub.business.appleiap.WorkshopAppleIapService;
import com.chengyinhub.business.platformpass.mapper.PlatformPassMapper;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.bind.PropertySourcesPlaceholdersResolver;
import org.springframework.boot.context.properties.source.ConfigurationPropertySources;
import org.springframework.boot.convert.ApplicationConversionService;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.MutablePropertySources;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static com.chengyinhub.business.platformpass.AppleTestSigner.MONTH;
import static com.chengyinhub.business.platformpass.AppleTestSigner.purchase;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Apple 内购的拒绝规则与消息分发，验签用真实官方库 + 测试证书链。开通 / 退款的落库结果见 ApplePassMySqlIT。 */
class ApplePassServiceTest {
    private static final long MEMBER = 42L;
    private static final UUID CODE = UUID.fromString("c86278d4-c1eb-4db9-a024-e7c35954b5ef");
    private static final long NOW = System.currentTimeMillis();
    private static AppleTestSigner signer;

    private PlatformPassMapper mapper;
    private PlatformPassProperties props;
    private ApplePassService service;
    private WorkshopAppleIapService workshop;
    private AppleNotificationRouter router;

    @BeforeAll static void keys() { signer = new AppleTestSigner(); }

    @BeforeEach void setUp() {
        mapper = mock(PlatformPassMapper.class);
        props = signer.configure(new PlatformPassProperties());
        PlatformTransactionManager tm = mock(PlatformTransactionManager.class);
        when(tm.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        service = new ApplePassService(new PlatformPassService(mapper, props, tm), mapper, props, signer.verifier(props), tm);
        ReflectionTestUtils.setField(service, "contactlessStartEnabled", true);
        workshop = mock(WorkshopAppleIapService.class);
        router = new AppleNotificationRouter(service, workshop);
        when(mapper.lockAppleTransaction(anyString())).thenReturn(Map.of("revoked", 0L, "state_signed_at", 0L));
        when(mapper.selectMemberIdByAppleAccountCode(CODE.toString())).thenReturn(MEMBER);
        when(mapper.selectPlanByCode(anyString())).thenReturn(Map.of("id", 1L, "valid_days", 30));
    }

    private String refusal(Map<String, Object> transaction, int status) {
        PlatformPassException e = assertThrows(PlatformPassException.class,
                () -> service.deliver(MEMBER, signer.sign(transaction)));
        assertEquals(status, e.getHttpStatus());
        verify(mapper, never()).insertAppleOrder(any());
        return e.getReasonCode();
    }

    private static Map<String, Object> with(String field, Object value) {
        Map<String, Object> t = purchase("9001", MONTH, CODE, NOW - 5000);
        if (value == null) t.remove(field); else t.put(field, value);
        return t;
    }

    @Test void theRealApplicationYmlIsOffByDefaultAndBindsWithEmptyValues() throws Exception {
        PlatformPassProperties.Apple defaults = applicationYml(Map.of());
        assertFalse(defaults.isEnabled());
        assertFalse(defaults.isOpen());
        assertFalse(defaults.hasCredentials());
        assertTrue(defaults.getSandboxMemberIds().isEmpty());
        assertEquals(Set.of("USA"), defaults.getStorefronts());
        assertEquals("MONTH", defaults.planCodeOf("com.chengyinhub.chengyinApp.pass.month"));
        assertEquals("YEAR", defaults.planCodeOf("com.chengyinhub.chengyinApp.pass.year"));
        assertNull(defaults.planCodeOf(""));

        PlatformPassProperties.Apple filled = applicationYml(Map.of("PLATFORM_PASS_APPLE_ENABLED", "true",
                "PLATFORM_PASS_APPLE_BUNDLE_ID", "com.example.pass", "PLATFORM_PASS_APPLE_APP_APPLE_ID", "99",
                "PLATFORM_PASS_APPLE_ROOT_CERTIFICATE_PATHS", "/a.cer,/b.cer", "PLATFORM_PASS_APPLE_SANDBOX_MEMBER_IDS", "1,2"));
        assertTrue(filled.isEnabled() && filled.hasCredentials());
        assertEquals(List.of("/a.cer", "/b.cer"), filled.getRootCertificatePaths());
        assertEquals(Set.of(1L, 2L), filled.getSandboxMemberIds());
    }

    private static PlatformPassProperties.Apple applicationYml(Map<String, Object> environment) throws Exception {
        MutablePropertySources sources = new MutablePropertySources();
        sources.addLast(new MapPropertySource("environment", environment));
        for (PropertySource<?> source : new YamlPropertySourceLoader().load("application", new ClassPathResource("application.yml"))) {
            sources.addLast(source);
        }
        return new Binder(ConfigurationPropertySources.from(sources), new PropertySourcesPlaceholdersResolver(sources),
                ApplicationConversionService.getSharedInstance())
                .bind("platform-pass", Bindable.of(PlatformPassProperties.class)).get().getApple();
    }

    @Test void springBuildsAllBeansWithoutACycle() {
        try (AnnotationConfigApplicationContext context = new AnnotationConfigApplicationContext()) {
            context.registerBean(PlatformPassMapper.class, () -> mapper);
            context.registerBean(PlatformTransactionManager.class, ApplePassServiceTest::tm);
            context.registerBean(WorkshopAppleIapService.class, () -> workshop);
            context.register(PlatformPassProperties.class, PlatformPassService.class, ApplePassSignedData.class,
                    ApplePassService.class, AppleNotificationRouter.class);
            context.refresh();
            assertEquals(false, context.getBean(ApplePassService.class).offer(null, "USA").get("available"));
        }
    }

    @Test void logsNeverContainTheSignedTransactionOrTheAccountCode() {
        Logger root = (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
        ListAppender<ILoggingEvent> lines = new ListAppender<>();
        lines.start();
        root.addAppender(lines);
        String jws = signer.sign(with("price", 1990L));
        try {
            when(mapper.insertAppleTransaction(anyString())).thenThrow(new IllegalStateException("Parameters: " + CODE + " " + jws));
            assertThrows(PlatformPassException.class, () -> service.deliver(MEMBER, jws));
            assertThrows(PlatformPassException.class, () -> service.deliver(MEMBER, jws + "x"));
        } finally {
            root.detachAppender(lines);
        }
        assertFalse(lines.list.isEmpty());
        for (ILoggingEvent line : lines.list) {
            String text = line.getFormattedMessage() + (line.getThrowableProxy() == null ? "" : line.getThrowableProxy().getMessage());
            assertFalse(text.contains(CODE.toString()) || text.contains(jws.substring(0, 40)), line.getLoggerName());
        }
    }

    @Test void switchOffSellsNothingAndRefusesDeliveryAsRetryable() {
        props.getApple().setEnabled(false);
        Map<String, Object> offer = service.offer(MEMBER, "USA");
        assertEquals(false, offer.get("available"));
        assertEquals("APPLE_PASS_DISABLED", offer.get("reasonCode"));
        assertEquals(List.of(), offer.get("products"));
        assertNull(offer.get("appAccountToken"));
        assertEquals("APPLE_PASS_DISABLED", refusal(with("price", 1990L), 503));
        verifyNoInteractions(mapper);
    }

    @Test void offerShowsProductsOnlyInListedStorefrontsAndNeverAPrice() {
        when(mapper.selectAppleAccountCode(MEMBER)).thenReturn(null, CODE.toString());
        Map<String, Object> offer = service.offer(MEMBER, "usa");
        assertEquals(true, offer.get("available"));
        assertNull(offer.get("reasonCode"));
        assertEquals(CODE.toString(), offer.get("appAccountToken"));
        assertEquals(List.of(Map.of("planCode", "MONTH", "productId", MONTH, "validDays", 30L),
                Map.of("planCode", "YEAR", "productId", AppleTestSigner.YEAR, "validDays", 30L)), offer.get("products"));
        verify(mapper).insertAppleAccountCode(eq(MEMBER), anyString());

        Map<String, Object> guest = service.offer(null, "USA");
        assertEquals(true, guest.get("available"));
        assertNull(guest.get("appAccountToken"));
        for (String storefront : new String[]{"CHN", "", null}) {
            Map<String, Object> closed = service.offer(77L, storefront);
            assertEquals(false, closed.get("available"));
            assertEquals("APPLE_STOREFRONT_NOT_SUPPORTED", closed.get("reasonCode"));
            assertEquals(List.of(), closed.get("products"));
        }
        verify(mapper, never()).insertAppleAccountCode(eq(77L), anyString());
    }

    @Test void untilSalesOpenOnlyListedMembersAreOffered() {
        props.getApple().setOpen(false);
        props.getApple().setSandboxMemberIds(Set.of(MEMBER));
        when(mapper.selectAppleAccountCode(MEMBER)).thenReturn(null, CODE.toString());
        Map<String, Object> listed = service.offer(MEMBER, "USA");
        assertEquals(true, listed.get("available"));
        assertEquals(CODE.toString(), listed.get("appAccountToken"));
        assertEquals(2, ((List<?>) listed.get("products")).size());
        assertEquals("APPLE_STOREFRONT_NOT_SUPPORTED", service.offer(MEMBER, "CHN").get("reasonCode"));
        for (Long other : new Long[]{77L, null}) {
            Map<String, Object> closed = service.offer(other, "USA");
            assertEquals(false, closed.get("available"));
            assertEquals("APPLE_PASS_NOT_OPEN", closed.get("reasonCode"));
            assertEquals(List.of(), closed.get("products"));
            assertNull(closed.get("appAccountToken"));
        }
        verify(mapper, never()).insertAppleAccountCode(eq(77L), anyString());
        props.getApple().setEnabled(false);
        assertEquals("APPLE_PASS_DISABLED", service.offer(MEMBER, "USA").get("reasonCode"));
    }

    /** 开局开关没开：买了也开不了局，名单内的审核账号、测试员也不出售；已有的账号码照给，恢复购买要用。 */
    @Test void whileContactlessStartIsOffNobodyIsOfferedThePass() {
        ReflectionTestUtils.setField(service, "contactlessStartEnabled", false);
        when(mapper.selectAppleAccountCode(MEMBER)).thenReturn(CODE.toString());
        props.getApple().setSandboxMemberIds(Set.of(MEMBER));
        for (boolean open : new boolean[]{true, false}) {
            props.getApple().setOpen(open);
            for (Long who : new Long[]{MEMBER, 77L, null}) {
                Map<String, Object> closed = service.offer(who, "USA");
                assertEquals(false, closed.get("available"));
                assertEquals("APPLE_PASS_NOT_OPEN", closed.get("reasonCode"));
                assertEquals(List.of(), closed.get("products"));
                assertEquals(MEMBER == (who == null ? 0 : who) ? CODE.toString() : null, closed.get("appAccountToken"));
            }
        }
        verify(mapper, never()).insertAppleAccountCode(anyLong(), anyString());
    }

    @Test void missingCertificatesOrProductsNeverOfferASale() {
        props.getApple().setProducts(Map.of());
        assertEquals("APPLE_PRODUCTS_NOT_CONFIGURED", service.offer(null, "USA").get("reasonCode"));
        PlatformPassProperties broken = signer.configure(new PlatformPassProperties());
        broken.getApple().setRootCertificatePaths(List.of("/nonexistent/root.cer"));
        ApplePassService unready = new ApplePassService(mock(PlatformPassService.class), mapper, broken,
                signer.verifier(broken), mock(PlatformTransactionManager.class));
        ReflectionTestUtils.setField(unready, "contactlessStartEnabled", true);
        assertEquals("APPLE_NOT_CONFIGURED", unready.offer(null, "USA").get("reasonCode"));
        assertEquals("APPLE_TEMPORARY", assertThrows(PlatformPassException.class,
                () -> unready.deliver(MEMBER, signer.sign(with("price", 1L)))).getReasonCode());
    }

    @Test void wrongBundleProductTypeOwnershipOrQuantityIsInvalid() {
        for (Map<String, Object> bad : List.of(with("bundleId", "com.example.other"), with("productId", "test.pass.week"),
                with("type", "Non-Consumable"), with("type", "Consumable"), with("inAppOwnershipType", "FAMILY_SHARED"),
                with("quantity", 2), with("environment", "Xcode"), with("transactionId", "abc"),
                with("transactionId", null), with("purchaseDate", null))) {
            assertEquals("APPLE_TRANSACTION_INVALID", refusal(bad, 422), bad.toString());
        }
    }

    @Test void unsignedTamperedOrForeignSignaturesAreInvalid() {
        String good = signer.sign(with("price", 1990L));
        String[] parts = good.split("\\.");
        String forged = new AppleTestSigner().sign(with("price", 1990L)); // 同形状，别的根
        for (String bad : new String[]{null, "", "not.a.jws", "eyJhbGciOiJub25lIn0.e30.", forged, "x".repeat(131_073),
                parts[0] + "." + signer.sign(with("productId", AppleTestSigner.YEAR)).split("\\.")[1] + "." + parts[2]}) {
            PlatformPassException e = assertThrows(PlatformPassException.class, () -> service.deliver(MEMBER, bad));
            assertEquals("APPLE_TRANSACTION_INVALID", e.getReasonCode());
        }
        verify(mapper, never()).insertAppleOrder(any());
    }

    @Test void codeOfAnotherOrUnknownMemberIsAlwaysAnotherAccount() {
        when(mapper.selectMemberIdByAppleAccountCode(CODE.toString())).thenReturn(43L, (Long) null);
        assertEquals("APPLE_PASS_OTHER_ACCOUNT", refusal(with("price", 1990L), 409));
        assertEquals("APPLE_PASS_OTHER_ACCOUNT", refusal(with("price", 1990L), 409));
    }

    @Test void sandboxIsRefusedUnlessTheMemberIsListed() {
        assertEquals("APPLE_SANDBOX_NOT_ALLOWED", refusal(with("environment", "Sandbox"), 403));
        props.getApple().setSandboxMemberIds(Set.of(43L));
        assertEquals("APPLE_SANDBOX_NOT_ALLOWED", refusal(with("environment", "Sandbox"), 403));
    }

    @Test void unexpectedFailuresAskTheAppToTryAgain() {
        when(mapper.insertAppleTransaction(anyString())).thenThrow(new org.springframework.dao.CannotAcquireLockException("x"));
        assertEquals("APPLE_TEMPORARY", refusal(with("price", 1990L), 503));
    }

    // ------------------------------------------------------------------ 消息分发

    @Test void testAndUnusedMessagesAreAnswered200WithoutAnyWrite() {
        for (String type : List.of("TEST", "CONSUMPTION_REQUEST", "REFUND_DECLINED", "SUBSCRIBED", "SOMETHING_NEW")) {
            Map<String, Object> inner = "TEST".equals(type) ? null : with("price", 1L);
            assertEquals("IGNORED", router.route(signer.notification(type, UUID.randomUUID().toString(), inner)).get("state"));
        }
        verifyNoInteractions(mapper, workshop);
    }

    @Test void otherProductsGoToCreatorGoodsUnchanged() {
        Map<String, Object> goods = with("productId", "template.v1");
        goods.put("type", "Non-Consumable");
        when(workshop.notification(anyString())).thenReturn(Map.of("state", "APPLIED"));
        for (String type : List.of("ONE_TIME_CHARGE", "REFUND", "REVOKE", "REFUND_REVERSED")) {
            String raw = signer.notification(type, UUID.randomUUID().toString(), goods);
            assertEquals("APPLIED", router.route(raw).get("state"));
            verify(workshop).notification(raw);
        }
        verify(mapper, never()).insertAppleNotification(any(), any(), any(), any());
    }

    @Test void creatorGoodsStillDecideWhenPassesAreNotConfiguredOrCannotVerify() {
        when(workshop.notification(anyString())).thenReturn(Map.of("state", "APPLIED"));
        assertEquals("APPLIED", router.route("signed-for-another-app").get("state"));
        props.getApple().setBundleId("");
        assertEquals("APPLIED", router.route(signer.notification("TEST", UUID.randomUUID().toString(), null)).get("state"));
    }

    @Test void messageThatCannotBeStoredOrIsSwitchedOffIsNon2xxSoAppleRetries() {
        String charge = signer.notification("ONE_TIME_CHARGE", UUID.randomUUID().toString(), with("price", 1990L));
        when(mapper.insertAppleNotification(any(), any(), any(), any())).thenThrow(new IllegalStateException("db"));
        ServiceException failed = assertThrows(ServiceException.class, () -> router.route(charge));
        assertEquals("APPLE_TEMPORARY", failed.getMessage());
        assertEquals(503, failed.getCode());
        props.getApple().setEnabled(false);
        assertEquals("APPLE_PASS_DISABLED", assertThrows(ServiceException.class, () -> router.route(charge)).getMessage());
        verifyNoInteractions(workshop);
    }

    // ------------------------------------------------------------------ 自有退款入口与小程序

    @Test void ownRefundStepsRefuseAppleOrders() {
        PlatformPassService pass = new PlatformPassService(mapper, props, tm());
        Map<String, Object> order = new HashMap<>(Map.of("id", 10L, "order_no", "PPO1", "member_id", MEMBER,
                "channel", "APPLE", "status", 1, "price_fen", 0, "review_status", 1));
        when(mapper.selectOrderByNo("PPO1")).thenReturn(order);
        when(mapper.selectOrderByNoForUpdate("PPO1")).thenReturn(order);
        for (org.junit.jupiter.api.function.Executable step : List.<org.junit.jupiter.api.function.Executable>of(
                () -> pass.applyRefund(MEMBER, "PPO1", "x"), () -> pass.requestRefund("PPO1", "admin", "x"),
                () -> pass.reviewRefund("PPO1", "admin", true, "x"), () -> pass.reviewRefund("PPO1", "admin", false, "x"))) {
            assertEquals("APPLE_REFUND_VIA_APPLE", assertThrows(PlatformPassException.class, step).getReasonCode());
        }
        verify(mapper, never()).requestReview(anyLong(), any(), any());
        verify(mapper, never()).markRefundRequested(anyLong(), any(), any(), any(), any());
    }

    @Test void appleSwitchDoesNotOpenMiniProgramSales() {
        PlatformPassService pass = new PlatformPassService(mapper, props, tm());
        Map<String, Object> overview = pass.overview(null);
        assertEquals(Map.of("enabled", false, "unavailableReason", "PLATFORM_PASS_DISABLED"), overview);
        for (String channel : List.of("XPAY", "JSAPI")) {
            assertEquals("PLATFORM_PASS_DISABLED", assertThrows(PlatformPassException.class,
                    () -> pass.createOrder(MEMBER, "MONTH", channel, "request-0001")).getReasonCode());
        }
        props.setEnabled(true);
        assertEquals("CHANNEL_INVALID", assertThrows(PlatformPassException.class,
                () -> pass.createOrder(MEMBER, "MONTH", "APPLE", "request-0001")).getReasonCode());
        // 什么都没配时，关闭状态的返回与原来逐字一致
        assertEquals(Map.of("enabled", false, "unavailableReason", "PLATFORM_PASS_DISABLED"),
                new PlatformPassService(mapper, new PlatformPassProperties(), tm()).overview(MEMBER));
    }

    private static PlatformTransactionManager tm() {
        PlatformTransactionManager tm = mock(PlatformTransactionManager.class);
        when(tm.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        return tm;
    }
}
