package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.vo.LocalLegendBoardRow;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.pooled.PooledDataSource;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactory;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 常客榜 SQL:每天最多一次、同次数按更早达到排、退出者不计、重新加入只从加入日起计、窗口外不计,
 * 读时隐藏此刻已退出的人,商家聚合其名下 type=2 据点。
 */
class LocalLegendMapperH2Test {
    private static final long STATION = 7L;
    private static final long MERCHANT = 70L;
    private static final LocalDate FOR_DATE = LocalDate.of(2026, 12, 19);
    private static final LocalDateTime WINDOW_START = FOR_DATE.minusDays(90).atStartOfDay();
    private static final LocalDateTime WINDOW_END = FOR_DATE.atStartOfDay();

    private SqlSessionFactory factory;

    @BeforeEach
    void setUp() throws Exception {
        Configuration configuration = new Configuration();
        PooledDataSource dataSource = new PooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:local_legend_" + System.nanoTime()
                        + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "");
        configuration.setEnvironment(new Environment("test", new JdbcTransactionFactory(), dataSource));
        String resource = "mapper/business/LocalLegendMapper.xml";
        try (InputStream in = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(in, configuration, resource, configuration.getSqlFragments()).parse();
        }
        factory = new SqlSessionFactoryBuilder().build(configuration);
        try (SqlSession session = factory.openSession(true);
             Statement st = session.getConnection().createStatement()) {
            st.execute("create table roam_shop_visit (id bigint auto_increment primary key, member_id bigint, "
                    + "session_id bigint, source_type tinyint, source_id bigint, shop_name varchar(128), "
                    + "visited_at timestamp)");
            st.execute("create table ums_member (id bigint primary key, nickname varchar(64), avatar varchar(255), "
                    + "del_flag int)");
            st.execute("create table roam_poi (id bigint primary key, name varchar(80), type tinyint, "
                    + "merchant_id bigint, status tinyint)");
            st.execute("create table local_legend_preference (member_id bigint primary key, opted_out tinyint, "
                    + "counted_from timestamp, update_time timestamp)");
            st.execute("create table local_legend_board (id bigint auto_increment primary key, "
                    + "place_type varchar(16), place_id bigint, rank_no int, member_id bigint, visit_days int, "
                    + "last_visit_day date, computed_for_date date, computed_at timestamp, "
                    + "unique (place_type, place_id, rank_no))");
            st.execute("insert into ums_member values (1,'小鹿','a1',0),(2,'阿柚','a2',0),(3,'Momo','a3',0),"
                    + "(4,'退出者','a4',0),(5,'注销者','a5',2),(6,'重新加入','a6',0)");
            // 据点 7、8 都属于商家 70;据点 9 是地标(无商家)
            st.execute("insert into roam_poi values (7,'老建筑咖啡',2,70,1),(8,'老建筑咖啡二店',2,70,1),"
                    + "(9,'外白渡桥',1,null,1)");
            st.execute("insert into local_legend_preference values (4,1,null,current_timestamp),"
                    + "(6,0,'2026-12-10 00:00:00',current_timestamp)");
        }
    }

    private void visit(long member, long poi, String at) throws Exception {
        try (SqlSession session = factory.openSession(true);
             Statement st = session.getConnection().createStatement()) {
            st.execute("insert into roam_shop_visit (member_id, session_id, source_type, source_id, shop_name, "
                    + "visited_at) values (" + member + ", " + (member * 1000 + poi) + ", 1, " + poi
                    + ", 'x', '" + at + "')");
        }
    }

    @Test
    void countsOneVisitPerDayAndBreaksTiesByEarlierReach() throws Exception {
        // 1:同一天三次 + 另一天一次 = 2 天,最后计入日 12-05
        visit(1, STATION, "2026-12-01 09:00:00");
        visit(1, STATION, "2026-12-01 12:00:00");
        visit(1, STATION, "2026-12-01 23:59:59");
        visit(1, STATION, "2026-12-05 10:00:00");
        // 2:两天,最后计入日 12-03 → 比 1 更早达到 2 次,排在 1 前
        visit(2, STATION, "2026-12-02 10:00:00");
        visit(2, STATION, "2026-12-03 10:00:00");
        // 3:一天;另一次在窗口外(太早)、一次是今天(快照窗口到昨天为止)
        visit(3, STATION, "2026-12-04 10:00:00");
        visit(3, STATION, "2026-09-01 10:00:00");
        visit(3, STATION, "2026-12-19 08:00:00");
        // 别的据点的到访不算
        visit(3, 9L, "2026-12-06 10:00:00");
        visit(3, 9L, "2026-12-07 10:00:00");
        visit(3, 9L, "2026-12-08 10:00:00");
        try (SqlSession session = factory.openSession(true)) {
            LocalLegendMapper mapper = session.getMapper(LocalLegendMapper.class);
            List<LocalLegendBoardRow> rows = mapper.selectPlaceAggregates("STATION", STATION, WINDOW_START, WINDOW_END, 20);
            assertEquals(Arrays.asList(2L, 1L, 3L), members(rows));
            assertEquals(Arrays.asList(2, 2, 1), days(rows));
            assertEquals(LocalDate.of(2026, 12, 3), rows.get(0).getLastVisitDay());
        }
    }

    @Test
    void sameCountAndSameDayFallsBackToMemberId() throws Exception {
        visit(2, STATION, "2026-12-03 10:00:00");
        visit(1, STATION, "2026-12-03 18:00:00");
        try (SqlSession session = factory.openSession(true)) {
            List<LocalLegendBoardRow> rows = session.getMapper(LocalLegendMapper.class)
                    .selectPlaceAggregates("STATION", STATION, WINDOW_START, WINDOW_END, 20);
            assertEquals(Arrays.asList(1L, 2L), members(rows));
        }
    }

    @Test
    void optedOutAndDeletedMembersAreExcludedAndRejoinCountsFromRejoinDay() throws Exception {
        for (String d : new String[]{"2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"}) {
            visit(4, STATION, d + " 10:00:00");   // 退出者
            visit(5, STATION, d + " 10:00:00");   // 注销者
            visit(6, STATION, d + " 10:00:00");   // 12-10 重新加入,这些都在加入前
        }
        visit(6, STATION, "2026-12-11 10:00:00");
        visit(1, STATION, "2026-12-01 10:00:00");
        try (SqlSession session = factory.openSession(true)) {
            LocalLegendMapper mapper = session.getMapper(LocalLegendMapper.class);
            List<LocalLegendBoardRow> rows = mapper.selectPlaceAggregates("STATION", STATION, WINDOW_START, WINDOW_END, 20);
            assertEquals(Arrays.asList(1L, 6L), members(rows), "退出者/注销者不上榜;重新加入只从加入日起计");
            assertEquals(Arrays.asList(1, 1), days(rows));
            assertEquals(2, mapper.countPlaceVisitors("STATION", STATION, WINDOW_START, WINDOW_END));
        }
    }

    @Test
    void merchantAggregatesItsStationsAsOnePlace() throws Exception {
        visit(1, 7L, "2026-12-01 10:00:00");
        visit(1, 8L, "2026-12-01 15:00:00");   // 同一天去两家分店,只算一天
        visit(1, 8L, "2026-12-02 15:00:00");
        visit(2, 9L, "2026-12-02 15:00:00");   // 地标不属于商家
        try (SqlSession session = factory.openSession(true)) {
            LocalLegendMapper mapper = session.getMapper(LocalLegendMapper.class);
            List<LocalLegendBoardRow> rows = mapper.selectPlaceAggregates("MERCHANT", MERCHANT, WINDOW_START, WINDOW_END, 20);
            assertEquals(Collections.singletonList(1L), members(rows));
            assertEquals(Collections.singletonList(2), days(rows));
            assertEquals(Collections.singletonList(MERCHANT),
                    mapper.selectMerchantCandidates(WINDOW_START, WINDOW_END, FOR_DATE, 0L, 50));
        }
    }

    @Test
    void boardReadHidesMembersWhoOptOutAfterComputeAndCandidatesSkipComputedPlaces() throws Exception {
        visit(1, STATION, "2026-12-01 10:00:00");
        visit(1, 9L, "2026-12-01 10:00:00");
        try (SqlSession session = factory.openSession(true)) {
            LocalLegendMapper mapper = session.getMapper(LocalLegendMapper.class);
            assertEquals(Arrays.asList(STATION, 9L),
                    mapper.selectStationCandidates(WINDOW_START, WINDOW_END, FOR_DATE, 0L, 50));
            assertEquals(Collections.singletonList(9L),
                    mapper.selectStationCandidates(WINDOW_START, WINDOW_END, FOR_DATE, STATION, 50), "keyset 往后翻");

            List<LocalLegendBoardRow> rows = new ArrayList<>();
            rows.add(row(1, 1L, 5));
            rows.add(row(2, 2L, 4));
            rows.add(row(3, 3L, 3));
            mapper.deleteBoard("STATION", STATION);
            mapper.insertBoardRows(rows);
            assertEquals(Collections.singletonList(9L),
                    mapper.selectStationCandidates(WINDOW_START, WINDOW_END, FOR_DATE, 0L, 50),
                    "当天已算过的据点下一轮跳过");

            mapper.upsertOptOut(2L, new Date());
            List<LocalLegendBoardRow> visible = mapper.selectVisibleBoard("STATION", STATION, 20);
            assertEquals(Arrays.asList(1L, 3L), members(visible), "退出立即从榜上隐藏,不等重算");
            assertEquals("小鹿", visible.get(0).getNickname());

            assertEquals(1, mapper.optIn(2L, FOR_DATE.atStartOfDay(), new Date()));
            assertEquals(0, mapper.optIn(1L, FOR_DATE.atStartOfDay(), new Date()), "没退出过的人不写行");
            assertTrue(mapper.selectPreference(2L).getCountedFrom() != null);

            // 重算可重跑:先删后插,行数不变
            mapper.deleteBoard("STATION", STATION);
            mapper.insertBoardRows(rows);
            assertEquals(3, mapper.selectVisibleBoard("STATION", STATION, 20).size());
        }
    }

    @Test
    void memberVisitDaysAreDistinct() throws Exception {
        visit(1, STATION, "2026-12-01 09:00:00");
        visit(1, STATION, "2026-12-01 21:00:00");
        visit(1, STATION, "2026-12-18 21:00:00");
        try (SqlSession session = factory.openSession(true)) {
            List<LocalDate> days = session.getMapper(LocalLegendMapper.class).selectMemberVisitDays(
                    "STATION", STATION, 1L, WINDOW_START, FOR_DATE.plusDays(1).atStartOfDay());
            assertEquals(Arrays.asList(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 18)), days);
        }
    }

    private static LocalLegendBoardRow row(int rank, long member, int days) {
        LocalLegendBoardRow r = new LocalLegendBoardRow();
        r.setPlaceType("STATION");
        r.setPlaceId(STATION);
        r.setRankNo(rank);
        r.setMemberId(member);
        r.setVisitDays(days);
        r.setLastVisitDay(LocalDate.of(2026, 12, 1));
        r.setComputedForDate(FOR_DATE);
        r.setComputedAt(new Date());
        return r;
    }

    private static List<Long> members(List<LocalLegendBoardRow> rows) {
        List<Long> out = new ArrayList<>();
        for (LocalLegendBoardRow r : rows) out.add(r.getMemberId());
        return out;
    }

    private static List<Integer> days(List<LocalLegendBoardRow> rows) {
        List<Integer> out = new ArrayList<>();
        for (LocalLegendBoardRow r : rows) out.add(r.getVisitDays());
        return out;
    }
}
