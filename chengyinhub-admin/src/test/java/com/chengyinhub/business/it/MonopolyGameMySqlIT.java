package com.chengyinhub.business.it;

import com.chengyinhub.business.mapper.monopoly.MonopolyBattleMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolyPlayMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolySeasonMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolyShopMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolyWalletMapper;
import com.chengyinhub.business.service.monopoly.IMonopolyBattleService;
import com.chengyinhub.business.service.monopoly.IMonopolyGameService;
import com.chengyinhub.business.service.monopoly.IMonopolyMaintenanceService;
import com.chengyinhub.business.service.monopoly.IMonopolySeasonService;
import com.chengyinhub.business.service.monopoly.MonopolyBattleServiceImpl;
import com.chengyinhub.business.service.monopoly.MonopolyClock;
import com.chengyinhub.business.service.monopoly.MonopolyCommand;
import com.chengyinhub.business.service.monopoly.MonopolyDiceService;
import com.chengyinhub.business.service.monopoly.MonopolyGameServiceImpl;
import com.chengyinhub.business.service.monopoly.MonopolyGuardService;
import com.chengyinhub.business.service.monopoly.MonopolyLedgerService;
import com.chengyinhub.business.service.monopoly.MonopolyMaintenanceServiceImpl;
import com.chengyinhub.business.service.monopoly.MonopolySeasonServiceImpl;
import com.chengyinhub.business.service.monopoly.MonopolyShopSupport;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.sql.Connection;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

