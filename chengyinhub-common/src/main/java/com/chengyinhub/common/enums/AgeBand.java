package com.chengyinhub.common.enums;

/**
 * 年龄段(ums_member.age_band)。取值与 App 端 Core `AgeBand` / CheinUI `CheinAgeBand` 一致。
 * 只存年龄段 + 满 18 周岁当天(adult_from),不存完整出生日期。
 */
public enum AgeBand
{
    /** 未提供 / 拒绝提供:按未成年人处理 */
    UNKNOWN,
    /** 低于该市场最小年龄(CN < 14, US < 13):不提供服务 */
    UNDER_MINIMUM,
    /** CN 14–15, US 13–15 */
    TEEN_EARLY,
    /** 16–17 */
    TEEN_LATE,
    /** 18 周岁及以上 */
    ADULT;

    public boolean isMinor()
    {
        return this != ADULT;
    }

    /** 库里的字符串;null / 空 → null(未记录),无法识别的值 → UNKNOWN(按未成年处理)。 */
    public static AgeBand parse(String value)
    {
        if (value == null || value.trim().isEmpty())
        {
            return null;
        }
        try
        {
            return AgeBand.valueOf(value.trim());
        }
        catch (IllegalArgumentException unknown)
        {
            return UNKNOWN;
        }
    }
}
