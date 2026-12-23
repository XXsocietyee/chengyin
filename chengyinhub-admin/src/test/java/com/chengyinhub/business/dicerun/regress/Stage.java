package com.chengyinhub.business.dicerun.regress;

import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.common.core.domain.entity.AppUser;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.utils.spring.SpringUtils;
import com.chengyinhub.framework.config.AppMediaOutputConfiguration;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledExecutorService;
import javax.sql.DataSource;
import org.apache.ibatis.executor.Executor;
import org.apache.ibatis.mapping.MappedStatement;
import org.apache.ibatis.plugin.Interceptor;
import org.apache.ibatis.plugin.Intercepts;
import org.apache.ibatis.plugin.Invocation;
import org.apache.ibatis.plugin.Signature;
import org.apache.ibatis.session.ResultHandler;
import org.apache.ibatis.session.RowBounds;
import org.apache.ibatis.session.SqlSessionFactory;
import org.mockito.Mockito;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.jackson2.autoconfigure.Jackson2AutoConfiguration;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.core.type.classreading.MetadataReader;
import org.springframework.core.type.classreading.MetadataReaderFactory;
import org.springframework.core.type.filter.TypeFilter;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.http.converter.StringHttpMessageConverter;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * 把真的后端装起来:真的 Controller、Service、Mapper、XML、事务、JSON 序列化和统一报错。
 * 换掉的只有数据库(H2)、Redis(一个 Map)、时间、随机数,还有微信内容审核(一律通过,不出网)。
 */
final class Stage implements AutoCloseable {

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    @EnableConfigurationProperties
    @Import({Jackson2AutoConfiguration.class, AppMediaOutputConfiguration.class})
    @MapperScan(basePackages = "com.chengyinhub.**.mapper", lazyInitialization = "true")
    @ComponentScan(basePackages = "com.chengyinhub", excludeFilters = {@ComponentScan.Filter(type = FilterType.CUSTOM, classes = FromTests.class), @ComponentScan.Filter(type = FilterType.REGEX, pattern = {
            "com\\.chengyinhub\\.RuoYiApplication", "com\\.chengyinhub\\.framework\\.(config|aspectj\\.(?!AgeGateAspect).*|interceptor|manager|web\\.idempotency)(\\..*)?",
            "com\\.chengyinhub\\.web\\.(core|runner|task|job|health|interceptor)\\..*", "com\\.chengyinhub\\.quartz\\..*",
            "com\\.chengyinhub\\.generator\\..*", "com\\.chengyinhub\\.business\\.service\\.impl\\.WxContentSecurityServiceImpl",
            ".*(DatabaseSessionTimeZoneCheck|TimedStationDowntimeCompensator|ReconciliationJob)"})})
    static class Wiring {
        @Bean DataSource dataSource(FakeDb db) { return db.open(); }
        @Bean PlatformTransactionManager transactionManager(DataSource ds) { return new DataSourceTransactionManager(ds); }
        /** 三百多份 Mapper 的 XML 一个进程只读一次;里面没有二级缓存,查过什么不会带到下一份。 */
        private static SqlSessionFactory mappers;

