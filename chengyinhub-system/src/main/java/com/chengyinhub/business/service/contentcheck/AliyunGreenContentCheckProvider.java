package com.chengyinhub.business.service.contentcheck;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.stereotype.Component;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.aliyun.tea.TeaException;
import com.aliyun.teaopenapi.Client;
import com.aliyun.teaopenapi.models.Config;
import com.aliyun.teaopenapi.models.OpenApiRequest;
import com.aliyun.teaopenapi.models.Params;
import com.aliyun.teautil.models.RuntimeOptions;

/**
 * 阿里云内容安全增强版(Green 2022-03-02)。复用短信 SDK(dysmsapi20170525)已带进来的 tea-openapi
 * 通用 RPC 客户端与其签名,不新增依赖。接口事实见 docs/api/content-check.md。
 *
 * <p>发出去的只有:Service code、ServiceParameters 里的 content(或 imageUrl)与随机 dataId。
 */
@Component
public class AliyunGreenContentCheckProvider implements ContentCheckProvider
{
    public static final String NAME = "aliyun";
    static final String API_VERSION = "2022-03-02";
    static final String TEXT_ACTION = "TextModerationPlus";
    static final String IMAGE_ACTION = "ImageModeration";
    /** TextModerationPlus 单次 content 上限 2000 字符。 */
    static final int MAX_TEXT_CHARS = 2000;

    @Override
    public String name()
    {
        return NAME;
    }

    @Override
    public int maxTextChars()
    {
        return MAX_TEXT_CHARS;
    }

    @Override
    public Verdict checkText(String text, String requestId, Settings settings) throws Unavailable
    {
        JSONObject parameters = new JSONObject();
        parameters.put("content", text);
        parameters.put("dataId", requestId);
        return verdict(call(TEXT_ACTION, parameters, settings));
    }

    @Override
    public Verdict checkImage(String imageUrl, String requestId, Settings settings) throws Unavailable
    {
        JSONObject parameters = new JSONObject();
        parameters.put("imageUrl", imageUrl);
        parameters.put("dataId", requestId);
        return verdict(call(IMAGE_ACTION, parameters, settings));
    }

    /**
     * Code=200 且 Data.RiskLevel ∈ {none, low, medium, high} 才算有结论;其余一律 Unavailable。
     * 处置口径按阿里云文档:high 直接处置,medium 人工复核,low 只在需要高召回时才处理、平时与 none 同等对待。
     */
    static Verdict verdict(JSONObject body) throws Unavailable
    {
        if (body == null || body.getIntValue("Code", -1) != 200)
        {
            throw new Unavailable("code", false);
        }
        JSONObject data = body.getJSONObject("Data");
        String level = data == null ? null : data.getString("RiskLevel");
        if ("none".equals(level) || "low".equals(level))
        {
            return Verdict.PASS;
        }
        if ("high".equals(level))
        {
            return Verdict.VIOLATION;
        }
        if ("medium".equals(level))
        {
            return Verdict.REVIEW;
        }
        throw new Unavailable("risk-level", false);
    }

    private JSONObject call(String action, JSONObject parameters, Settings settings) throws Unavailable
    {
        String protocol = protocolFor(settings.endpoint());
        try
        {
            Config config = new Config()
                    .setAccessKeyId(settings.accessKeyId())
                    .setAccessKeySecret(settings.accessKeySecret())
                    .setEndpoint(settings.endpoint())
                    .setRegionId(settings.regionId())
                    .setProtocol(protocol)
                    .setConnectTimeout(settings.connectTimeoutMillis())
                    .setReadTimeout(settings.readTimeoutMillis());
            Client client = new Client(config);
            Params params = new Params()
                    .setAction(action)
                    .setVersion(API_VERSION)
                    .setProtocol(protocol.toUpperCase())
                    .setPathname("/")
                    .setMethod("POST")
                    .setAuthType("AK")
                    .setStyle("RPC")
                    .setReqBodyType("formData")
                    .setBodyType("json");
            Map<String, Object> form = new LinkedHashMap<>();
            form.put("Service", settings.service());
            form.put("ServiceParameters", parameters.toJSONString());
            OpenApiRequest request = new OpenApiRequest().setBody(form);
            // 重试由 FallbackContentChecker 统一控制(最多 1 次),SDK 自身不重试。
            RuntimeOptions runtime = new RuntimeOptions()
                    .setAutoretry(false)
                    .setMaxAttempts(1)
                    .setConnectTimeout(settings.connectTimeoutMillis())
                    .setReadTimeout(settings.readTimeoutMillis());
            Map<String, ?> response = client.callApi(params, request, runtime);
            Object body = response == null ? null : response.get("body");
            return body == null ? null : JSON.parseObject(JSON.toJSONString(body));
        }
        catch (TeaException e)
        {
            Integer status = e.getStatusCode();
            throw new Unavailable("http", status == null || status >= 500);
        }
        catch (Exception e)
        {
            // 超时 / 网络 / 解析失败;不带异常消息(可能含请求地址)。
            throw new Unavailable(e.getClass().getSimpleName(), true);
        }
    }

    /** 只有回环地址(本机假 provider)允许明文 http;其余一律 https。 */
    static String protocolFor(String endpoint)
    {
        String host = endpoint == null ? "" : endpoint.trim().toLowerCase();
        return host.startsWith("127.0.0.1:") || host.startsWith("localhost:") ? "http" : "https";
    }
}
