package com.chengyinhub.business.accountlink;

import java.util.ArrayList;
import java.util.List;

/** 一个可转移的会员列，以及判断「两边都有同一项」和逐行更新需要的表结构。名称只来自 information_schema 与代码内清单。 */
public class MergeColumn {
    private final MemberColumn column;
    private final AccountMergeRules.Rule rule;
    private final List<String> columns = new ArrayList<>();
    private final List<String> primaryKey = new ArrayList<>();
    /** 含本列的唯一键，去掉本列后的其余列；为空列表表示每个会员只能有一行。 */
    private final List<List<String>> uniqueKeys = new ArrayList<>();
    /** ON UPDATE CURRENT_TIMESTAMP 的列：换归属不是业务变更，保持原时间，不影响按时间排的名次。 */
    private final List<String> autoTimeColumns = new ArrayList<>();
    /** 同表的其它会员列。 */
    private final List<String> pairColumns = new ArrayList<>();

    MergeColumn(MemberColumn column, AccountMergeRules.Rule rule) {
        this.column = column;
        this.rule = rule;
    }

    AccountMergeRules.Rule rule() { return rule; }
    String key() { return column.key(); }

    public String getTable() { return column.getTableName(); }
    public String getColumn() { return column.getColumnName(); }
    public String getTypeColumn() { return column.getTypeColumn(); }
    public String getTypeValue() { return column.getTypeValue(); }
    public boolean isTypeExcluded() { return column.isTypeExcluded(); }
    public List<String> getColumns() { return columns; }
    public List<String> getPrimaryKey() { return primaryKey; }
    public List<List<String>> getUniqueKeys() { return uniqueKeys; }
    public List<String> getAutoTimeColumns() { return autoTimeColumns; }
    public List<String> getPairColumns() { return pairColumns; }

    /** 两个账号之间的关注、拉黑等，转移后会变成自己对自己，留下。 */
    public boolean isPairStays() {
        return rule.action() == AccountMergeRules.Action.MERGE && !pairColumns.isEmpty();
    }
    public boolean isSameTopic() { return "same-topic".equals(rule.rule()); }
    public String getRouteColumn() { return rule.option("route"); }
    public boolean isInvitee() { return "invitee".equals(rule.rule()); }

    /** 没有任何「留下」的条件。 */
    public boolean isAlwaysMoves() {
        return !isPairStays() && uniqueKeys.isEmpty() && !isSameTopic() && getRouteColumn() == null && !isInvitee();
    }
}