        @Bean SqlSessionFactory sqlSessionFactory(DataSource ds, org.springframework.core.env.Environment env) throws Exception {
            if (mappers != null) return mappers;
            com.chengyinhub.framework.config.MyBatisConfig real = new com.chengyinhub.framework.config.MyBatisConfig();
            ReflectionTestUtils.setField(real, "env", env);
            SqlSessionFactory factory = real.sqlSessionFactory(ds);
            factory.getConfiguration().addInterceptor(new Who());
            return mappers = factory;
        }
        @Bean org.springframework.boot.jackson2.autoconfigure.Jackson2ObjectMapperBuilderCustomizer timeZone() {
            return new com.chengyinhub.framework.config.ApplicationConfig().jacksonObjectMapperCustomization();
        }
        @Bean static org.springframework.aop.Advisor deadlockRetryAdvisor() {
            return com.chengyinhub.framework.config.DeadlockRetryConfig.deadlockRetryAdvisor();
        }
        /** 后台任务当场跑完,不另开线程:先后才定得住。 */
        @Bean ThreadPoolTaskExecutor threadPoolTaskExecutor() {
            return new ThreadPoolTaskExecutor() {
                @Override public void execute(Runnable task) { task.run(); }
                @Override public <T> java.util.concurrent.Future<T> submit(java.util.concurrent.Callable<T> task) { return java.util.concurrent.CompletableFuture.completedFuture(call(task)); }
                @Override public java.util.concurrent.Future<?> submit(Runnable task) { task.run(); return java.util.concurrent.CompletableFuture.completedFuture(null); }
            };
        }
        @Bean ScheduledExecutorService scheduledExecutorService() {
            return answer(ScheduledExecutorService.class, (p, m, a) -> {
                Object got = null;
                if (m.getName().matches("execute|submit|schedule") && a[0] instanceof Runnable r) r.run();
                else if (m.getName().matches("submit|schedule")) got = call((java.util.concurrent.Callable<?>) a[0]);
                return java.util.concurrent.Future.class.isAssignableFrom(m.getReturnType())
                        ? Mockito.mock(m.getReturnType(), Mockito.withSettings().stubOnly()) : null;
            });
        }
        private static <T> T call(java.util.concurrent.Callable<T> task) {
            try { return task.call(); } catch (RuntimeException e) { throw e; } catch (Exception e) { throw new IllegalStateException(e); }
        }
        @Bean io.micrometer.core.instrument.MeterRegistry meters() { return new io.micrometer.core.instrument.simple.SimpleMeterRegistry(); }
        @Bean jakarta.validation.Validator validator() { return new org.springframework.validation.beanvalidation.LocalValidatorFactoryBean(); }
        @Bean RedisTemplate<Object, Object> redisTemplate() { return FakeRedis.of(RedisTemplate.class); }
        @Bean StringRedisTemplate stringRedisTemplate() { return FakeRedis.of(StringRedisTemplate.class); }
        @Bean org.springframework.jdbc.core.JdbcTemplate jdbcTemplate(DataSource ds) { return new org.springframework.jdbc.core.JdbcTemplate(ds); }
        @Bean IWxContentSecurityService wxContentSecurityService() {
            return answer(IWxContentSecurityService.class, (p, m, a) -> m.getReturnType() == boolean.class ? "isEnabled".equals(m.getName()) : null);
        }
    }

    /** 别的测试也有带注解的类,不能装进来;换上去的写坏的替身是点名给的,不靠扫描。 */
    static final class FromTests implements TypeFilter {
        @Override public boolean match(MetadataReader reader, MetadataReaderFactory factory) throws java.io.IOException {
            return reader.getResource().getURL().toString().contains("/test-classes/");
        }
    }

    /** 记下这一句 SQL 是哪个 Mapper 方法发的。 */
    @Intercepts({@Signature(type = Executor.class, method = "update", args = {MappedStatement.class, Object.class}),
            @Signature(type = Executor.class, method = "query", args = {MappedStatement.class, Object.class, RowBounds.class, ResultHandler.class})})
    static final class Who implements Interceptor {
        @Override public Object intercept(Invocation call) throws Throwable {
            String id = ((MappedStatement) call.getArgs()[0]).getId(), before = FakeDb.FROM.get();
            int method = id.lastIndexOf('.');
            FakeDb.FROM.set(id.substring(id.lastIndexOf('.', method - 1) + 1));
            try { return call.proceed(); } finally { if (before == null) FakeDb.FROM.remove(); else FakeDb.FROM.set(before); }
        }
    }

    static final class FakeRedis {
        static final Map<Object, Object> DATA = new ConcurrentHashMap<>();

