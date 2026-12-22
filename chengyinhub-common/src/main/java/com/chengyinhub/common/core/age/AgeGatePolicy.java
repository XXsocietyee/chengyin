package com.chengyinhub.common.core.age;

import java.time.LocalDate;
import com.chengyinhub.common.enums.AgeBand;
import com.chengyinhub.common.enums.AgeGatedFeature;

/**
 * 服务端年龄门禁,镜像 App 端 Core `AgePolicy.decision(_:for:)`(2026-12-22 业主决定:按市场、按年龄段和功能配置)。
 *
 * <p>一期(上线):两个市场都只面向 18 周岁及以上,teenAccessEnabled = false。
 * 二期:青少年开放,仅由经评审的部署配置 / 服务端开关打开(chengyin.age-policy.teen-access-enabled),不接受用户输入。
 *
 * <p>未记录年龄段(age_band 为空,即一期全部存量账号):一期客户端已做 18+ 确认,按成年处理,保持现状;
 * 二期打开后未记录 = UNKNOWN = 按未成年处理。
 * 条件(监护人同意、家庭活动、商店家长同意)由各功能自身流程执行;这里只做"未成年能否进入"的粗粒度拒绝。
 */
public final class AgeGatePolicy
{
    private AgeGatePolicy()
    {
    }

    /** 当前有效年龄段:adult_from 已到 → ADULT(满 18 当天自动结束)。 */
    public static AgeBand effectiveBand(String storedBand, LocalDate adultFrom, LocalDate today, boolean teenAccessEnabled)
    {
        if (adultFrom != null && today != null && !today.isBefore(adultFrom))
        {
            return AgeBand.ADULT;
        }
        AgeBand band = AgeBand.parse(storedBand);
        if (band == null)
        {
            return teenAccessEnabled ? AgeBand.UNKNOWN : AgeBand.ADULT;
        }
        return band;
    }

    public static boolean allows(AgeGatedFeature feature, AgeBand band, boolean teenAccessEnabled)
    {
        if (band == AgeBand.ADULT)
        {
            return true;
        }
        if (!teenAccessEnabled || (band != AgeBand.TEEN_EARLY && band != AgeBand.TEEN_LATE))
        {
            return false;
        }
        switch (feature)
        {
            case CLUB_JOIN:
            case EVENT_REGISTRATION:
            case PAID_ORDER:
                return true;
            default:
                return false;
        }
    }

    public static boolean allows(AgeGatedFeature feature, String storedBand, LocalDate adultFrom, LocalDate today,
            boolean teenAccessEnabled)
    {
        return allows(feature, effectiveBand(storedBand, adultFrom, today, teenAccessEnabled), teenAccessEnabled);
    }
}
