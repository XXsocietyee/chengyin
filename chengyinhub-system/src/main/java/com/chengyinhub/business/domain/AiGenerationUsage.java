package com.chengyinhub.business.domain;

/** Internal audit totals only. Unavailable evidence is absent, never a synthetic zero. */
public record AiGenerationUsage(boolean topicAttribution, Logs logs, Receipts receipts) {
    public record Logs(long total, long inputRejected, long cacheHits, long otherLocal,
            long knownOutput, long unknownOutput, long inputTokens, long outputTokens,
            long missingInput, long missingShopTopic) { }

    public record Receipts(long expected, long missing, long duplicate, long uncertain) { }
}