        @SuppressWarnings({"unchecked", "rawtypes"})
        static <T extends RedisTemplate> T of(Class<T> type) {
            ValueOperations values = answer(ValueOperations.class, (p, m, a) -> switch (m.getName()) {
                case "get" -> DATA.get(a[0]);
                case "set" -> { DATA.put(a[0], a[1]); yield null; }
                case "setIfAbsent" -> DATA.putIfAbsent(a[0], a[1]) == null;
                case "setIfPresent" -> DATA.replace(a[0], a[1]) != null;
                case "increment" -> { long by = a.length > 1 && a[1] instanceof Long l ? l : 1L;
                    yield DATA.merge(a[0], by, (x, y) -> ((Number) x).longValue() + ((Number) y).longValue()); }
                default -> null;
            });
            return Mockito.mock(type, call -> switch (call.getMethod().getName()) {
                case "opsForValue" -> values;
                case "hasKey" -> DATA.containsKey(call.getArgument(0));
                case "delete" -> { Object k = call.getArgument(0);
                    yield k instanceof java.util.Collection<?> c ? (Object) c.stream().filter(x -> DATA.remove(x) != null).count() : (Object) (DATA.remove(k) != null); }
                case "expire" -> true;
                case "execute" -> 1L;
                default -> Mockito.RETURNS_DEFAULTS.answer(call);
            });
        }
    }

    @SuppressWarnings("unchecked")
    static <T> T answer(Class<T> face, InvocationHandler by) {
        return (T) Proxy.newProxyInstance(Stage.class.getClassLoader(), new Class<?>[]{face}, (p, m, a) -> {
            if (m.getDeclaringClass() == Object.class) return switch (m.getName()) {
                case "equals" -> p == a[0]; case "hashCode" -> System.identityHashCode(p); default -> face.getSimpleName(); };
            Object got = by.invoke(p, m, a);
            if (got == null && m.isDefault()) return InvocationHandler.invokeDefault(p, m, a);
            return got;
        });
    }

    static Path repo() {
        Path at = Path.of("").toAbsolutePath();
        while (at != null && !Files.isDirectory(at.resolve("chengyinhub-admin/sql"))) at = at.getParent();
        if (at == null) throw new IllegalStateException("找不到仓库根目录");
        return at;
    }

    /** 线上跑在这个时区;在哪台机器上录和比都一样。 */
    private static final TimeZone SHANGHAI = TimeZone.getTimeZone("Asia/Shanghai");
    final FakeDb db;
    final ConfigurableApplicationContext app;
    final ObjectMapper json;
    private final Object[] mine;
    private final Map<Class<?>, MockMvc> web = new LinkedHashMap<>();

    /** swaps:只给「故意写坏」那几条用,把某一个 bean 换成写坏的。 */
    Stage(Class<?>... swaps) throws Exception {
        FixedWorld.install();
        TimeZone home = TimeZone.getDefault();
        TimeZone.setDefault(SHANGHAI);
        Map<String, String> before = new LinkedHashMap<>();
        for (String k : new String[]{"spring.devtools.restart.enabled", "org.springframework.boot.logging.LoggingSystem"}) before.put(k, System.getProperty(k));
        System.setProperty("spring.devtools.restart.enabled", "false");
        System.setProperty("org.springframework.boot.logging.LoggingSystem", "none");
        Object[] outside = statics(null);
        db = FakeDb.empty(repo());
        Class<?>[] sources = new Class<?>[swaps.length + 1];
        sources[0] = Wiring.class;
        System.arraycopy(swaps, 0, sources, 1, swaps.length);
        app = new SpringApplicationBuilder(sources).web(WebApplicationType.NONE).registerShutdownHook(false)
                .initializers(c -> c.getBeanFactory().registerSingleton("fakeDb", db))
                .properties(Map.of("spring.main.lazy-initialization", "true", "spring.main.banner-mode", "off",
                        "spring.main.allow-bean-definition-overriding", "true", "spring.main.allow-circular-references", "true",
                        "CHENGYIN_JWT_SECRET", "regress-".repeat(9),
                        "CHENGYIN_WITHDRAWAL_PII_KEY", java.util.Base64.getEncoder().encodeToString(new byte[32]),
                        "spring.main.log-startup-info", "false"))
                .run();
        json = app.getBean(ObjectMapper.class);
        before.forEach((k, v) -> { if (v == null) System.clearProperty(k); else System.setProperty(k, v); });
        mine = statics(outside);
        TimeZone.setDefault(home);
    }