/**
 * 城市大富翁全规则真库 IT:真 MySQL 8 + 真 migration DDL + 真测试种子(上海徐汇衡复)+ 真 mapper XML + 真事务代理。
 * 时钟与骰子可控(骰子仍逐次落 monopoly_dice_roll),其余全部走生产代码。
 */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_MYBATIS_IT", matches = "1")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class MonopolyGameMySqlIT
{
    static final String MIGRATION = "sql/migration_20261219_city_monopoly.sql";
    static final String SEED = "src/test/resources/it-schema/city-monopoly-shanghai-seed.sql";
    static final long A = 101, B = 102, C = 103, D = 104, V = 201, W = 202, T = 401, U = 402;

    static final class MutableClock extends Clock
    {
        Instant now = LocalDateTime.of(2026, 12, 21, 10, 0).atZone(MonopolyClock.ZONE).toInstant();

        @Override public ZoneId getZone() { return MonopolyClock.ZONE; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    DriverManagerDataSource source;
    JdbcTemplate db;
    final MutableClock time = new MutableClock();
    final Deque<Integer> rolls = new ArrayDeque<>();
    MonopolyClock clock;
    IMonopolyGameService game;
    IMonopolyBattleService battles;
    IMonopolySeasonService seasons;
    IMonopolyMaintenanceService maintenance;

    @BeforeAll
    void open() throws Exception
    {
        source = new DriverManagerDataSource(MybatisItDatabase.url("city_monopoly"), MybatisItDatabase.user(),
                MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        try (Connection c = source.getConnection()) {
            ItSchema.applyMigrations(c, MIGRATION);
        }
        String base = new String(Files.readAllBytes(Paths.get("../sql/base_schema_20260818.sql")), StandardCharsets.UTF_8);
        for (String table : List.of("mms_merchant", "roam_poi")) {
            db.execute("DROP TABLE IF EXISTS `" + table + "`");
            db.execute(createStatement(base, table));
        }

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(
                new ClassPathResource("mapper/business/monopoly/MonopolyShopMapper.xml"),
                new ClassPathResource("mapper/business/monopoly/MonopolyWalletMapper.xml"),
                new ClassPathResource("mapper/business/monopoly/MonopolyPlayMapper.xml"),
                new ClassPathResource("mapper/business/monopoly/MonopolyBattleMapper.xml"),
                new ClassPathResource("mapper/business/monopoly/MonopolySeasonMapper.xml"));
        SqlSessionTemplate sql = new SqlSessionTemplate(factory.getObject());
        MonopolyShopMapper shopMapper = sql.getMapper(MonopolyShopMapper.class);
        MonopolyWalletMapper walletMapper = sql.getMapper(MonopolyWalletMapper.class);
        MonopolyPlayMapper playMapper = sql.getMapper(MonopolyPlayMapper.class);
        MonopolyBattleMapper battleMapper = sql.getMapper(MonopolyBattleMapper.class);
        MonopolySeasonMapper seasonMapper = sql.getMapper(MonopolySeasonMapper.class);
        DataSourceTransactionManager tm = new DataSourceTransactionManager(source);

        clock = new MonopolyClock();
        clock.setClock(time);
        MonopolyLedgerService ledger = new MonopolyLedgerService();
        set(ledger, "walletMapper", walletMapper);
        MonopolyDiceService dice = new MonopolyDiceService();
        set(dice, "battleMapper", battleMapper);
        set(dice, "clock", clock);
        dice.setSource(sides -> {
            synchronized (rolls) {
                Integer next = rolls.poll();
                return next != null ? next : (sides == 20 ? 10 : 1);
            }
        });
        MonopolyGuardService guardTarget = new MonopolyGuardService();
        set(guardTarget, "playMapper", playMapper);
        set(guardTarget, "clock", clock);
        ProxyFactory gp = new ProxyFactory(guardTarget);
        gp.setProxyTargetClass(true);
        gp.addAdvice(new TransactionInterceptor(tm, new AnnotationTransactionAttributeSource()));
        MonopolyGuardService guard = (MonopolyGuardService) gp.getProxy();

        MonopolyShopSupport shops = new MonopolyShopSupport();
        set(shops, "shopMapper", shopMapper);
        set(shops, "battleMapper", battleMapper);
        set(shops, "playMapper", playMapper);
        set(shops, "ledger", ledger);
        set(shops, "clock", clock);

        MonopolySeasonServiceImpl seasonImpl = new MonopolySeasonServiceImpl();
        set(seasonImpl, "seasonMapper", seasonMapper);
        set(seasonImpl, "shopMapper", shopMapper);
        set(seasonImpl, "walletMapper", walletMapper);
        set(seasonImpl, "ledger", ledger);
        set(seasonImpl, "shops", shops);
        set(seasonImpl, "clock", clock);
        seasons = tx(seasonImpl, IMonopolySeasonService.class, tm);

        MonopolyGameServiceImpl gameImpl = new MonopolyGameServiceImpl();
        set(gameImpl, "shopMapper", shopMapper);
        set(gameImpl, "playMapper", playMapper);
        set(gameImpl, "walletMapper", walletMapper);
        set(gameImpl, "battleMapper", battleMapper);
        set(gameImpl, "ledger", ledger);
        set(gameImpl, "guard", guard);
        set(gameImpl, "dice", dice);
        set(gameImpl, "shops", shops);
        set(gameImpl, "seasons", seasons);
        set(gameImpl, "clock", clock);
        game = tx(gameImpl, IMonopolyGameService.class, tm);

        MonopolyBattleServiceImpl battleImpl = new MonopolyBattleServiceImpl();
        set(battleImpl, "battleMapper", battleMapper);
        set(battleImpl, "shopMapper", shopMapper);
        set(battleImpl, "ledger", ledger);
        set(battleImpl, "guard", guard);
        set(battleImpl, "dice", dice);
        set(battleImpl, "shops", shops);
        set(battleImpl, "clock", clock);
        battles = tx(battleImpl, IMonopolyBattleService.class, tm);

        MonopolyMaintenanceServiceImpl maintImpl = new MonopolyMaintenanceServiceImpl();
        set(maintImpl, "shopMapper", shopMapper);
        set(maintImpl, "shops", shops);
        maintenance = tx(maintImpl, IMonopolyMaintenanceService.class, tm);
    }

    static void set(Object target, String field, Object value)
    {
        ReflectionTestUtils.setField(target, field, value);
    }

    @SuppressWarnings("unchecked")
    static <T> T tx(Object target, Class<T> iface, DataSourceTransactionManager tm)
    {
        ProxyFactory p = new ProxyFactory(target);
        p.setInterfaces(iface);
        p.addAdvice(new TransactionInterceptor(tm, new AnnotationTransactionAttributeSource()));
        return (T) p.getProxy();
    }

    static String createStatement(String script, String table)
    {
        String head = "CREATE TABLE `" + table + "` (";
        int start = script.indexOf(head);
        assertTrue(start >= 0, "基线 DDL 里找不到 " + table);
        int tail = script.indexOf("\n) ENGINE=", start);
        return script.substring(start, script.indexOf(";\n", tail));
    }

    @BeforeEach
    void reset() throws Exception
    {
        time.now = LocalDateTime.of(2026, 12, 21, 10, 0).atZone(MonopolyClock.ZONE).toInstant();
        rolls.clear();
        for (String t : List.of("monopoly_city_toll", "monopoly_season_result", "monopoly_season", "monopoly_chance_draw",
                "monopoly_daily_route", "monopoly_deed", "monopoly_buyout_offer", "monopoly_dice_roll", "monopoly_battle",
                "monopoly_device_link", "monopoly_location_fix", "monopoly_presence", "monopoly_visit", "monopoly_request",
                "monopoly_reputation_log", "monopoly_coin_ledger", "monopoly_wallet", "monopoly_shop", "monopoly_district",
                "mms_merchant", "roam_poi")) {
            db.update("DELETE FROM " + t + " WHERE 1 = 1");
        }
        try (Connection c = source.getConnection(); Statement st = c.createStatement()) {
            String seed = new String(Files.readAllBytes(Paths.get(SEED)), StandardCharsets.UTF_8);
            StringBuilder body = new StringBuilder();
            for (String line : seed.split("\n")) if (!line.trim().startsWith("--")) body.append(line).append('\n');
            for (String s : ItSchema.splitStatements(body.toString())) st.execute(s);
        }
    }

    // ───────────── helpers ─────────────

    LocalDateTime now()
    {
        return LocalDateTime.ofInstant(time.now, MonopolyClock.ZONE);
    }

    void advance(long seconds)
    {
        time.now = time.now.plusSeconds(seconds);
    }

    long shop(String name)
    {
        return db.queryForObject("SELECT id FROM monopoly_shop WHERE name = ?", Long.class, name);
    }

    static final String CAFE1 = "测试·安福路咖啡一号", CAFE2 = "测试·武康路咖啡二号", CAFE3 = "测试·湖南路咖啡三号",
            STORE1 = "测试·安福路小店", STORE2 = "测试·华山路杂货", BAR1 = "测试·永福路酒馆", BOOK1 = "测试·武康路书店",
            BOOK2 = "测试·乌鲁木齐路书局", WUKANG = "武康大楼", XIANGYANG = "襄阳公园";

    MonopolyGuardService.Location at(long shopId, double northMeters, Double accuracy, boolean simulated)
    {
        Map<String, Object> s = db.queryForMap("SELECT lat, lng FROM monopoly_shop WHERE id = ?", shopId);
        double lat = ((Number) s.get("lat")).doubleValue() + northMeters / 111_320d;
        return new MonopolyGuardService.Location(lat, ((Number) s.get("lng")).doubleValue(), accuracy, simulated);
    }

    String device(long member)
    {
        return "device-" + member;
    }

    MonopolyCommand cmd(long member, long shopId)
    {
        advance(10); // 同一玩家两次判定至少隔 5 秒(节流)
        return new MonopolyCommand(UUID.randomUUID().toString(), device(member), at(shopId, 0, 8d, false),
                "https://img.example.invalid/" + member + "-" + shopId + ".jpg", false);
    }

    MonopolyCommand raise(long member, long shopId)
    {
        MonopolyCommand c = cmd(member, shopId);
        return new MonopolyCommand(c.requestId(), c.deviceId(), c.location(), c.photoUrl(), true);
    }

    MonopolyCommand noLoc(long member)
    {
        advance(10);
        return new MonopolyCommand(UUID.randomUUID().toString(), device(member), null, null, false);
    }

    long coins(long member)
    {
        return db.queryForObject("SELECT coins FROM monopoly_wallet WHERE member_id = ?", Long.class, member);
    }

    long rep(long member)
    {
        return db.queryForObject("SELECT reputation FROM monopoly_wallet WHERE member_id = ?", Long.class, member);
    }

    /** 测试准备:设定余额与声望;余额差额记一条 IT_ADJUST 流水,账本仍自洽。 */
    void wallet(long member, long coins, long reputation)
    {
        game.me(member);
        long delta = coins - coins(member);
        db.update("UPDATE monopoly_wallet SET coins = ?, reputation = ? WHERE member_id = ?", coins, reputation, member);
        db.update("INSERT INTO monopoly_coin_ledger(member_id, delta, balance_after, reason, ledger_key) VALUES (?, ?, ?, 'IT_ADJUST', ?)",
                member, delta, coins, "it:" + UUID.randomUUID());
    }

    /** 测试准备:直接把店给某人(无保护期),风化时钟从 tendedAt 起算。 */
    void hold(long member, long shopId, LocalDateTime tendedAt, int level)
    {
        game.me(member);
        db.update("UPDATE monopoly_shop SET holder_member_id = ?, state = 'HELD', level = ?, claimed_at = ?, tended_at = ?,"
                + " protected_until = NULL, shield_until = NULL WHERE id = ?", member, level,
                tendedAt, tendedAt, shopId);
    }

    void hold(long member, long shopId)
    {
        hold(member, shopId, now(), 1);
    }

    Long holder(long shopId)
    {
        return db.queryForObject("SELECT holder_member_id FROM monopoly_shop WHERE id = ?", Long.class, shopId);
    }

    String state(long shopId)
    {
        return db.queryForObject("SELECT state FROM monopoly_shop WHERE id = ?", String.class, shopId);
    }

    int count(String sql, Object... args)
    {
        return db.queryForObject(sql, Integer.class, args);
    }

    static String code(Runnable r)
    {
        ServiceException e = assertThrows(ServiceException.class, r::run);
        return e.getDetailMessage();
    }

    static long num(Map<String, Object> m, String key)
    {
        return ((Number) m.get(key)).longValue();
    }

    /** 每个钱包:余额 = 全部流水之和(账本自洽)。 */
    void assertLedgerBalanced()
    {
        assertEquals(0, count("SELECT COUNT(*) FROM monopoly_wallet w WHERE w.coins <> "
                + "(SELECT COALESCE(SUM(l.delta), 0) FROM monopoly_coin_ledger l WHERE l.member_id = w.member_id)"));
    }

    // ───────────── 种子 ─────────────

    @Test
    void seedHasOneShanghaiDistrictWithAllNineTypes()
    {
        assertEquals(1, count("SELECT COUNT(*) FROM monopoly_district WHERE city_code = '310104'"));
        assertEquals(9, count("SELECT COUNT(DISTINCT category) FROM monopoly_shop"));
        assertEquals(19, count("SELECT COUNT(*) FROM monopoly_shop WHERE source_type = 'SEED' AND state = 'EMPTY'"));
    }

    // ───────────── 打卡与租金 ─────────────

    @Test
    void checkinAtRivalShopDestroysVisitorCoinsAndSystemPaysHolderTheSame()
    {
        long cafe = shop(CAFE1);
        hold(A, cafe);
        game.me(V);
        Map<String, Object> r = game.checkin(V, cafe, cmd(V, cafe));
        assertEquals(5, num(r, "rentPaid"));
        assertEquals(5, num(r, "reputationGain"), "+3 打卡 +2 首访");
        assertEquals(1, num(r, "visitNo"));
        assertEquals(195, coins(V));
        assertEquals(205, coins(A));
        assertEquals(1, count("SELECT COUNT(*) FROM monopoly_coin_ledger WHERE member_id = ? AND reason = 'CHECKIN_RENT' AND delta = -5", V));
        assertEquals(1, count("SELECT COUNT(*) FROM monopoly_coin_ledger WHERE member_id = ? AND reason = 'RENT_INCOME' AND delta = 5", A));
        assertEquals(1, count("SELECT COUNT(*) FROM monopoly_deed WHERE member_id = ? AND shop_id = ?", V, cafe), "照片即地契");
        assertEquals(5, rep(V));

        assertEquals("ALREADY_CHECKED_IN_TODAY", code(() -> game.checkin(V, cafe, cmd(V, cafe))));
        assertEquals(195, coins(V), "被拒零写入");

        advance(86_400);
        Map<String, Object> second = game.checkin(V, cafe, cmd(V, cafe));
        assertEquals(5, num(second, "rentPaid"));
        assertEquals(3, num(second, "reputationGain"));
        advance(86_400);
        Map<String, Object> third = game.checkin(V, cafe, cmd(V, cafe));
        assertEquals(3, num(third, "rentPaid"), "第 3 次起常客半价(2.5 → 3)");
        assertEquals(Boolean.TRUE, third.get("regular"));
        assertEquals(3, count("SELECT COUNT(*) FROM monopoly_deed WHERE member_id = ?", V));
        assertLedgerBalanced();
    }

    @Test
    void emptyShopCheckinIsFreeWithFirstVisitBonusAndNeedsPhoto()
    {
        long store = shop(STORE1);
        game.me(V);
        MonopolyCommand noPhoto = new MonopolyCommand("req-nophoto-1", device(V), at(store, 0, 8d, false), null, false);
        assertEquals("PHOTO_REQUIRED", code(() -> game.checkin(V, store, noPhoto)));
        Map<String, Object> r = game.checkin(V, store, cmd(V, store));
        assertEquals(0, num(r, "rentPaid"));
        assertEquals(2, num(r, "reputationGain"));
        assertEquals(Boolean.TRUE, r.get("canClaim"));
        assertEquals(200, coins(V));

        long cafe = shop(CAFE1);
        hold(A, cafe);
        assertEquals("OWN_SHOP", code(() -> game.checkin(A, cafe, cmd(A, cafe))), "自己的店不拍照打卡");
    }

    @Test
    void privacyOffRecordsCheckinWithoutName()
    {
        long cafe = shop(CAFE1);
        hold(A, cafe);
        game.updateSettings(V, false);
        game.checkin(V, cafe, cmd(V, cafe));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> marks = (List<Map<String, Object>>) game.myShops(A).get("marks");
        assertEquals(1, marks.size());
        assertNull(marks.get(0).get("visitorMemberId"));
        assertTrue(List.of("1", "true").contains(String.valueOf(marks.get(0).get("anonymous"))));
    }

    // ───────────── 幂等与并发 ─────────────

    @Test
    void sameRequestIdReplaysWithoutChargingTwice() throws Exception
    {
        long cafe = shop(CAFE1);
        hold(A, cafe);
        game.me(V);
        MonopolyCommand c = cmd(V, cafe);
        Map<String, Object> first = game.checkin(V, cafe, c);
        Map<String, Object> again = game.checkin(V, cafe, c);
        assertEquals(num(first, "visitId"), num(again, "visitId"));
        assertEquals(Boolean.TRUE, again.get("replayed"));
        assertEquals(195, coins(V));
        assertEquals(1, count("SELECT COUNT(*) FROM monopoly_visit WHERE member_id = ?", V));

        long cafe2 = shop(CAFE2);
        hold(B, cafe2);
        advance(600);
        MonopolyCommand same = cmd(V, cafe2);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch go = new CountDownLatch(1);
            List<Future<Map<String, Object>>> fs = new ArrayList<>();
            for (int i = 0; i < 2; i++) {
                fs.add(pool.submit(() -> {
                    go.await();
                    return game.checkin(V, cafe2, same);
                }));
            }
            go.countDown();
            long a = num(fs.get(0).get(30, TimeUnit.SECONDS), "visitId");
            long b = num(fs.get(1).get(30, TimeUnit.SECONDS), "visitId");
            assertEquals(a, b, "并发同号请求只执行一次");
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1, count("SELECT COUNT(*) FROM monopoly_visit WHERE member_id = ? AND shop_id = ?", V, cafe2));
        assertEquals(190, coins(V));
        assertLedgerBalanced();
    }

    @Test
    void concurrentVisitorsKeepTheLedgerConsistent() throws Exception
    {
        long cafe = shop(CAFE1);
        hold(A, cafe);
        int n = 8;
        List<MonopolyCommand> cmds = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            game.me(300L + i);
            cmds.add(cmd(300L + i, cafe));
        }
        ExecutorService pool = Executors.newFixedThreadPool(n);
        try {
            CountDownLatch go = new CountDownLatch(1);
            List<Future<Map<String, Object>>> fs = new ArrayList<>();
            for (int i = 0; i < n; i++) {
                final long member = 300L + i;
                final MonopolyCommand c = cmds.get(i);
                Callable<Map<String, Object>> job = () -> {
                    go.await();
                    return game.checkin(member, cafe, c);
                };
                fs.add(pool.submit(job));
            }
            go.countDown();
            for (Future<Map<String, Object>> f : fs) assertEquals(5, num(f.get(60, TimeUnit.SECONDS), "rentPaid"));
        } finally {
            pool.shutdownNow();
        }
        assertEquals(200 + 5L * n, coins(A));
        assertEquals(n, count("SELECT COUNT(*) FROM monopoly_coin_ledger WHERE member_id = ? AND reason = 'RENT_INCOME'", A));
        assertLedgerBalanced();
    }

    // ───────────── 位置与速度守卫 ─────────────

    @Test
    void locationGuardRejectsAndAuditsEvenThoughTheWriteRollsBack()
    {
        long cafe = shop(CAFE1);
        hold(A, cafe);
        game.me(V);
        advance(10);
        MonopolyCommand far = new MonopolyCommand("req-far-00001", device(V), at(cafe, 60, 8d, false), "https://img.example.invalid/x.jpg", false);
        assertEquals("OUT_OF_RANGE", code(() -> game.checkin(V, cafe, far)));
        assertEquals(1, count("SELECT COUNT(*) FROM monopoly_location_fix WHERE member_id = ? AND accepted = 0 AND reason_code = 'OUT_OF_RANGE'", V));
        assertEquals(0, count("SELECT COUNT(*) FROM monopoly_request WHERE member_id = ?", V), "业务回滚,回执不留");
        advance(10);
        MonopolyCommand close = new MonopolyCommand("req-far-00001", device(V), at(cafe, 10, 8d, false), "https://img.example.invalid/x.jpg", false);
        assertEquals(5, num(game.checkin(V, cafe, close), "rentPaid"), "同号重试在走近后成功");

        advance(10);
        MonopolyCommand mock = new MonopolyCommand("req-mock-0001", device(V), at(shop(CAFE2), 0, 8d, true), "https://img.example.invalid/y.jpg", false);
        assertEquals("LOCATION_SIMULATED", code(() -> game.checkin(V, shop(CAFE2), mock)));

        long park = shop(XIANGYANG); // 离咖啡一号约 1.2 km
        advance(30);
        assertEquals("ARRIVE_GUARD_SPEED", code(() -> game.checkin(V, park, cmd(V, park))));
        advance(1800);
        assertEquals(0, num(game.checkin(V, park, cmd(V, park)), "rentPaid"), "步行时间足够后放行");
    }

    // ───────────── 圈店 / 收回 ─────────────

    @Test
    void claimNeedsCheckinThenSixtySecondStayThenPays()
    {
        long store = shop(STORE1);
        game.me(V);
        assertEquals("CHECKIN_FIRST", code(() -> game.claimStart(V, store, cmd(V, store))));
        game.checkin(V, store, cmd(V, store));
        game.claimStart(V, store, cmd(V, store));
        advance(20);
        assertEquals("STAY_LONGER", code(() -> game.claimConfirm(V, store, cmd(V, store))));
        advance(40);
        Map<String, Object> r = game.claimConfirm(V, store, cmd(V, store));
        assertEquals(60, num(r, "pricePaid"));
        assertEquals(Boolean.FALSE, r.get("reclaim"));
        assertEquals(140, coins(V));
        assertEquals(V, holder(store));
        assertNotNull(r.get("protectedUntil"));
        assertEquals(now().plusHours(24),
                db.queryForObject("SELECT protected_until FROM monopoly_shop WHERE id = ?", LocalDateTime.class, store));

        game.me(W);
        game.checkin(W, store, cmd(W, store));
        assertEquals("SHOP_HELD", code(() -> game.claimStart(W, store, cmd(W, store))));

        long store2 = shop(STORE2);
        wallet(W, 10, 0);
        advance(900);
        game.checkin(W, store2, cmd(W, store2));
        game.claimStart(W, store2, cmd(W, store2));
        advance(61);
        assertEquals("INSUFFICIENT_COINS", code(() -> game.claimConfirm(W, store2, cmd(W, store2))));
        assertNull(holder(store2));
        assertEquals(10, coins(W));
        assertLedgerBalanced();
    }

    @Test
    void ownShopArrivalRefreshesWeatheringAndWeatheredRentIsHalved()
    {
        long cafe = shop(CAFE1);
        hold(A, cafe, now().minusDays(8), 1);
        game.me(V);
        assertEquals(3, num(game.checkin(V, cafe, cmd(V, cafe)), "rentPaid"), "风化租金减半 2.5 → 3");
        assertEquals("WEATHERED", state(cafe));

        assertEquals("NOT_YOUR_SHOP", code(() -> game.arrivalStart(V, cafe, cmd(V, cafe))));
        game.arrivalStart(A, cafe, cmd(A, cafe));
        advance(10);
        assertEquals("STAY_LONGER", code(() -> game.arrivalConfirm(A, cafe, cmd(A, cafe))));
        advance(30);
        game.arrivalConfirm(A, cafe, cmd(A, cafe));
        assertEquals("HELD", state(cafe));

        advance(86_400);
        assertEquals(5, num(game.checkin(V, cafe, cmd(V, cafe)), "rentPaid"), "到店后恢复全租");
    }

    @Test
    void fadedShopEarnsNothingOldHolderReclaimsAtHalfPriceThenItReleases()
    {
        long bar = shop(BAR1);
        hold(A, bar, now(), 3);
        advance(15L * 86_400);
        assertTrue(maintenance.weatherShop(bar));
        assertEquals("FADED", state(bar));
        assertNull(holder(bar));

        game.me(V);
        assertEquals(0, num(game.checkin(V, bar, cmd(V, bar)), "rentPaid"), "褪色不收租");

        game.checkin(A, bar, cmd(A, bar));
        game.claimStart(A, bar, cmd(A, bar));
        advance(61);
        Map<String, Object> r = game.claimConfirm(A, bar, cmd(A, bar));
        assertEquals(Boolean.TRUE, r.get("reclaim"));
        assertEquals(60, num(r, "pricePaid"), "原主半价收回(120 → 60)");
        assertEquals(3, num(r, "level"), "收回保留等级");

        long bar2 = shop("测试·东平路精酿");
        hold(B, bar2, now(), 2);
        advance(22L * 86_400);
        maintenance.weatherShop(bar2);
        assertEquals("EMPTY", state(bar2), "褪色 7 天后释放");
        assertEquals(1, count("SELECT level FROM monopoly_shop WHERE id = ?", bar2));
    }

    // ───────────── 色组 ─────────────

    @Test
    void fullColourSetDoublesRentAndHalfDistrictAddsTwentyPercent()
    {
        long c1 = shop(CAFE1), c2 = shop(CAFE2), c3 = shop(CAFE3);
        hold(A, c1);
        hold(A, c2);
        game.me(V);
        assertEquals(5, num(game.checkin(V, c1, cmd(V, c1)), "rentPaid"), "3 家咖啡只有 2 家,不成色组");
        hold(A, c3);
        advance(86_400);
        assertEquals(10, num(game.checkin(V, c1, cmd(V, c1)), "rentPaid"), "集齐街区全部咖啡 ×2");

        db.update("INSERT INTO monopoly_district(city_code, district_code, name, min_lat, max_lat, min_lng, max_lng)"
                + " VALUES ('310104', 'IT-SMALL', '小街区', 31.229, 31.233, 121.469, 121.473)");
        long d2 = db.queryForObject("SELECT id FROM monopoly_district WHERE district_code = 'IT-SMALL'", Long.class);
        String[][] small = {{"小街区·小店", "STORE", "1"}, {"小街区·公园", "PARK", "3"}, {"小街区·里弄", "LANE", "3"}, {"小街区·地标", "LANDMARK", "4"}};
        for (int i = 0; i < small.length; i++) {
            db.update("INSERT INTO monopoly_shop(source_type, source_id, district_id, name, category, tier, lat, lng) VALUES ('SEED', ?, ?, ?, ?, ?, ?, ?)",
                    990001 + i, d2, small[i][0], small[i][1], Integer.parseInt(small[i][2]), 31.2300 + i * 0.0008, 121.4700);
        }
        hold(B, shop("小街区·小店"));
        hold(B, shop("小街区·公园"));
        advance(3600);
        long smallStore = shop("小街区·小店");
        Map<String, Object> r = game.checkin(V, smallStore, cmd(V, smallStore));
        assertEquals(4, num(r, "rentPaid"), "持有半个街区 ×1.2:3 → 3.6 → 4");
        assertEquals(1.2, ((Number) r.get("setMultiplier")).doubleValue(), 1e-9);
    }

    // ───────────── 抢夺 ─────────────

    @Test
    void takeoverIsBlockedByProtectionShieldAndOpenBattle()
    {
        long cafe = shop(CAFE1);
        hold(A, cafe);
        db.update("UPDATE monopoly_shop SET protected_until = ? WHERE id = ?", now().plusHours(1), cafe);
        game.me(T);
        assertEquals("SHOP_PROTECTED", code(() -> battles.attack(T, cafe, cmd(T, cafe))));
        db.update("UPDATE monopoly_shop SET protected_until = NULL WHERE id = ?", cafe);
        Map<String, Object> s = game.shield(A, cafe, noLoc(A));
        assertEquals(140, num(s, "balanceAfter"), "护盾 ✦60");
        assertEquals("SHOP_SHIELDED", code(() -> battles.attack(T, cafe, cmd(T, cafe))));
        advance(12 * 3600 + 1);
        battles.attack(T, cafe, cmd(T, cafe));
        game.me(U);
        assertEquals("BATTLE_IN_PROGRESS", code(() -> battles.attack(U, cafe, cmd(U, cafe))));
        long battleId = db.queryForObject("SELECT MAX(id) FROM monopoly_battle", Long.class);
        assertEquals("NOT_DEFENDER", code(() -> battles.defend(U, battleId, cmd(U, cafe))));
    }

    @Test
    void raisedAttackThatWinsTakesTheShopUpOneLevel()
    {
        long cafe = shop(CAFE1);
        hold(A, cafe, now(), 1);
        game.me(T);
        rolls.add(15);
        Map<String, Object> b = battles.attack(T, cafe, raise(T, cafe));
        assertEquals(60, num(b, "stake"), "加注押金 ×2(30 → 60)");
        assertEquals(140, coins(T));
        assertEquals("OPEN", b.get("status"));
        long id = num(b, "id");
        advance(120);
        rolls.add(12);
        Map<String, Object> done = battles.defend(A, id, cmd(A, cafe));
        assertEquals("TAKEN", done.get("status"));
        assertEquals(T, holder(cafe));
        assertEquals(2, count("SELECT level FROM monopoly_shop WHERE id = ?", cafe), "加注抢下升一级");
        assertEquals(2, count("SELECT COUNT(*) FROM monopoly_dice_roll WHERE ref_id = ? AND purpose IN ('ATTACK','DEFEND')", id));
        assertEquals(140, coins(T), "押金销毁,不退");
        assertEquals(200, coins(A), "没有玩家之间的转账");
        assertLedgerBalanced();
    }

    @Test
    void tieGoesToDefenderAndStakeIsLost()
    {
        long cafe = shop(CAFE2);
        hold(A, cafe);
        game.me(T);
        wallet(T, 200, 60); // 声望 Lv4:攻方 +1
        rolls.add(8);
        Map<String, Object> b = battles.attack(T, cafe, cmd(T, cafe));
        assertEquals(1, num(b, "attackMod"));
        wallet(A, 200, 60); // 守方也 +1
        advance(60);
        rolls.add(8);
        Map<String, Object> done = battles.defend(A, num(b, "id"), cmd(A, cafe));
        assertEquals("DEFENDED", done.get("status"), "9 对 9 平局守方赢");
        assertEquals(A, holder(cafe));
        assertEquals(170, coins(T));
    }

    @Test
    void absentDefenderGetsOneUnmodifiedAutoRollAfterTenMinutes()
    {
        long cafe = shop(CAFE3);
        hold(A, cafe);
        wallet(A, 200, 160);
        game.me(T);
        rolls.add(12);
        long id = num(battles.attack(T, cafe, cmd(T, cafe)), "id");
        assertFalse(battles.resolveExpiredBattle(id), "窗口内不代掷");
        advance(601);
        assertEquals("DEFEND_WINDOW_CLOSED", code(() -> battles.defend(A, id, cmd(A, cafe))));
        rolls.add(11);
        assertTrue(battles.resolveExpiredBattle(id));
        Map<String, Object> b = battles.battle(T, id);
        assertEquals("TAKEN", b.get("status"));
        assertEquals(Boolean.TRUE, b.get("defendAuto"));
        assertEquals(0, num(b, "defendMod"), "代掷无加成");
        assertEquals(T, holder(cafe));
        assertEquals(1, count("SELECT COUNT(*) FROM monopoly_dice_roll WHERE ref_id = ? AND purpose = 'DEFEND_AUTO'", id));
        assertFalse(battles.resolveExpiredBattle(id), "已结算不重复");
    }

    @Test
    void aiAttacksAtMostEvery1800SecondsAndEachShopAtMostEvery3600()
    {
        long c1 = shop(CAFE1), c2 = shop(CAFE2);
        hold(A, c1, now(), 2);
        hold(A, c2, now(), 1);
        rolls.add(1);   // AI 选第 1 个候选
        rolls.add(20);  // AI 攻击点数
        Long first = battles.aiAttack();
        assertNotNull(first);
        long firstShop = db.queryForObject("SELECT shop_id FROM monopoly_battle WHERE id = ?", Long.class, first);
        assertNull(battles.aiAttack(), "全局 1800 秒内不再进攻");
        advance(601);
        rolls.add(1);   // 代掷守方 1:AI 20 > 1
        battles.resolveExpiredBattle(first);
        assertEquals("TAKEN", db.queryForObject("SELECT status FROM monopoly_battle WHERE id = ?", String.class, first));
        if (firstShop == c1) {
            assertEquals(1, count("SELECT level FROM monopoly_shop WHERE id = ?", c1), "AI 抢下降一级");
            assertEquals(A, holder(c1));
        } else {
            assertEquals("EMPTY", state(c2), "1 级店被 AI 抢下即释放");
        }
        advance(1800 - 601);
        rolls.add(1);
        Long second = battles.aiAttack();
        assertNotNull(second);
        long secondShop = db.queryForObject("SELECT shop_id FROM monopoly_battle WHERE id = ?", Long.class, second);
        assertNotEquals(firstShop, secondShop, "同一家店 3600 秒内不被 AI 再攻");
        assertTrue(count("SELECT COUNT(*) FROM monopoly_dice_roll WHERE purpose IN ('AI_PICK','AI_ATTACK')") >= 4);
    }

    // ───────────── 收购 ─────────────

    @Test
    void buyoutNeedsLevelFiveEscrowsAndTransfersOnAccept()
    {
        long book = shop(BOOK1);
        hold(A, book);
        wallet(B, 200, 50);
        assertEquals("UNLOCK_REQUIRED", code(() -> battles.makeOffer(B, book, noLoc(B))));
        wallet(B, 200, 100);
        Map<String, Object> o = battles.makeOffer(B, book, noLoc(B));
        assertEquals(192, num(o, "price"), "价值 120 × 1.6");
        assertEquals(8, coins(B), "托管扣下");
        assertEquals("OFFER_EXISTS", code(() -> battles.makeOffer(B, book, noLoc(B))));
        assertEquals("NOT_OFFER_HOLDER", code(() -> battles.acceptOffer(B, num(o, "id"), noLoc(B))));
        Map<String, Object> done = battles.acceptOffer(A, num(o, "id"), noLoc(A));
        assertEquals("ACCEPTED", done.get("status"));
        assertEquals(B, holder(book));
        assertEquals(392, coins(A), "系统付给原主同额");
        assertEquals(8, coins(B));
        assertLedgerBalanced();
    }

    @Test
    void declinedCancelledAndExpiredOffersAreRefunded()
    {
        long book = shop(BOOK2);
        hold(A, book);
        wallet(C, 200, 100);
        wallet(D, 200, 100);
        long o1 = num(battles.makeOffer(C, book, noLoc(C)), "id");
        battles.declineOffer(A, o1, noLoc(A));
        assertEquals(200, coins(C));
        long o2 = num(battles.makeOffer(C, book, noLoc(C)), "id");
        assertEquals("NOT_OFFER_BUYER", code(() -> battles.cancelOffer(A, o2, noLoc(A))));
        assertEquals("OFFER_NOT_FOUND", code(() -> battles.cancelOffer(D, o2, noLoc(D))), "无关的人看不到报价");
        battles.cancelOffer(C, o2, noLoc(C));
        assertEquals(200, coins(C));

        long o3 = num(battles.makeOffer(D, book, noLoc(D)), "id");
        advance(24 * 3600 + 1);
        assertEquals("OFFER_EXPIRED", code(() -> battles.acceptOffer(A, o3, noLoc(A))));
        assertTrue(battles.expiredOfferIds(10).contains(o3));
        assertTrue(battles.expireOffer(o3));
        assertEquals("EXPIRED", db.queryForObject("SELECT status FROM monopoly_buyout_offer WHERE id = ?", String.class, o3));
        assertEquals(200, coins(D));
        assertFalse(battles.expireOffer(o3), "只退一次");
        assertLedgerBalanced();
    }

    @Test
    void pendingOffersAreRefundedWhenTheShopFades()
    {
        long book = shop(BOOK2);
        hold(A, book);
        wallet(C, 200, 100);
        long o = num(battles.makeOffer(C, book, noLoc(C)), "id");
        advance(15L * 86_400);
        maintenance.weatherShop(book);
        assertEquals("CANCELLED", db.queryForObject("SELECT status FROM monopoly_buyout_offer WHERE id = ?", String.class, o));
        assertEquals(200, coins(C));
    }

    // ───────────── 反小号 ─────────────

    @Test
    void accountsSharingADeviceCannotPayEachOtherAndADeviceHoldsTwoAccounts()
    {
        long cafe = shop(CAFE1);
        hold(A, cafe);
        game.drawChance(A, new MonopolyCommand("req-alt-00001", "shared-device-1", null, null, false));
        game.me(V);
        MonopolyCommand alt = new MonopolyCommand("req-alt-00002", "shared-device-1", at(cafe, 0, 8d, false),
                "https://img.example.invalid/alt.jpg", false);
        assertEquals("ALT_ACCOUNT_LINKED", code(() -> game.checkin(V, cafe, alt)));
        assertEquals(215, coins(A), "只有自己那张机会卡 ✦15,关联账号的租金一分没到");
        assertEquals(200, coins(V), "被拒零写入");
        assertEquals(0, count("SELECT COUNT(*) FROM monopoly_coin_ledger WHERE reason IN ('CHECKIN_RENT','RENT_INCOME')"));

        game.drawChance(V, new MonopolyCommand("req-alt-00003", "shared-device-1", null, null, false));
        game.me(W);
        assertEquals("ALT_DEVICE_LIMIT", code(() -> game.drawChance(W,
                new MonopolyCommand("req-alt-00004", "shared-device-1", null, null, false))));
        assertEquals("DEVICE_REQUIRED", code(() -> game.drawChance(W, new MonopolyCommand("req-alt-00005", null, null, null, false))));
    }

    // ───────────── 今日路线与机会卡 ─────────────

    @Test
    void dailyRouteOfThreeShopsGivesAnExtraChanceCard()
    {
        long own = shop(CAFE1), rival = shop(CAFE2);
        hold(A, own);
        hold(B, rival);
        Map<String, Object> ownLoc = db.queryForMap("SELECT lat, lng FROM monopoly_shop WHERE id = ?", own);
        Map<String, Object> route = game.routeToday(A, ((Number) ownLoc.get("lat")).doubleValue(), ((Number) ownLoc.get("lng")).doubleValue());
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> stops = (List<Map<String, Object>>) route.get("stops");
        assertEquals(own, num(stops.get(0), "shopId"));
        assertEquals(rival, num(stops.get(1), "shopId"));
        long empty = num(stops.get(2), "shopId");
        assertNull(holder(empty));

        game.drawChance(A, noLoc(A));
        game.drawChance(A, noLoc(A));
        assertEquals(230, coins(A), "每天 2 张,每张 ✦15");
        assertEquals("NO_DRAWS_LEFT", code(() -> game.drawChance(A, noLoc(A))));

        game.arrivalStart(A, own, cmd(A, own));
        advance(31);
        game.arrivalConfirm(A, own, cmd(A, own));
        advance(900);
        game.checkin(A, rival, cmd(A, rival));
        advance(900);
        game.checkin(A, empty, cmd(A, empty));
        assertEquals(Boolean.TRUE, game.routeToday(A, null, null).get("bonusGranted"));
        game.drawChance(A, noLoc(A));
        assertEquals("NO_DRAWS_LEFT", code(() -> game.drawChance(A, noLoc(A))));
        assertEquals(3, count("SELECT COUNT(*) FROM monopoly_dice_roll WHERE purpose = 'CHANCE' AND member_id = ?", A));
        assertLedgerBalanced();
    }

    // ───────────── 赛季与城市局 ─────────────

    @Test
    void seasonPrizeGoesToPlayersWhoMeetAllThreeGoalsThenNextSeasonOpens()
    {
        Long s1 = seasons.ensureSeason();
        assertEquals(s1, seasons.ensureSeason(), "进行中不重复开季");
        assertNull(seasons.seasonDueForSettlement());
        advance(28L * 86_400);
        for (String n : List.of(CAFE1, CAFE2, CAFE3, STORE1, STORE2)) hold(A, shop(n));
        wallet(A, 100, 30);
        hold(B, shop(BAR1));
        wallet(B, 100, 200);
        assertEquals(s1, seasons.seasonDueForSettlement());
        assertTrue(seasons.settleMember(s1, A));
        assertFalse(seasons.settleMember(s1, A), "结算幂等");
        assertTrue(seasons.settleMember(s1, B));
        assertEquals(600, coins(A), "5 家店 + 集齐咖啡 + 声望 Lv3 → ✦500");
        assertEquals("街区之王", db.queryForObject("SELECT title FROM monopoly_wallet WHERE member_id = ?", String.class, A));
        assertEquals(100, coins(B), "只持 1 家不发奖");
        Long s2 = seasons.closeAndRoll(s1);
        assertNotNull(s2);
        assertEquals(2, count("SELECT season_no FROM monopoly_season WHERE id = ?", s2));
        assertEquals("SETTLED", db.queryForObject("SELECT status FROM monopoly_season WHERE id = ?", String.class, s1));
        assertLedgerBalanced();
    }

    @Test
    void weeklyCityTollIsChargedOncePerWeekAndNeverGoesNegative()
    {
        hold(A, shop(WUKANG), now(), 1);
        hold(A, shop(CAFE1), now(), 2);
        String week = seasons.currentWeekCode();
        assertEquals("2026-W52", week);
        assertTrue(seasons.chargeWeeklyToll(A, week));
        assertEquals(200 - 12 - 7, coins(A));
        assertFalse(seasons.chargeWeeklyToll(A, week), "每周只收一次");
        hold(B, shop(XIANGYANG));
        wallet(B, 3, 0);
        assertTrue(seasons.chargeWeeklyToll(B, week));
        assertEquals(0, coins(B));
        assertEquals(1, count("SELECT COUNT(*) FROM monopoly_city_toll WHERE member_id = ? AND amount_due = 8 AND amount_paid = 3", B));
        assertTrue(seasons.holderIdsAfter(0L, 10).containsAll(List.of(A, B)));
        assertLedgerBalanced();
    }

    // ───────────── 导入 ─────────────

    @Test
    void importReadsApprovedMerchantsAndPoisInsideTheDistrictOnce()
    {
        db.update("INSERT INTO mms_merchant(id, name, status, del_flag, account_status, location_lat, location_lng, tags)"
                + " VALUES (1, '转角咖啡', 1, 0, 1, 31.2100, 121.4400, NULL), (2, '区外面馆', 1, 0, 1, 31.3000, 121.5000, NULL),"
                + " (3, '待审书店', 0, 0, 1, 31.2101, 121.4401, NULL), (4, '已删小店', 1, 2, 1, 31.2102, 121.4402, NULL)");
        db.update("INSERT INTO roam_poi(id, name, type, lat, lng, status, audit_status) VALUES"
                + " (11, '某某故居', 1, 31.2050, 121.4410, 1, NULL), (12, '待审据点', 2, 31.2051, 121.4411, 1, 0)");
        long district = db.queryForObject("SELECT id FROM monopoly_district WHERE district_code = 'SH-XH-HF-TEST'", Long.class);
        assertEquals(2, maintenance.importDistrict(district));
        assertEquals(0, maintenance.importDistrict(district), "重复导入幂等");
        assertEquals("CAFE", db.queryForObject("SELECT category FROM monopoly_shop WHERE source_type = 'MERCHANT' AND source_id = 1", String.class));
        assertEquals("LANDMARK", db.queryForObject("SELECT category FROM monopoly_shop WHERE source_type = 'POI' AND source_id = 11", String.class));
        assertEquals(1, count("SELECT COUNT(*) FROM mms_merchant WHERE id = 1 AND name = '转角咖啡'"), "来源表一行不改");
    }

    @Test
    void migrationIsRerunnable() throws Exception
    {
        String text = new String(Files.readAllBytes(Paths.get(MIGRATION)), StandardCharsets.UTF_8);
        StringBuilder body = new StringBuilder();
        for (String line : text.split("\n")) if (!line.trim().startsWith("--")) body.append(line).append('\n');
        try (Connection c = source.getConnection(); Statement st = c.createStatement()) {
            for (String s : ItSchema.splitStatements(body.toString())) st.execute(s);
        }
        assertEquals(19, count("SELECT COUNT(*) FROM monopoly_shop"), "重跑不丢数据");
    }
}
