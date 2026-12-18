package com.chengyinhub.business.mapper;

import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 解析真 PassportMapper.xml,确认每条写都带归属 / 状态条件。真库行为(唯一键、生成列、LAST_INSERT_ID)
 * 由 com.chengyinhub.business.it.PassportMySqlIT 在 MySQL 8 上验证,这里不替代它。
 */
class PassportMapperXmlTest {
    private static Configuration config;

    @BeforeAll
    static void parse() throws Exception {
        config = new Configuration();
        String resource = "mapper/business/PassportMapper.xml";
        try (InputStream in = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(in, config, resource, config.getSqlFragments()).parse();
        }
    }

    private static String sql(String id, Map<String, Object> args) {
        BoundSql bound = config.getMappedStatement("com.chengyinhub.business.mapper.PassportMapper." + id).getBoundSql(args);
        return bound.getSql().replaceAll("\\s+", " ").trim().toLowerCase();
    }

    private static Map<String, Object> args(Object... kv) {
        Map<String, Object> m = new HashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    @Test
    void holderWritesAreScopedToHolderAndHeldStatus() {
        String shop = sql("updateClaimShop", args("id", 1L, "holderMemberId", 9L, "merchantId", 7L));
        assertTrue(shop.contains("holder_member_id = ? and status = 'held'"));
        String forfeit = sql("forfeitClaim", args("id", 1L, "holderMemberId", 9L, "now", null));
        assertTrue(forfeit.contains("holder_member_id = ? and status = 'held'"));
        String gift = sql("giftClaim", args("id", 1L, "fromMemberId", 9L, "toMemberId", 8L, "pickupCode", "1", "now", null));
        assertTrue(gift.contains("member_id = ? and holder_member_id = ?"));
        assertTrue(gift.contains("gifted_from_member_id is null and status = 'held'"));
    }

    @Test
    void pickupIsCasOnShopAndDeadline() {
        String s = sql("pickupClaim", args("id", 1L, "merchantId", 7L, "verifierMemberId", 5L, "now", null));
        assertTrue(s.contains("status = 'held' and pickup_merchant_id = ? and hold_until_utc > ?"));
    }

    @Test
    void numberAllocationIsAtomicAndBounded() {
        String bump = sql("bumpIssued", args("rewardId", 1L));
        assertTrue(bump.contains("issued = last_insert_id(issued + 1)"));
        assertTrue(bump.contains("issued < stock"));
        assertTrue(sql("lockRewardsBySet", args("setId", 1L)).endsWith("for update"));
        assertTrue(sql("selectRecyclableNo", args("rewardId", 1L)).contains("live.active_no = c.claim_no"));
    }

    @Test
    void playerReadsNeverExposeOtherMembersOrDrafts() {
        String sets = sql("selectVisibleSets", args("memberId", 9L, "cityCode", "310100"));
        assertTrue(sets.contains("s.status = 'live'"));
        assertTrue(sets.contains("mine.member_id = ?"));
        assertFalse(sets.contains("'draft'"));
        String stamps = sql("selectMemberStampsInSet", args("memberId", 9L, "setId", 1L));
        assertTrue(stamps.contains("p.member_id = ? and p.set_id = ?"));
        String merchants = sql("selectMerchantsByIds", args("ids", List.of(7L)));
        assertTrue(merchants.contains("m.status = 1"));
        assertFalse(merchants.contains("phone"), "商家只回公开字段");
    }

    @Test
    void stampTableStoresNoCoordinates() {
        String insert = sql("insertStamp", args());
        assertFalse(insert.contains("lat"));
        assertFalse(insert.contains("lng"));
    }
}