    /** SpringUtils 把容器记在静态字段里:进来换成自己的,出去放回原样,不碍着同一个 JVM 里别的测试。 */
    private static Object[] statics(Object[] put) {
        Object[] had = new Object[2];
        String[] names = {"beanFactory", "applicationContext"};
        for (int i = 0; i < 2; i++) {
            had[i] = ReflectionTestUtils.getField(SpringUtils.class, names[i]);
            if (put != null) ReflectionTestUtils.setField(SpringUtils.class, names[i], put[i]);
        }
        return had;
    }

    interface Doing<T> { T run() throws Exception; }

    /** 时间定住、容器换成自己的,做完全部放回去。 */
    synchronized <T> T inside(Doing<T> doing) throws Exception {
        Object[] outside = statics(mine);
        TimeZone home = TimeZone.getDefault();
        TimeZone.setDefault(SHANGHAI);
        try {
            return doing.run();
        } finally {
            SecurityContextHolder.clearContext();
            FixedWorld.off();
            statics(outside);
            TimeZone.setDefault(home);
        }
    }

    <T> T get(Class<T> type) { return app.getBean(type); }

    void login(long memberId) {
        AppUser user = new AppUser();
        user.setUserId(memberId);
        user.setUserName("m" + memberId);
        user.setNickName("玩家" + memberId);
        LoginAppUser who = new LoginAppUser(memberId, user);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(who, null, List.of()));
    }

    void admin() {
        com.chengyinhub.common.core.domain.entity.SysUser user = new com.chengyinhub.common.core.domain.entity.SysUser();
        user.setUserId(1L);
        user.setUserName("admin");
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new com.chengyinhub.common.core.domain.model.LoginUser(1L, 1L, user, java.util.Set.of("*:*:*")), null, List.of()));
    }

    String form(Class<?> controller, String method, String path, Object... pairs) throws Exception {
        MockHttpServletRequestBuilder q = "GET".equals(method) ? MockMvcRequestBuilders.get(path) : MockMvcRequestBuilders.post(path);
        for (int i = 0; i < pairs.length; i += 2) if (pairs[i + 1] != null) q.param((String) pairs[i], String.valueOf(pairs[i + 1]));
        return send(controller, q);
    }

    String body(Class<?> controller, String path, String body) throws Exception {
        return send(controller, MockMvcRequestBuilders.post(path).contentType("application/json").content(body));
    }

    /** 回整段文本:状态码、类型和正文,一个字节不动。 */
    private String send(Class<?> controller, MockHttpServletRequestBuilder q) throws Exception {
        MockHttpServletResponse r = web(controller).perform(q).andReturn().getResponse();
        return r.getStatus() + " " + new String(r.getContentAsByteArray(), StandardCharsets.UTF_8);
    }

    private MockMvc web(Class<?> controller) {
        return web.computeIfAbsent(controller, c -> MockMvcBuilders.standaloneSetup(app.getBean(c))
                .setControllerAdvice(app.getBeansWithAnnotation(RestControllerAdvice.class).values().toArray())
                .setMessageConverters(new StringHttpMessageConverter(StandardCharsets.UTF_8), new MappingJackson2HttpMessageConverter(json))
                .build());
    }

    @Override
    public void close() { app.close(); }
}
