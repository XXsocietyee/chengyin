package com.chengyinhub.business.perf;

import com.chengyinhub.system.domain.SysCategory;
import com.chengyinhub.system.mapper.SysCategoryMapper;
import com.chengyinhub.system.service.impl.SysCategoryServiceImpl;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.sql.Connection;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * 会员资料 sysCategoryList 来自 selectSysCategoryListByIds:顺序固定为 sort_id 升序(空值在前),再按 id。
 * 生产 mapper XML 上 H2(MySQL 模式)真跑,SQL 回源与缓存命中两条路径同序,重复读不变。
 */
class CategoryListByIdsOrderTest {
    private AppEndpointPerfFixture fx;

    @BeforeEach
    void setUp() throws Exception {
        fx = new AppEndpointPerfFixture();
        try (Connection c = fx.dataSource.getConnection(); Statement st = c.createStatement()) {
            st.execute("update sys_category set sort_id = 5 where id = 3");
            st.execute("update sys_category set sort_id = 1 where id = 12");
            st.execute("update sys_category set sort_id = 5 where id = 7");
            st.execute("update sys_category set sort_id = null where id = 20");
        }
    }

    @AfterEach
    void tearDown() {
        fx.close();
    }

    @Test
    void sqlAndCacheBothOrderBySortIdThenId() {
        String[] ids = {"7", "20", "3", "12", "999", "3"};
        List<String> expected = List.of("20", "12", "3", "7");

        SysCategoryMapper mapper = fx.categories();
        assertEquals(expected, ids(mapper.selectSysCategoryListByIds(ids)));
        assertEquals(expected, ids(mapper.selectSysCategoryListByIds(new String[] {"12", "3", "20", "7"})));

        SysCategoryServiceImpl svc = new SysCategoryServiceImpl();
        ReflectionTestUtils.setField(svc, "sysCategoryMapper", mapper);
        assertEquals(expected, ids(svc.selectSysCategoryListByIds(ids)), "cold read");
        assertEquals(expected, ids(svc.selectSysCategoryListByIds(new String[] {"3", "12", "7", "20"})), "warm read");
    }

    private static List<String> ids(List<SysCategory> rows) {
        List<String> out = new ArrayList<>();
        for (SysCategory c : rows) out.add(String.valueOf(c.getId()));
        return out;
    }
}
