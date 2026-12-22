package com.chengyinhub.business.accountlink;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** 读取唯一的会员列分类清单 accountlink/member-columns.tsv；格式与规则说明见该文件头。 */
final class AccountMergeRules {
    enum Action { MOVE, MERGE, STAY, BLOCK }

    record Rule(Action action, String kind, String rule, String reason) {
        /** 形如 key=a,b 的规则取等号右边；不是该规则返回 null。 */
        String option(String name) {
            return rule.startsWith(name + "=") ? rule.substring(name.length() + 1) : null;
        }
    }

    static final Map<String, Rule> RULES = load();
    /** 不在清单里的会员列：不知道转移后会怎样，一律拦截。 */
    static final Rule UNKNOWN = new Rule(Action.BLOCK, "未分类", "-", "数据库里有清单之外的会员数据，需要开发人员先分类");

    private AccountMergeRules() { }

    static Rule of(MemberColumn column) {
        return RULES.getOrDefault(column.key(), UNKNOWN);
    }

    private static Map<String, Rule> load() {
        Map<String, Rule> rules = new LinkedHashMap<>();
        try (InputStream in = AccountMergeRules.class.getResourceAsStream("/accountlink/member-columns.tsv");
             BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            for (String line; (line = reader.readLine()) != null; ) {
                if (line.isBlank() || line.startsWith("#")) {
                    continue;
                }
                String[] cell = line.split("\t");
                if (cell.length != 5 || rules.put(cell[0],
                        new Rule(Action.valueOf(cell[1]), cell[2], cell[3], cell[4])) != null) {
                    throw new IllegalStateException("会员列分类清单有误：" + cell[0]);
                }
            }
        } catch (IOException failure) {
            throw new UncheckedIOException(failure);
        }
        return Collections.unmodifiableMap(rules);
    }
}
