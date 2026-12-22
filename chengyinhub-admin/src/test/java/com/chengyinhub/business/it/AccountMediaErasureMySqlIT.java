package com.chengyinhub.business.it;

import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.business.service.impl.AccountMediaErasureService.Source;
import com.chengyinhub.business.service.support.FileAddressColumns;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;

import static com.chengyinhub.business.it.AccountFootprintErasureScenarios.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 同一套用例跑在真 MySQL 与仓库真实 DDL 上,另验证迁移可重跑、未登记的列会停住任务、存量脚本与在线排队一致。 */
class AccountMediaErasureMySqlIT extends AccountMediaErasureScenarios {
    private AccountFootprintErasureMySqlIT fixture;

    @Override
    AccountFootprintErasureScenarios open() throws Exception {
        fixture = new AccountFootprintErasureMySqlIT();
        fixture.open();
        return fixture;
    }

    @Override
    void close() {
        fixture.close();
    }

    /** 夹具之外,再把结构快照里有的登记表全部按原样建出来。 */
    @Override
    Map<String, List<String>> searchableTables() throws Exception {
        String snapshot = Files.readString(P0AcceptanceSchema.repoRoot().resolve("sql/base_schema_20260818.sql"), StandardCharsets.UTF_8);
        for (String table : FileAddressColumns.searched().keySet()) {
            if (columns(table).isEmpty() && snapshot.contains("CREATE TABLE `" + table + "` (")) {
                P0AcceptanceSchema.baseTables(f.db, table);
            }
        }
        for (String[] later : new String[][] {{"community_post_media", "migration_community_post_platform_20260909.sql"},
                {"merchant_claim_proof", "migration_20260828_merchant_claim_ops.sql"},
                {"community_report_case", "migration_community_trust_20260828.sql"}}) {
            f.db.execute(AccountFootprintErasureMySqlIT.createTable(later[0], later[1]));
        }
        return FileAddressColumns.searched();
    }

    @Override
    int minimumColumns() {
        return 150;
    }

    @Override
    Map<String, Object> row(String table, String column, Object value) {
        Map<String, Object> row = super.row(table, column, value);
        if ("community_post_media".equals(table)) { // 法律保全中的广场媒体
            row.putAll(values("media_type", "IMAGE", "upload_state", "ATTACHED", "review_state", "PASS", "retention_state", "LEGAL_HOLD"));
        }
        if ("community_report_case".equals(table)) {
            row.putAll(values("target_type", "MEMBER", "anonymity_policy", "SUBJECT_HIDDEN", "priority_snapshot", "STANDARD", "stage", "SUBMITTED"));
        }
        return row;
    }

    @Test
    void anUnregisteredColumnThatLooksLikeAFileAddressStopsTheWholeRun() throws Exception {
        f.member(A);
        String photo = upload(A);
        f.deregister(A);
        f.db.execute("create table fixture_new_feature(id bigint primary key, banner_url varchar(255))");
        run(3);
        assertEquals("PENDING", state(photo));
        assertTrue(f.storage.looked.isEmpty());
        verify(f.alarms, times(3)).alarm(eq("注销照片文件删除已暂停"), contains("fixture_new_feature.banner_url"));

        f.db.execute("drop table fixture_new_feature");
        run(2);
        assertEquals(List.of(photo), f.storage.deleted);
    }

    @Test
    void theMigrationsCanRunTwiceAndKeepTheOwnersSettings() throws Exception {
        DriverManagerDataSource mysql = (DriverManagerDataSource) f.source;
        assertEquals("false", f.db.queryForObject("select config_value from sys_config where config_key=?", String.class,
                AccountMediaErasureService.SWITCH), "入库的开关默认关");
        P0AcceptanceSchema.baseTables(f.db, "sys_job");
        P0AcceptanceSchema.migrations(mysql, "migration_20261222_account_media_erasure_job_post_deploy.sql");
        f.db.update("update sys_config set config_value='true' where config_key=?", AccountMediaErasureService.SWITCH);
        f.db.update("update sys_job set status='1' where invoke_target='accountMediaErasureTask.run()'");

        P0AcceptanceSchema.migrations(mysql, "migration_20261222_account_media_erasure.sql",
                "migration_20261222_account_media_erasure_job_post_deploy.sql");

        assertEquals(List.of("true"), f.db.queryForList("select config_value from sys_config where config_key=?", String.class,
                AccountMediaErasureService.SWITCH));
        assertEquals(List.of("1"), f.db.queryForList("select status from sys_job where invoke_target='accountMediaErasureTask.run()'",
                String.class));
    }

    @Test
    void theCleanupScriptQueuesTheSameFilesBeforeItClearsTheRows() throws Exception {
        oldDeletedAccount();
        f.media.collect(A);
        Set<String> online = queue(A).keySet();
        assertTrue(online.size() > AccountMediaErasureService.SOURCES.size());
        f.db.update("delete from account_media_erasure");

        fixture.runCleanup(false);
        assertEquals(Map.of(), queue(A), "未批准时只能计数");
        fixture.runCleanup(true);
        assertEquals(online, queue(A).keySet(), "脚本与在线排队必须找到同一批文件");
        assertEquals(Map.of(), queue(B));
        assertEquals(0, f.count("roam_stamp", "member_id", A));
        Map<String, String> first = queue(A);
        fixture.runCleanup(true);
        assertEquals(first, queue(A));
    }

    @Test
    void theCleanupScriptRefusesToClearAnythingWithoutTheQueueTable() throws Exception {
        oldDeletedAccount();
        f.db.execute("drop table account_media_erasure");
        Map<String, String> before = f.snapshot(A);
        fixture.runCleanup(true);
        assertEquals(before, f.snapshot(A), "没有队列就清行会永久丢地址,必须一行不改");
    }

    private void oldDeletedAccount() throws Exception {
        f.member(A);
        f.member(B);
        for (Source source : AccountMediaErasureService.SOURCES) {
            seedSource(source, A);
            seedSource(source, B);
        }
        String[] k = {key("jpg"), key("png"), key("jpg"), key("jpg")};
        long asset = register(A, key("jpg"), "APPROVED");
        long other = register(B, key("jpg"), "APPROVED");
        f.insert("roam_stamp", values("member_id", A, "pic_url", "https:\\/\\/x.example.com\\/upload%2F" + k[0].substring(7) + "_160.jpg"));
        f.insert("game_task_submission", values("member_id", A, "status", "APPROVED", "evidence_json",
                "{\"a\":\"" + k[1] + ";" + k[2] + "?Signature=a\",\"b\":[\"media-asset:" + asset + "\",\"media-asset:" + other + "\",\""
                        + k[3] + "\",\"/profile/upload/2026/12/22/abc_1.png\",\"https://thirdwx.qlogo.cn/mmopen/132\"]}"));
        f.db.update("update ums_member set del_flag=2, deregister_status='COMPLETED' where id=?", A);
        f.db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,complete_time,create_time)"
                + " values(1,?,'COMPLETED',?,?,?,?)", A, new Date(0), new Date(1000), new Date(2000), new Date(0));
    }
}
