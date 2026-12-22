package com.chengyinhub.business.mapper;

import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** r17 R3B 5:通票「单买合计」只能用现在真能单买到的路线;停售 / 下架 / 未开售 / 已过售止的价不算数。 */
class SelfPlayPricesOnSaleSqlTest {

    @Test
    void onlyTopicsThatCanBeBoughtNowCount() throws Exception {
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:self_play_prices_" + java.util.UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        JdbcTemplate jdbc = new JdbcTemplate(source);
        jdbc.execute("CREATE TABLE cms_topic (id BIGINT PRIMARY KEY, self_play INT, self_play_price DECIMAL(10,2), status INT, user_status INT,"
                + " del_flag INT, lifecycle INT, selling_started_at DATETIME, sale_end_at DATETIME)");
        String past = "DATEADD('DAY',-1,NOW())", future = "DATEADD('DAY',1,NOW())";
        String[] rows = {
                "1,1,29,1,1,0,3," + past + "," + future,     // 在售
                "2,1,29,0,1,0,3," + past + "," + future,     // 下架
                "3,1,29,1,0,0,3," + past + "," + future,     // 内容打回
                "4,1,29,1,1,2,3," + past + "," + future,     // 已删
                "5,1,29,1,1,0,4," + past + "," + future,     // 停售
                "6,1,29,1,1,0,2," + past + "," + future,     // 未开售
                "7,1,29,1,1,0,3," + future + "," + future,   // 没到开售时刻
                "8,1,29,1,1,0,3," + past + "," + past,       // 过了售止
                "9,1,29,1,1,0,3," + past + ",NULL",          // 缺售止:售卖闸会拒
                "10,0,29,1,1,0,3," + past + "," + future,    // 没开自玩
                "11,1,NULL,1,1,0,3," + past + "," + future}; // 没有价
        for (String row : rows) jdbc.execute("INSERT INTO cms_topic VALUES (" + row + ")");
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/MarketingProductMapper.xml"));
        MarketingProductMapper mapper = new SqlSessionTemplate(factory.getObject()).getMapper(MarketingProductMapper.class);
        List<Long> ids = new ArrayList<>();
        for (long id = 1; id <= rows.length; id++) ids.add(id);
        assertEquals(List.of(1L), mapper.selectSelfPlayPrices(ids).stream().map(t -> t.getId()).toList());
    }
}
