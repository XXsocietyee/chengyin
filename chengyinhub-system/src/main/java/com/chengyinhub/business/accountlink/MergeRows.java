package com.chengyinhub.business.accountlink;

/** 查询结果行：列名、行数、留下的行数、内容校验和，或表结构。各查询只填自己用到的字段。 */
public class MergeRows {
    private String name;
    private long total;
    private long stays;
    private String checksum;
    private String tableName;
    private String columnName;
    private boolean autoTime;
    private boolean generated;

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public long getTotal() { return total; }
    public void setTotal(long total) { this.total = total; }
    public long getStays() { return stays; }
    public void setStays(long stays) { this.stays = stays; }
    public String getChecksum() { return checksum; }
    public void setChecksum(String checksum) { this.checksum = checksum; }
    public String getTableName() { return tableName; }
    public void setTableName(String tableName) { this.tableName = tableName; }
    public String getColumnName() { return columnName; }
    public void setColumnName(String columnName) { this.columnName = columnName; }
    public boolean isAutoTime() { return autoTime; }
    public void setAutoTime(boolean autoTime) { this.autoTime = autoTime; }
    public boolean isGenerated() { return generated; }
    public void setGenerated(boolean generated) { this.generated = generated; }
}
