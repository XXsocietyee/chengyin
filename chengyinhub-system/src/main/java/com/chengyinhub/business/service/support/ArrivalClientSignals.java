package com.chengyinhub.business.service.support;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * /api/play/arrive 端上随定位上报的可选信号(L05):是否软件模拟定位、坐标系。
 * 只做留痕,不参与到达判定;旧客户端不带时为 {@link #NONE},请求指纹与改造前一致。
 */
public record ArrivalClientSignals(Boolean simulated, String coordSystem)
{
    public static final ArrivalClientSignals NONE = new ArrivalClientSignals(null, null);

    public static final String WGS84 = "WGS84";
    public static final String GCJ02 = "GCJ02";
    public static final String BD09 = "BD09";

    /** 认不出的取值按未上报处理,不拒绝请求(向后兼容)。 */
    public static ArrivalClientSignals parse(String simulatedRaw, String coordSystemRaw)
    {
        Boolean simulated = parseSimulated(simulatedRaw);
        String coordSystem = normalizeCoordSystem(coordSystemRaw);
        return simulated == null && coordSystem == null ? NONE : new ArrivalClientSignals(simulated, coordSystem);
    }

    static Boolean parseSimulated(String raw)
    {
        if (raw == null) return null;
        switch (raw.trim().toLowerCase(Locale.ROOT)) {
            case "true": case "1": return Boolean.TRUE;
            case "false": case "0": return Boolean.FALSE;
            default: return null;
        }
    }

    static String normalizeCoordSystem(String raw)
    {
        if (raw == null) return null;
        String value = raw.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        return WGS84.equals(value) || GCJ02.equals(value) || BD09.equals(value) ? value : null;
    }

    public boolean present()
    {
        return simulated != null || coordSystem != null;
    }

    /** 只追加真的上报了的项,与 locationTimestamp 进指纹的口径一致。 */
    public List<String> fingerprintParts()
    {
        List<String> parts = new ArrayList<>(2);
        if (simulated != null) parts.add("sim:" + simulated);
        if (coordSystem != null) parts.add("crs:" + coordSystem);
        return parts;
    }
}
