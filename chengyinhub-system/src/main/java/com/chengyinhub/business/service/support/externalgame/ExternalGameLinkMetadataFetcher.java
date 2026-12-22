package com.chengyinhub.business.service.support.externalgame;

/** 抓取链接游戏的标题/描述/封面与可嵌入性。实现必须防 SSRF;失败返回 UNAVAILABLE,不抛。 */
public interface ExternalGameLinkMetadataFetcher {
    ExternalGameLinkMetadata fetch(ExternalGameLinkPolicy.Accepted link);
}
