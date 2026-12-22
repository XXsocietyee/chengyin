package com.chengyinhub.business.accountlink;

/** 引用会员号的一列；同一列按类型存不同主体时，附带类型条件。 */
public class MemberColumn {
    private String tableName;
    private String columnName;
    private String typeColumn;
    private String typeValue;
    private boolean typeExcluded;

    public MemberColumn() { }

    MemberColumn(String tableName, String columnName) {
        this.tableName = tableName;
        this.columnName = columnName;
    }

    /** 只有类型等于该值的行才指向会员；其它行是队伍、俱乐部等，号码相同也不能算。 */
    static MemberColumn when(String tableName, String columnName, String typeColumn, String typeValue) {
        MemberColumn column = new MemberColumn(tableName, columnName);
        column.typeColumn = typeColumn;
        column.typeValue = typeValue;
        return column;
    }

    /** 除该类型以外的行都算会员数据。 */
    static MemberColumn unless(String tableName, String columnName, String typeColumn, String typeValue) {
        MemberColumn column = when(tableName, columnName, typeColumn, typeValue);
        column.typeExcluded = true;
        return column;
    }

    public String getTableName() { return tableName; }
    public void setTableName(String tableName) { this.tableName = tableName; }
    public String getColumnName() { return columnName; }
    public void setColumnName(String columnName) { this.columnName = columnName; }
    public String getTypeColumn() { return typeColumn; }
    public String getTypeValue() { return typeValue; }
    public boolean isTypeExcluded() { return typeExcluded; }

    String key() { return tableName + "." + columnName; }
}
