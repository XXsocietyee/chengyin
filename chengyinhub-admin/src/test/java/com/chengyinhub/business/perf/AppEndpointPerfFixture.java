package com.chengyinhub.business.perf;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubLeader;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.domain.CmsRegistrationMerchant;
import com.chengyinhub.business.mapper.ClubLeaderMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMerchantMapper;
import com.chengyinhub.system.domain.SysCategory;
import com.chengyinhub.system.mapper.SysCategoryMapper;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.cache.CacheKey;
import org.apache.ibatis.datasource.pooled.PooledDataSource;
import org.apache.ibatis.executor.Executor;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.mapping.MappedStatement;
import org.apache.ibatis.plugin.Interceptor;
import org.apache.ibatis.plugin.Intercepts;
import org.apache.ibatis.plugin.Invocation;
import org.apache.ibatis.plugin.Signature;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.LocalCacheScope;
import org.apache.ibatis.session.ResultHandler;
import org.apache.ibatis.session.RowBounds;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;

import java.io.InputStream;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * K1 性能测试夹具:H2(MySQL 模式)内存库 + <b>生产</b> mapper XML(不是测试副本),
 * 种合成数据,并用 MyBatis 拦截器做「SQL 日志」——按 mapped statement id 计数每次请求发了几条 SQL。
 *
 * <p>只用合成数据:不连任何真实库,不含任何真实用户/位置数据。
 */
final class AppEndpointPerfFixture implements AutoCloseable {

    static final int CLUBS = 200;
    /** 「大团」:成员名单分页场景用。 */
    static final long BIG_CLUB_ID = 1L;
    static final int BIG_CLUB_MEMBERS = 2000;
    static final long HOT_TOPIC_ID = 900L;
    static final int HOT_TOPIC_MERCHANT_ROWS = 600;
    static final int CATEGORIES = 40;

    final SqlSession session;
    final PooledDataSource dataSource;
    final StatementLog log = new StatementLog();

