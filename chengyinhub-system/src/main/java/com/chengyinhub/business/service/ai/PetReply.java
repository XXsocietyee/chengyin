package com.chengyinhub.business.service.ai;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 宠物聊天回给手机的那一份。
 *
 * @param line 它说的话;没说成是 null
 * @param why  没说成的原因 off|limit|unsafe|slow|topic|error,只给代码用;说成了是 null
 * @param left 今天还剩几句
 */
public record PetReply(String line, String why, int left)
{
    public static PetReply yes(String line, int left) { return new PetReply(line, null, left); }

    public static PetReply no(String why) { return new PetReply(null, why, 0); }

    public Map<String, Object> body()
    {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", why == null);
        if (why != null)
        {
            out.put("why", why);
            return out;
        }
        out.put("line", line);
        out.put("ai", true);
        out.put("left", left);
        return out;
    }
}
