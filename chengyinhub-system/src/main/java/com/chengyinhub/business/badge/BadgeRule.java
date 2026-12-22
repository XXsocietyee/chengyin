package com.chengyinhub.business.badge;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * unlock_rule_json 解析结果。
 *
 * <p>P0:aggregate + threshold(调用方预聚合)。r17 v2 追加(全部可选,老规则解析结果不变):
 * window(natural_day_streak / iso_week_streak / rolling_days,配 windowDays)、
 * type="set" + items(全部拥有才授予)。解析失败保持 threshold=MAX、items 为空 → 永不授予。
 */
public class BadgeRule {
    public static final String TYPE_SET = "set";

    private String aggregate;
    private String aggregateField;
    private long threshold;
    private String type;
    private String window;
    private int windowDays;
    private List<String> items = new ArrayList<String>();

    public String getAggregate() { return aggregate; }
    public void setAggregate(String aggregate) { this.aggregate = aggregate; }
    public String getAggregateField() { return aggregateField; }
    public void setAggregateField(String aggregateField) { this.aggregateField = aggregateField; }
    public long getThreshold() { return threshold; }
    public void setThreshold(long threshold) { this.threshold = threshold; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getWindow() { return window; }
    public void setWindow(String window) { this.window = window; }
    public int getWindowDays() { return windowDays; }
    public void setWindowDays(int windowDays) { this.windowDays = windowDays; }
    public List<String> getItems() { return Collections.unmodifiableList(items); }
    public void setItems(List<String> items) { this.items = items == null ? new ArrayList<String>() : new ArrayList<String>(items); }

    public boolean isSet() { return TYPE_SET.equals(type); }
}
