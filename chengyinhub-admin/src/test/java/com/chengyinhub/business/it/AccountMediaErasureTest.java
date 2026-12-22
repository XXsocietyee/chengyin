package com.chengyinhub.business.it;

import com.chengyinhub.business.service.support.FileAddressColumns;

import java.util.List;
import java.util.Map;

/** H2 版:清单登记的每一列都建出来逐列验证;真实列类型由 {@link AccountMediaErasureMySqlIT} 验证。 */
class AccountMediaErasureTest extends AccountMediaErasureScenarios {
    private AccountFootprintErasureTest fixture;

    @Override
    AccountFootprintErasureScenarios open() throws Exception {
        fixture = new AccountFootprintErasureTest();
        fixture.open();
        return fixture;
    }

    @Override
    void close() {
        fixture.close();
    }

    @Override
    Map<String, List<String>> searchableTables() {
        FileAddressColumns.searched().forEach((table, columns) -> {
            f.db.execute("create table if not exists " + table + "(id bigint auto_increment primary key)");
            for (String column : columns) {
                f.db.execute("alter table " + table + " add column if not exists " + column + " varchar(1000)");
            }
        });
        return FileAddressColumns.searched();
    }

    @Override
    int minimumColumns() {
        return FileAddressColumns.searched().values().stream().mapToInt(List::size).sum();
    }
}
