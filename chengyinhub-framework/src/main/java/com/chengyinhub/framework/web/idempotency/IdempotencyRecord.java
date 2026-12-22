package com.chengyinhub.framework.web.idempotency;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;

/** 幂等记录:处理中(P)或已完成(D,带首个请求的状态码/类型/响应体)。 */
final class IdempotencyRecord
{
    final boolean done;
    final String fingerprint;
    final int status;
    final String contentType;
    final byte[] body;

    private IdempotencyRecord(boolean done, String fingerprint, int status, String contentType, byte[] body)
    {
        this.done = done;
        this.fingerprint = fingerprint;
        this.status = status;
        this.contentType = contentType;
        this.body = body;
    }

    static IdempotencyRecord processing(String fingerprint)
    {
        return new IdempotencyRecord(false, fingerprint, 0, null, null);
    }

    static IdempotencyRecord done(String fingerprint, int status, String contentType, byte[] body)
    {
        return new IdempotencyRecord(true, fingerprint, status, contentType, body);
    }

    String encode()
    {
        JSONObject json = new JSONObject();
        json.put("s", done ? "D" : "P");
        json.put("f", fingerprint);
        if (done)
        {
            json.put("st", status);
            json.put("ct", contentType);
            json.put("b", Base64.getEncoder().encodeToString(body == null ? new byte[0] : body));
        }
        return json.toJSONString();
    }

    /** 损坏/未知格式返回 null,调用方按「处理中」保守处理。 */
    static IdempotencyRecord decode(String raw)
    {
        if (raw == null) return null;
        try
        {
            JSONObject json = JSON.parseObject(raw);
            String fingerprint = json.getString("f");
            if ("D".equals(json.getString("s")))
            {
                byte[] body = Base64.getDecoder().decode(json.getString("b"));
                return done(fingerprint, json.getIntValue("st"), json.getString("ct"), body);
            }
            return processing(fingerprint);
        }
        catch (RuntimeException e)
        {
            return null;
        }
    }

    String bodyText()
    {
        return body == null ? "" : new String(body, StandardCharsets.UTF_8);
    }
}
