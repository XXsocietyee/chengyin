package com.chengyinhub.business.dicerun.race;

import com.alibaba.druid.pool.DruidDataSource;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicChapterMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.PlayerActivityRoleMapper;
import com.chengyinhub.business.mapper.PlayerNodeProgressMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.IGameSessionRuntimeService;
import com.chengyinhub.business.service.IPlayEncounterService;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.business.service.impl.TopicRouteRuntimeServiceImpl;
import com.chengyinhub.business.service.support.RouteReachabilityProvider;
import com.chengyinhub.framework.aspectj.DeadlockRetryInterceptor;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.mockito.Mockito;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 一台能同时接很多手机的后端:正式的服务类、正式的 mapper XML、正式的事务注解和死锁重试,库是真的
 * (默认 H2;-Drace.mysql=jdbc:mysql://… 换成 MySQL 8,建表语句取自 migration_20260823_topic_route_graph.sql)。
 * 版本号比对和 (session, member, actionId) 唯一键都由库说了算,不是 Map。
 *
 * <p>在 mapper 外面包一层,只为了三件事:让一台手机停在「登记动作前 / 登记后 / 写回后」,在那里断电,或者故意写坏。
 */
final class RaceWorld implements AutoCloseable {
    static final ObjectMapper JSON = new ObjectMapper();
    static final String MYSQL = System.getProperty("race.mysql", "");
    /** 答题、到站接上了没有(M2-d)。没有就用 {@link ArrivalStandIn}。 */
    static final Method DICE_ANSWER = diceAnswer();

    /** 故意写坏的三种。 */
    enum Broken { NONE, IGNORES_VERSION, SKIPS_ACTION, REPLIES_BEFORE_SAVING }

    /** 断电:进程没了,连接断开,库自己回滚。 */
    static final class PowerCut extends RuntimeException {
        PowerCut(String at) { super("断电:" + at); }
    }

    /** 先正常铺垫,再换成写坏的。 */
    volatile Broken broken = Broken.NONE;
    final JdbcTemplate jdbc;
    final TopicRouteSessionMapper table;
    final TransactionTemplate tx;
    final ITopicRouteRuntimeService runtime;
    final TopicRouteRuntimeServiceImpl target;
    /** 先回应、还没存的那些;断电就没了。只有 REPLIES_BEFORE_SAVING 会往里放。 */
    final List<Runnable> unsaved = Collections.synchronizedList(new ArrayList<>());

    private static final AtomicLong MEMBERS = new AtomicLong(1000);
    private static final AtomicLong WORLDS = new AtomicLong();
    private final DruidDataSource source = new DruidDataSource();
    private final String schema;
    private final ThreadLocal<Phone> onLine = new ThreadLocal<>();
    private final Map<Long, CmsTopic> topics = new ConcurrentHashMap<>();
    /** 会员 → 站 → 怎么完成的。产品里到站以前这一行已经写好。 */
    private final Map<Long, Map<Long, String>> finished = new ConcurrentHashMap<>();

    RaceWorld() {
        schema = "race_" + ProcessHandle.current().pid() + "_" + WORLDS.incrementAndGet();
        openDatabase();
        jdbc = new JdbcTemplate(source);
        DataSourceTransactionManager manager = new DataSourceTransactionManager(source);
        tx = new TransactionTemplate(manager);
        tx.setIsolationLevel(java.sql.Connection.TRANSACTION_READ_COMMITTED);
        try {
            createTables();
            SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
            factory.setDataSource(source);
            factory.setMapperLocations(new ClassPathResource("mapper/business/TopicRouteSessionMapper.xml"));
            table = new SqlSessionTemplate(factory.getObject()).getMapper(TopicRouteSessionMapper.class);
        } catch (Exception failed) {
            throw new IllegalStateException("库没建起来", failed);
        }
        target = new TopicRouteRuntimeServiceImpl(watched(), topicMapper(), nodeMapper(), quiet(CmsMemberTemplateMapper.class),
                progressMapper(), quiet(CmsActivityMapper.class), ticketMapper(), quiet(PlayerActivityRoleMapper.class), null,
                () -> 12345L, () -> onLine.get().die(), Clock.systemUTC(), RouteReachabilityProvider.UNKNOWN);
        ReflectionTestUtils.setField(target, "sysConfigService", quiet(ISysConfigService.class));
        ReflectionTestUtils.setField(target, "gameSessionRuntimeService", quiet(IGameSessionRuntimeService.class));
        ReflectionTestUtils.setField(target, "playEncounterService", quiet(IPlayEncounterService.class));
        ReflectionTestUtils.setField(target, "cmsTopicChapterMapper", chapterMapper());
        // 和生产一样:死锁重试包在事务外面,事务的隔离级别、回滚规则读方法上的注解
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.addAdvice(new DeadlockRetryInterceptor());
        proxy.addAdvice(new TransactionInterceptor(manager, new AnnotationTransactionAttributeSource()));
        runtime = (ITopicRouteRuntimeService) proxy.getProxy();
        for (RaceTheme theme : RaceTheme.ALL) publish(theme);
    }

    /** 一个没玩过的会员。 */
    long member() {
        long id = MEMBERS.incrementAndGet();
        finished.put(id, new ConcurrentHashMap<>());
        return id;
    }

    Phone phone(long member, RaceTheme theme) { return new Phone(this, member, theme); }

    /** 把一局原样抄给一个新会员,省得每次从头走。动作也抄,不然重发会当成新的。 */
    Phone copyOf(Phone from) {
        long to = member();
        finished.get(to).putAll(finished.get(from.member));
        TopicRouteSession row = from.row();
        if (row != null) {
            long old = row.getId();
            row.setMemberId(to);
            row.setId(null);
            table.insertSession(row);
            jdbc.update("insert into topic_route_action(session_id,member_id,node_id,action_id,receipt_id,outcome_code,response_json,create_time)"
                    + " select ?,?,node_id,action_id,receipt_id,outcome_code,response_json,create_time from topic_route_action where session_id=?",
                    row.getId(), to, old);
        }
        return phone(to, from.theme);
    }

    void finish(long member, long node, boolean skip) {
        finished.get(member).put(node, skip ? com.chengyinhub.business.util.PuzzleScorePolicy.COMPLETION_SKIPPED
                : com.chengyinhub.business.util.PuzzleScorePolicy.COMPLETION_SOLVED);
    }

    void on(Phone phone, Runnable call) {
        Phone before = onLine.get();
        onLine.set(phone);
        try { call.run(); } finally { if (before == null) onLine.remove(); else onLine.set(before); }
    }

    /** 进程没了:还没存的都丢掉。 */
    void crash() { unsaved.clear(); }

    @Override public void close() {
        if (!MYSQL.isEmpty()) jdbc.execute("drop database " + schema);
        source.close();
    }

    // ---- 库 ----

    private void openDatabase() {
        if (MYSQL.isEmpty()) {
            source.setUrl("jdbc:h2:mem:" + schema + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000");
            source.setUsername("sa");
        } else {
            source.setUrl(MYSQL + "/" + schema + "?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Shanghai");
            source.setUsername("root");
        }
        source.setTestWhileIdle(false);
        source.setPoolPreparedStatements(true);
        source.setMaxPoolPreparedStatementPerConnectionSize(40);
        source.setMaxActive(24);
        source.setMaxWait(20_000);
    }

    private void createTables() throws IOException {
        String ddl = Files.readString(repo().resolve("chengyinhub-admin/sql/migration_20260823_topic_route_graph.sql"));
        for (String name : new String[]{"topic_route_session", "topic_route_action"}) {
            Matcher one = Pattern.compile("CREATE TABLE IF NOT EXISTS " + name + " \\(.*?\\) ENGINE[^;]*;", Pattern.DOTALL).matcher(ddl);
            if (!one.find()) throw new IllegalStateException("迁移里没找到 " + name);
            jdbc.execute(MYSQL.isEmpty() ? forH2(one.group()) : one.group());
        }
    }

    /** 列和唯一键照旧,去掉 H2 不认的说明和普通索引;JSON 在 H2 里会把字符串再包一层,用 clob。 */
    private static String forH2(String ddl) {
        return ddl.replaceAll("COMMENT\\s*=?\\s*'[^']*'", "").replaceAll("\\) ENGINE[^;]*;", ")")
                .replaceAll("(?m)^\\s*KEY .*$", "").replaceAll("UNIQUE KEY \\w+", "UNIQUE").replaceAll(" JSON ", " CLOB ")
                .replaceAll(",(\\s*\\))", "$1");
    }

    static Path repo() {
        Path at = Path.of("").toAbsolutePath();
        while (at != null && !Files.isDirectory(at.resolve("contract/dice-run"))) at = at.getParent();
        if (at == null) throw new IllegalStateException("找不到仓库根目录");
        return at;
    }

    private TopicRouteSessionMapper watched() {
        return (TopicRouteSessionMapper) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{TopicRouteSessionMapper.class}, (self, method, args) -> {
            String name = method.getName();
            Phone phone = onLine.get();
            boolean insert = "insertAction".equals(name), save = "updateDiceRunCas".equals(name) || "updateStateCas".equals(name);
            if (phone != null && insert) phone.reach(Phone.At.BEFORE_ACTION);
            Object out;
            if (insert && broken == Broken.SKIPS_ACTION) {
                out = 1;
            } else {
                if (save && broken == Broken.IGNORES_VERSION) {
                    TopicRouteSession mine = (TopicRouteSession) args[0];
                    mine.setVersion(jdbc.queryForObject("select version from topic_route_session where id=?", Integer.class, mine.getId()));
                }
                try {
                    out = method.invoke(table, args);
                } catch (InvocationTargetException real) {
                    throw real.getCause();
                }
            }
            if (phone != null && insert) phone.reach(Phone.At.AFTER_ACTION);
            if (phone != null && save) phone.reach(Phone.At.AFTER_SAVE);
            return out;
        });
    }

    // ---- 主题、站、票、进度:和这组测试无关的表,用不变的假数据 ----

    /** 不记调用:几十万次调用记下来会把内存占满,多线程下也慢。 */
    private static <T> T quiet(Class<T> type) { return mock(type, Mockito.withSettings().stubOnly()); }

    private void publish(RaceTheme theme) {
        CmsTopic topic = new CmsTopic();
        topic.setId(theme.id); topic.setConfigVersion(3L); topic.setPublishedConfigVersion(3L);
        topic.setRouteMode("BRANCH_GRAPH");
        topic.setRouteGraphJson(RaceTheme.graph());
        topic.setJourneyRulesJson(JSON.createObjectNode().put("schemaVersion", 1).set("diceRun", theme.config).toString());
        topics.put(theme.id, topic);
        try {
            ObjectNode snapshot = (ObjectNode) JSON.readTree(target.freezePublication(topic, topic.getRouteGraphJson()));
            snapshot.set("nodeConfigs", RaceTheme.nodeConfigs());
            snapshot.set("nodeAnswers", RaceTheme.nodeAnswers());
            topic.setPublishedRouteGraphJson(snapshot.toString());
        } catch (IOException broken) {
            throw new IllegalStateException(broken);
        }
        topic.setJourneyRulesJson(null);
        topic.setPublishedThemeRuntimeConfigJson("{\"schemaVersion\":1,\"replayEnabled\":true}");
    }

    private CmsTopicMapper topicMapper() {
        CmsTopicMapper mapper = quiet(CmsTopicMapper.class);
        when(mapper.selectCmsTopicById(anyLong())).thenAnswer(call -> topics.get(call.<Long>getArgument(0)));
        return mapper;
    }

    private static CmsTopicChapterMapper chapterMapper() {
        CmsTopicChapterMapper mapper = quiet(CmsTopicChapterMapper.class);
        when(mapper.selectCmsTopicChapterList(any(CmsTopicChapter.class))).thenAnswer(call -> {
            CmsTopicChapter one = new CmsTopicChapter();
            one.setId(701L); one.setTopicId(call.<CmsTopicChapter>getArgument(0).getTopicId()); one.setSortId(1L); one.setName("失物招领处");
            return List.of(one);
        });
        return mapper;
    }

    private static CmsTopicNodeMapper nodeMapper() {
        CmsTopicNodeMapper mapper = quiet(CmsTopicNodeMapper.class);
        when(mapper.selectCmsTopicNodeList(any(CmsTopicNode.class))).thenAnswer(call -> stations(call.<CmsTopicNode>getArgument(0).getTopicId()));
        return mapper;
    }

    private static List<CmsTopicNode> stations(Long topic) {
        List<CmsTopicNode> out = new ArrayList<>();
        for (int stop = 1; stop <= RaceTheme.STOPS; stop++) {
            CmsTopicNode node = new CmsTopicNode();
            node.setId(RaceTheme.node(stop)); node.setTopicId(topic); node.setSortId((long) stop); node.setStatus(1L);
            node.setName("第" + stop + "处"); node.setChapterId(701L);
            out.add(node);
        }
        return out;
    }

    private static CmsRegistrationMapper ticketMapper() {
        CmsRegistrationMapper mapper = quiet(CmsRegistrationMapper.class);
        // 票号 = 会员号 × 1000 + 主题号,从票号就认得出是谁的
        when(mapper.selectCmsRegistrationByIdForUpdate(anyLong())).thenAnswer(call -> {
            long id = call.<Long>getArgument(0);
            return ticket(id / 1000, id % 1000);
        });
        when(mapper.selectCmsRegistrationList(any(CmsRegistration.class))).thenAnswer(call -> {
            CmsRegistration probe = call.getArgument(0);
            return probe.getOwnerId() == null ? Collections.emptyList() : List.of(ticket(probe.getMemberId(), probe.getOwnerId()));
        });
        return mapper;
    }

    private static CmsRegistration ticket(long member, long topic) {
        CmsRegistration pass = new CmsRegistration();
        pass.setId(member * 1000 + topic); pass.setMemberId(member); pass.setOwnerType(1L); pass.setOwnerId(topic);
        pass.setRegistrationStatus(2); pass.setPaymentStatus(0); pass.setPurchaseKind(2);
        return pass;
    }

    private PlayerNodeProgressMapper progressMapper() {
        PlayerNodeProgressMapper mapper = quiet(PlayerNodeProgressMapper.class);
        when(mapper.selectPlayerNodeProgressList(any(PlayerNodeProgress.class))).thenAnswer(call -> {
            PlayerNodeProgress probe = call.getArgument(0);
            List<PlayerNodeProgress> out = new ArrayList<>();
            for (Map.Entry<Long, String> one : finished.getOrDefault(probe.getMemberId(), Map.of()).entrySet()) {
                if (probe.getNodeId() != null && !probe.getNodeId().equals(one.getKey())) continue;
                PlayerNodeProgress row = new PlayerNodeProgress();
                row.setMemberId(probe.getMemberId()); row.setTopicId(probe.getTopicId()); row.setNodeId(one.getKey());
                row.setStatus(1); row.setCompletionMode(one.getValue());
                out.add(row);
            }
            return out;
        });
        return mapper;
    }

    private static Method diceAnswer() {
        for (Method one : ITopicRouteRuntimeService.class.getMethods()) if ("diceAnswer".equals(one.getName())) return one;
        return null;
    }

    static JsonNode read(String json) {
        try { return JSON.readTree(json); } catch (IOException broken) { throw new IllegalArgumentException(json, broken); }
    }

    static final Set<String> CONFLICTS = Set.of("DR_CONFLICT", "ROUTE_CONFLICT");
}
