package com.chengyinhub.business.service.impl;

import java.util.function.Supplier;

/** 测试用:真实 WxContentSecurityServiceImpl,只把对微信的 HTTP 出站换成本地应答。 */
public class FakeWechatContentSecurity extends WxContentSecurityServiceImpl
{
    private final Supplier<String> wechat;

    public FakeWechatContentSecurity(Supplier<String> wechat)
    {
        this.wechat = wechat;
    }

    @Override
    String sendPost(String url, String body, String contentType)
    {
        return wechat.get();
    }
}
