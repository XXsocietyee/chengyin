package com.chengyinhub.business.service.privacy;

import com.chengyinhub.business.service.privacy.PersonalDataCopyCatalog.Column;
import com.chengyinhub.business.service.privacy.PersonalDataCopyCatalog.Section;
import com.chengyinhub.business.service.privacy.PersonalDataCopyCatalog.Treatment;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 数据副本白名单的「没人表态就红」：已登记表里出现一列（新 migration 加列），却没在
 * {@link PersonalDataCopyCatalog} 里决定放不放 → 本测试失败，并列出是哪张表哪一列。
 */
class PersonalDataCopyCatalogCoverageTest {

    @Test
    void everyColumnOfEveryListedTableHasADecision() throws Exception {
        List<String> problems = undecided(RepoSchemaColumns.repoSources());
        assertTrue(problems.isEmpty(), "数据副本白名单需要表态(放入或写明不放的原因),"
                + "改 PersonalDataCopyCatalog + PersonalDataCopyMapper.xml + docs/api/personal-data-copy.md:\n"
                + String.join("\n", problems));
    }

    /** 负控：仓库里给已登记表加一列（模拟一条新 migration）且没人表态 → 必须被点名。 */
    @Test
    void aNewColumnNobodyDecidedOnIsReported() throws Exception {
        List<RepoSchemaColumns.Source> sources = new ArrayList<>(RepoSchemaColumns.repoSources());
        sources.add(new RepoSchemaColumns.Source("migration_29991231_new_personal_column.sql",
                "ALTER TABLE ums_member ADD COLUMN passport_no VARCHAR(32) NULL;\n"
                        + "SET @s := 'ALTER TABLE im_message ADD COLUMN read_by_receiver_at DATETIME NULL';\n"));
        List<String> problems = undecided(sources);
        assertEquals(List.of("ums_member.passport_no: 没有决定", "im_message.read_by_receiver_at: 没有决定"), problems);
    }

    @Test
    void mapperSelectsExactlyTheIncludedColumnsOfEachSection() throws Exception {
        String xml = Files.readString(RepoSchemaColumns.repoRoot().resolve(
                "chengyinhub-system/src/main/resources/mapper/business/PersonalDataCopyMapper.xml"), StandardCharsets.UTF_8);
        for (Section section : PersonalDataCopyCatalog.sections()) {
            String id = "select" + Character.toUpperCase(section.key().charAt(0)) + section.key().substring(1);
            Matcher m = Pattern.compile("(?s)<select id=\"" + id + "\"[^>]*>\\s*select (.*?)\\s+from ").matcher(xml);
            assertTrue(m.find(), "mapper 缺少段查询 " + id);
            List<String> selected = new ArrayList<>();
            for (String column : m.group(1).split(",")) {
                String name = column.trim();
                if (name.equals("m.nickname as nickname")) continue; // 关注段：对方公开昵称
                // 提现资料：「case when x_enc is null then x else x_enc end as x」只算列 x（密文与老明文二选一）。
                Matcher alias = Pattern.compile("(?i)^case when ([a-z_]+)_enc is null then \\1 else \\1_enc end as \\1$")
                        .matcher(name);
                if (alias.matches()) name = alias.group(1);
                assertFalse(name.contains(" "), "段 " + section.key() + " 的 select 只能是列名:" + name);
                selected.add(name.matches("^[a-z]\\.[a-z_]+$") ? name.substring(2) : name);
            }
            assertEquals(section.includedColumns(), selected, "段 " + section.key() + " 的 select 列必须与白名单一致");
            if (section.paged()) {
                assertTrue(xml.contains("<select id=\"count" + id.substring("select".length()) + "\""),
                        "分页段要有计数查询(下载前判断是否超上限):" + section.key());
            }
        }
    }

    @Test
    void secretsHashesAndRawProviderIdsAreNeverIncludedPlain() {
        // 按下划线分词比对，geohash7（地点精度）这类不是哈希的列不误伤。
        List<String> forbidden = Arrays.asList("password", "token", "hash", "fingerprint", "secret", "open_id",
                "openid", "union_id", "apple_id", "verification_code", "qrcode", "id_card", "transaction_id");
        // 本人自己的 IP 与设备文字(登录、同意、浏览、工单)按负责人 2026-12-23 的决定放进副本,不在此列。
        for (Section section : PersonalDataCopyCatalog.sections()) {
            for (Column column : section.columns()) {
                if (!column.included() || column.treatment() != Treatment.PLAIN) continue;
                String wrapped = "_" + column.name() + "_";
                for (String word : forbidden) {
                    assertFalse(wrapped.contains("_" + word + "_"),
                            section.key() + "." + column.name() + " 不得原样放进副本(" + word + ")");
                }
            }
        }
    }

    @Test
    void everyListedTableIsInTheLegalDocument() throws Exception {
        String doc = Files.readString(RepoSchemaColumns.repoRoot().resolve("docs/api/personal-data-copy.md"),
                StandardCharsets.UTF_8);
        for (String table : PersonalDataCopyCatalog.decisionsByTable().keySet()) {
            assertTrue(doc.contains("`" + table + "`"), "docs/api/personal-data-copy.md 没写到表 " + table);
        }
    }

    static List<String> undecided(List<RepoSchemaColumns.Source> sources) {
        List<String> problems = new ArrayList<>();
        for (Map.Entry<String, Map<String, Column>> table : PersonalDataCopyCatalog.decisionsByTable().entrySet()) {
            Map<String, String> schema = RepoSchemaColumns.columns(sources, table.getKey());
            if (schema.isEmpty()) {
                problems.add(table.getKey() + ": 仓库 DDL 里找不到这张表");
                continue;
            }
            for (String column : schema.keySet()) {
                if (!table.getValue().containsKey(column)) problems.add(table.getKey() + "." + column + ": 没有决定");
            }
            for (String decided : new TreeSet<>(table.getValue().keySet())) {
                if (!schema.containsKey(decided)) problems.add(table.getKey() + "." + decided + ": 白名单里有、库里没有");
            }
        }
        return problems;
    }

    /** 供 IT 用：表 → 列名 → 类型。 */
    static Map<String, Map<String, String>> listedTableColumns() throws Exception {
        List<RepoSchemaColumns.Source> sources = RepoSchemaColumns.repoSources();
        Map<String, Map<String, String>> tables = new LinkedHashMap<>();
        for (String table : PersonalDataCopyCatalog.decisionsByTable().keySet()) {
            tables.put(table, RepoSchemaColumns.columns(sources, table));
        }
        return tables;
    }
}
