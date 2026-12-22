package com.chengyinhub.business.accountlink;

import com.chengyinhub.business.accountlink.AccountMergeRules.Action;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

import static org.junit.jupiter.api.Assertions.*;

/** 客服合并的会员列清单：建表语句里的每个会员列都必须有一条人工评审过的分类。 */
class AccountMergeRulesTest {
    @Test
    void everyMemberColumnInTheSchemaIsClassified() throws IOException {
        Set<String> known = new TreeSet<>(AccountDataInspectorCoverageTest.memberIdColumns());
        assertTrue(known.size() > 300, "建表语句没有被正确解析：" + known.size());
        AccountDataInspector.OTHER_COLUMNS.forEach(column -> known.add(column.key()));
        known.add("ums_member.invite_user_id");

        Set<String> missing = new TreeSet<>(known);
        missing.removeAll(AccountMergeRules.RULES.keySet());
        assertEquals(Set.of(), missing, "新增的会员列要先在 accountlink/member-columns.tsv 写明转移、合并、留下还是拦截");

        Set<String> stale = new TreeSet<>(AccountMergeRules.RULES.keySet());
        stale.removeAll(known);
        assertEquals(Set.of(), stale, "清单里的列在建表语句里不存在，可能写错了名字");
    }

    @Test
    void aColumnOutsideTheListBlocks() {
        assertEquals(Action.BLOCK, AccountMergeRules.of(new MemberColumn("brand_new_feature", "member_id")).action());
    }

    @Test
    void everyEntryHasAReasonAndAKnownRule() {
        AccountMergeRules.RULES.forEach((key, rule) -> {
            assertFalse(rule.kind().isBlank(), key);
            assertTrue(rule.reason().length() >= 6, key);
            boolean plain = List.of("-", "same-topic", "invitee").contains(rule.rule());
            assertTrue(plain || rule.option("key") != null || rule.option("route") != null, key + " " + rule.rule());
            if (rule.action() == Action.STAY || rule.action() == Action.BLOCK) {
                assertEquals("-", rule.rule(), key);
            }
        });
    }
}
