package com.chengyinhub.business.service.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.sun.net.httpserver.HttpServer;

/** 发给 DeepSeek 的那一份里真的带着「关思考」,玩家的字只在用户那一格。 */
class OpenAiCompatibleLlmClientThinkingOffTest
{
    @Test
    void deepseekRequestTurnsThinkingOff() throws Exception
    {
        AtomicReference<String> sent = new AtomicReference<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            sent.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] reply = "{\"choices\":[{\"message\":{\"content\":\"ok\"}}]}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, reply.length);
            exchange.getResponseBody().write(reply);
            exchange.close();
        });
        server.start();
        try
        {
            String base = "http://127.0.0.1:" + server.getAddress().getPort() + "/api.deepseek.com";
            assertEquals("ok", new OpenAiCompatibleLlmClient("deepseek", base, "sk-test-key", "deepseek-flash", true, 3000,
                    new AiHttpAdmission(List.of(base))).chat("设定", "玩家的字"));
        }
        finally
        {
            server.stop(0);
        }
        JSONObject body = JSON.parseObject(sent.get());
        assertEquals("deepseek-flash", body.getString("model"));
        assertEquals("disabled", body.getJSONObject("thinking").getString("type"));
        assertEquals("设定", body.getJSONArray("messages").getJSONObject(0).getString("content"));
        assertEquals("玩家的字", body.getJSONArray("messages").getJSONObject(1).getString("content"));
    }
}
