package com.chengyinhub.business.it;

import com.chengyinhub.business.service.impl.R17R3BSecondRouteOrderTest;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import javax.sql.DataSource;

/** r17 R3B 6:同一组「一次通关最多一张折扣单」用例跑真 MySQL 8(默认可重复读 + InnoDB 行锁)。fixture 连不上即失败,不静默跳过。 */
class SecondRouteOrderMyBatisTest extends R17R3BSecondRouteOrderTest {

    @Override
    protected DataSource dataSource() throws Exception {
        DriverManagerDataSource source = new DriverManagerDataSource(
                MybatisItDatabase.url("second_route_order"), MybatisItDatabase.user(), MybatisItDatabase.password());
        source.setDriverClassName("com.mysql.cj.jdbc.Driver");
        return source;
    }
}
