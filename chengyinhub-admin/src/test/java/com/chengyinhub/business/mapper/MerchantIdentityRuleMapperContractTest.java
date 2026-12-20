package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.MmsMerchant;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;

import java.io.InputStream;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * routes16 B22/B24(2026-12-19 模拟器):「这个账号算不算商户」只有一条口径 ——
 * 未删除、且待审(0)或已通过(1)的入驻行。驳回(2)或已删除的行不算:能当主理人,也能重新入驻,
 * 与 access/me、/merchant/info 只读未删除行的判定一致。
 */
class MerchantIdentityRuleMapperContractTest {
    private static final String NS = "com.chengyinhub.business.mapper.MmsMerchantMapper.";

    @Test
    void merchantIdentityCountsOnlyLivePendingOrApprovedRows() throws Exception {
        Configuration configuration = new Configuration();
        configuration.getTypeAliasRegistry().registerAlias("MmsMerchant", MmsMerchant.class);
        String resource = "mapper/business/MmsMerchantMapper.xml";
        try (InputStream input = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
        }

        String read = sql(configuration, NS + "countMerchantIdentityRowsByMemberId");
        String locked = sql(configuration, NS + "countMerchantIdentityRowsByMemberIdForUpdate");
        for (String one : new String[]{read, locked}) {
            assertTrue(one.contains("where member_id = ? and del_flag = 0 and status in (0, 1)"), one);
        }
        assertFalse(read.contains("for update"));
        assertTrue(locked.endsWith("for update"));
    }

    private static String sql(Configuration configuration, String statement) {
        return configuration.getMappedStatement(statement).getBoundSql(100092L)
                .getSql().replaceAll("\\s+", " ").trim().toLowerCase();
    }
}
