package com.chengyinhub.business.accountlink;

/** 引用会员号的一列。 */
public class MemberColumn {
    private String tableName;
    private String columnName;

    public MemberColumn() { }

    MemberColumn(String tableName, String columnName) {
        this.tableName = tableName;
        this.columnName = columnName;
    }

    public String getTableName() { return tableName; }
    public void setTableName(String tableName) { this.tableName = tableName; }
    public String getColumnName() { return columnName; }
    public void setColumnName(String columnName) { this.columnName = columnName; }

    String key() { return tableName + "." + columnName; }
}