    AppEndpointPerfFixture() throws Exception {
        dataSource = new PooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:k1_perf_" + UUID.randomUUID().toString().replace("-", "")
                        + ";MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE", "sa", "");
        Configuration config = new Configuration(new Environment("k1-perf", new JdbcTransactionFactory(), dataSource));
        // 每条语句都真打库,不让一级缓存把「逐团重复查询」的代价藏起来。
        config.setLocalCacheScope(LocalCacheScope.STATEMENT);
        config.getTypeAliasRegistry().registerAlias("Club", Club.class);
        config.getTypeAliasRegistry().registerAlias("ClubMember", ClubMember.class);
        config.getTypeAliasRegistry().registerAlias("ClubLeader", ClubLeader.class);
        config.getTypeAliasRegistry().registerAlias("CmsRegistrationMerchant", CmsRegistrationMerchant.class);
        config.getTypeAliasRegistry().registerAlias("SysCategory", SysCategory.class);
        config.addInterceptor(log);
        parse(config, "mapper/business/ClubMapper.xml");
        parse(config, "mapper/business/ClubMemberMapper.xml");
        parse(config, "mapper/business/ClubLeaderMapper.xml");
        parse(config, "mapper/business/CmsRegistrationMerchantMapper.xml");
        parse(config, "mapper/system/SysCategoryMapper.xml");
        session = new SqlSessionFactoryBuilder().build(config).openSession(true);
        try (Connection c = dataSource.getConnection()) {
            schema(c);
            seed(c);
        }
    }

    ClubMapper clubs() { return session.getMapper(ClubMapper.class); }
    ClubMemberMapper members() { return session.getMapper(ClubMemberMapper.class); }
    ClubLeaderMapper leaders() { return session.getMapper(ClubLeaderMapper.class); }
    CmsRegistrationMerchantMapper merchants() { return session.getMapper(CmsRegistrationMerchantMapper.class); }
    SysCategoryMapper categories() { return session.getMapper(SysCategoryMapper.class); }

    private static void parse(Configuration config, String resource) throws Exception {
        try (InputStream in = AppEndpointPerfFixture.class.getClassLoader().getResourceAsStream(resource)) {
            if (in == null) throw new IllegalStateException("missing " + resource);
            new XMLMapperBuilder(in, config, resource, config.getSqlFragments()).parse();
        }
    }

    private static void schema(Connection c) throws Exception {
        try (Statement st = c.createStatement()) {
            st.execute("create table club(id bigint primary key, member_id bigint, name varchar(100), logo varchar(255),"
                    + " cover varchar(255), description varchar(500), club_type varchar(32), club_types varchar(64),"
                    + " city varchar(32), level int, tags varchar(255), leader_name varchar(64), phone varchar(32),"
                    + " status bigint, member_count int, public_visible int, join_policy int, del_flag int default 0,"
                    + " create_time timestamp)");
            st.execute("create index idx_club_directory on club(del_flag, status, create_time)");
            st.execute("create table club_member(id bigint primary key, club_id bigint, member_id bigint, role int,"
                    + " status int, join_time timestamp, del_flag int default 0, review_reason varchar(500) default '',"
                    + " reviewer_member_id bigint, reviewed_at timestamp)");
            st.execute("create unique index uk_club_member_uniq on club_member(club_id, member_id)");
            st.execute("create index idx_club_member_roster on club_member(club_id, status, del_flag, join_time)");
            st.execute("create table club_leader(id bigint primary key, member_id bigint unique, leader_name varchar(64),"
                    + " phone varchar(32), identity varchar(64), co_founders varchar(255), has_experience int,"
                    + " experience varchar(255), max_event_size int, avg_event_size int, can_design_route int,"
                    + " can_design_task int, can_npc int, can_merchant_coop int, has_guide_cert int,"
                    + " cert_images varchar(255), level int, tags varchar(255), audit_by varchar(64), audit_time timestamp,"
                    + " status int, create_by varchar(64), create_time timestamp, update_by varchar(64),"
                    + " update_time timestamp, remark varchar(255), del_flag int default 0)");
            st.execute("create table ums_member(id bigint primary key, nickname varchar(64), avatar varchar(255))");
            st.execute("create table player_growth(member_id bigint primary key, level int)");
            st.execute("create table cms_registration_merchant(id bigint primary key, member_id bigint, topic_id bigint,"
                    + " mode int, node_id bigint, address_name varchar(255), longitude decimal(12,6), latitude decimal(12,6),"
                    + " address varchar(255), template_id bigint, pic_url varchar(255), email varchar(64),"
                    + " start_date timestamp, end_date timestamp, cooperate_date varchar(64), activity_desc varchar(500),"
                    + " limit_num int, rule_instructions varchar(500), validation_method int, question_name varchar(255),"
                    + " question_answer varchar(255), feedback_text varchar(255), coupon_id bigint, question_a varchar(64),"
                    + " question_b varchar(64), question_c varchar(64), question_d varchar(64), correct_answer varchar(8),"
                    + " status bigint, audit_status int, audit_time timestamp, sharing_rate decimal(8,4),"
                    + " sharing_amount decimal(12,2), reason varchar(255), del_flag int default 0, create_by varchar(64),"
                    + " create_time timestamp, update_by varchar(64), update_time timestamp)");
            st.execute("create index idx_crm_topic on cms_registration_merchant(topic_id)");
            st.execute("create table sys_category(id bigint primary key, type bigint, parent_id bigint,"
                    + " category_name varchar(64), level bigint, sort_id bigint, icon varchar(255), status int,"
                    + " del_flag int default 0, create_by varchar(64), create_time timestamp, update_by varchar(64),"
                    + " update_time timestamp, remark varchar(255))");
        }
    }

    /** 确定性合成数据(固定公式,不随机):每次跑同一份。 */
    private static void seed(Connection c) throws Exception {
        long base = Timestamp.valueOf("2026-01-01 00:00:00").getTime();
        try (PreparedStatement p = c.prepareStatement("insert into ums_member values (?,?,?)")) {
            for (long id = 1; id <= 5000; id++) {
                p.setLong(1, id); p.setString(2, "player-" + id); p.setString(3, "avatar-" + id); p.addBatch();
            }
            p.executeBatch();
        }
        try (PreparedStatement p = c.prepareStatement("insert into player_growth values (?,?)")) {
            for (long id = 1; id <= 5000; id += 2) { p.setLong(1, id); p.setInt(2, (int) (id % 9) + 1); p.addBatch(); }
            p.executeBatch();
        }
        try (PreparedStatement p = c.prepareStatement("insert into club(id, member_id, name, status, public_visible,"
                + " join_policy, del_flag, create_time, level, tags) values (?,?,?,?,?,?,?,?,?,?)")) {
            for (long id = 1; id <= CLUBS; id++) {
                p.setLong(1, id);
                if (id % 17 == 0) p.setNull(2, java.sql.Types.BIGINT); else p.setLong(2, 4000 + id);
                p.setString(3, "club-" + id);
                p.setLong(4, id % 11 == 0 ? 0 : 1);
                p.setInt(5, 1);
                p.setInt(6, (int) (id % 3 == 0 ? 1 : 0));
                p.setInt(7, id % 23 == 0 ? 1 : 0);
                p.setTimestamp(8, new Timestamp(base + id * 60_000L));
                p.setInt(9, 1);
                p.setString(10, "club-own-tag");
                p.addBatch();
            }
            p.executeBatch();
        }
        try (PreparedStatement p = c.prepareStatement("insert into club_leader(id, member_id, leader_name, level, tags,"
                + " status, del_flag) values (?,?,?,?,?,?,?)")) {
            for (long id = 1; id <= CLUBS; id++) {
                if (id % 4 == 0) continue; // 有的主理人没有档案
                p.setLong(1, id); p.setLong(2, 4000 + id); p.setString(3, "leader-" + id);
                p.setInt(4, (int) (id % 5) + 1); p.setString(5, "tag-" + id); p.setInt(6, 1);
                p.setInt(7, id % 13 == 0 ? 1 : 0);
                p.addBatch();
            }
            p.executeBatch();
        }
        try (PreparedStatement p = c.prepareStatement("insert into club_member(id, club_id, member_id, role, status,"
                + " join_time, del_flag) values (?,?,?,?,?,?,?)")) {
            long rowId = 1;
            for (long club = 1; club <= CLUBS; club++) {
                int n = club == BIG_CLUB_ID ? BIG_CLUB_MEMBERS : (int) (club * 7 % 41);
                for (int i = 0; i < n; i++) {
                    long member = (club * 31 + i) % 3900 + 1;
                    p.setLong(1, rowId++); p.setLong(2, club); p.setLong(3, member); p.setInt(4, i % 10 == 0 ? 1 : 0);
                    p.setInt(5, i % 9 == 0 ? 0 : 1);
                    // 故意造 join_time 并列与 NULL,钉住键集分页的边界。
                    if (i % 50 == 7) p.setNull(6, java.sql.Types.TIMESTAMP);
                    else p.setTimestamp(6, new Timestamp(base + (i / 3) * 1000L));
                    p.setInt(7, i % 29 == 0 ? 1 : 0);
                    p.addBatch();
                }
                // 部分主理人自己也在册(owner_in = 1)
                if (club % 2 == 0 && club % 17 != 0) {
                    p.setLong(1, rowId++); p.setLong(2, club); p.setLong(3, 4000 + club); p.setInt(4, 2);
                    p.setInt(5, 1); p.setTimestamp(6, new Timestamp(base)); p.setInt(7, 0); p.addBatch();
                }
            }
            p.executeBatch();
        }
        try (PreparedStatement p = c.prepareStatement("insert into cms_registration_merchant(id, member_id, topic_id,"
                + " node_id, status, del_flag, create_time) values (?,?,?,?,?,?,?)")) {
            long rowId = 1;
            for (long topic = HOT_TOPIC_ID; topic < HOT_TOPIC_ID + 5; topic++) {
                for (int i = 0; i < HOT_TOPIC_MERCHANT_ROWS; i++) {
                    p.setLong(1, rowId++); p.setLong(2, 100 + i % 50); p.setLong(3, topic); p.setLong(4, i % 30);
                    p.setLong(5, i % 4 == 0 ? 0 : 1); p.setInt(6, 0); p.setTimestamp(7, new Timestamp(base));
                    p.addBatch();
                }
            }
            p.executeBatch();
        }
        try (PreparedStatement p = c.prepareStatement("insert into sys_category(id, type, parent_id, category_name,"
                + " level, sort_id, status, del_flag) values (?,?,?,?,?,?,?,?)")) {
            for (long id = 1; id <= CATEGORIES; id++) {
                p.setLong(1, id); p.setLong(2, 1); p.setLong(3, 0); p.setString(4, "category-" + id);
                p.setLong(5, 1); p.setLong(6, id); p.setInt(7, 1); p.setInt(8, 0); p.addBatch();
            }
            p.executeBatch();
        }
    }

    @Override
    public void close() {
        session.close();
        dataSource.forceCloseAll();
    }

    /** SQL 日志:按 statement id 计数。{@link #reset()} 后开始新的一次「请求」。 */
    @Intercepts({
            @Signature(type = Executor.class, method = "query",
                    args = {MappedStatement.class, Object.class, RowBounds.class, ResultHandler.class}),
            @Signature(type = Executor.class, method = "query",
                    args = {MappedStatement.class, Object.class, RowBounds.class, ResultHandler.class,
                            CacheKey.class, BoundSql.class})
    })
    static final class StatementLog implements Interceptor {
        final Map<String, AtomicInteger> counts = new ConcurrentHashMap<>();
        final AtomicInteger total = new AtomicInteger();

        @Override
        public Object intercept(Invocation invocation) throws Throwable {
            MappedStatement ms = (MappedStatement) invocation.getArgs()[0];
            String id = ms.getId().substring(ms.getId().lastIndexOf('.', ms.getId().lastIndexOf('.') - 1) + 1);
            counts.computeIfAbsent(id, k -> new AtomicInteger()).incrementAndGet();
            total.incrementAndGet();
            return invocation.proceed();
        }

        void reset() { counts.clear(); total.set(0); }

        String summary() {
            StringBuilder sb = new StringBuilder();
            counts.entrySet().stream().sorted(Map.Entry.comparingByKey())
                    .forEach(e -> sb.append(e.getKey()).append('×').append(e.getValue().get()).append(' '));
            return sb.toString().trim();
        }
    }
}
