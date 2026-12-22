package com.chengyinhub.business.service;

import java.util.Map;

/** be-platform L09:客户端 MetricKit 诊断接收。 */
public interface IAppDiagnosticsService {
    /**
     * 解析并落库一个请求体。参数不合法抛 {@link IllegalArgumentException}(消息可直接返回客户端),整批不写。
     *
     * @return {@code {accepted: 本次新写入条数, duplicates: 已存在而跳过的条数}}
     */
    Map<String, Object> ingest(String body);
}
