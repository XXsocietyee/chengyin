package com.chengyinhub.business.domain;

import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 在场名单的「游戏」:TOPIC(topicId)、EVENT(activityId)或 CITY_GAME(monopoly / mist / orienteering,可带城市)。
 *
 * <p>只做语法校验(400);是否存在、是否开放、是否报名由 {@code PlayPresenceServiceImpl} 查库(404)。
 * 城市只影响 Redis 名单(一城一份),不影响回答(回答按 kind + id 记)。
 */
public final class PlayPresenceScope
{
    public enum Kind { TOPIC, EVENT, CITY_GAME }

    public static final Set<String> CITY_GAMES = Set.of("monopoly", "mist", "orienteering");

    /** 地级行政区划代码(六位,末两位 00):把「一城一份」的名单数量封顶在九千以内,不接受自由命名。 */
    private static final Pattern CITY_CODE = Pattern.compile("^[1-9][0-9]{3}00$");
    private static final Pattern NUMERIC_ID = Pattern.compile("^[1-9][0-9]{0,18}$");

    private final Kind kind;
    private final String id;
    private final String city;
    /** TOPIC / EVENT 解析一次得到的 id;CITY_GAME 为 null */
    private final Long numericId;

    private PlayPresenceScope(Kind kind, String id, String city, Long numericId)
    {
        this.kind = kind;
        this.id = id;
        this.city = city;
        this.numericId = numericId;
    }

    /** 服务端 / 测试直接构造;TOPIC / EVENT 的 id 必须是正的 long,否则抛 IllegalArgumentException。 */
    public static PlayPresenceScope of(Kind kind, String id, String city)
    {
        return new PlayPresenceScope(kind, id, city, kind == Kind.CITY_GAME ? null : Long.valueOf(id));
    }

    /** 解析请求体里的 scope;任何不认识的 kind / 不合法的 id / 城市 → null(调用方回 400)。 */
    public static PlayPresenceScope parse(Object raw)
    {
        if (!(raw instanceof Map))
        {
            return null;
        }
        Map<?, ?> map = (Map<?, ?>) raw;
        Object rawKind = map.get("kind");
        Object rawId = map.get("id");
        Object rawCity = map.get("city");
        if (!(rawKind instanceof String) || rawId == null || (rawCity != null && !(rawCity instanceof String)))
        {
            return null;
        }
        Kind kind;
        try
        {
            kind = Kind.valueOf((String) rawKind);
        }
        catch (IllegalArgumentException unknown)
        {
            return null;
        }
        String id;
        if (rawId instanceof Integer || rawId instanceof Long || rawId instanceof Short
                || rawId instanceof java.math.BigInteger)
        {
            id = rawId.toString();
        }
        else if (rawId instanceof String)
        {
            id = ((String) rawId).trim();
        }
        else
        {
            // 1.5 / 1.0 / 1e3 之类的小数、布尔、对象一律拒绝,不截断成别的游戏
            return null;
        }
        String city = rawCity == null ? null : ((String) rawCity).trim();
        if (city != null && city.isEmpty())
        {
            city = null;
        }
        switch (kind)
        {
            case TOPIC:
            case EVENT:
                if (!NUMERIC_ID.matcher(id).matches() || city != null)
                {
                    return null;
                }
                long numeric;
                try
                {
                    numeric = Long.parseLong(id);
                }
                catch (NumberFormatException outOfRange)
                {
                    return null;
                }
                return new PlayPresenceScope(kind, String.valueOf(numeric), null, numeric);
            case CITY_GAME:
                if (!CITY_GAMES.contains(id) || (city != null && !CITY_CODE.matcher(city).matches()))
                {
                    return null;
                }
                return new PlayPresenceScope(kind, id, city, null);
            default:
                return null;
        }
    }

    public Kind getKind()
    {
        return kind;
    }

    public String getId()
    {
        return id;
    }

    public String getCity()
    {
        return city;
    }

    public Long numericId()
    {
        return numericId;
    }

    /** 回答按游戏记(不分城市)。 */
    public String gameKey()
    {
        return kind.name() + ":" + id;
    }

    /** 名单按游戏 + 城市分。 */
    public String listKey()
    {
        return city == null ? gameKey() : gameKey() + ":" + city;
    }
}
