package com.chengyinhub.business.service.contentcheck;

/**
 * 第二审核通道的 provider。只做「把一段文本/一张图片送去审,返回结论」;开关、市场、限额、去重、
 * 切片、计数都在 {@link FallbackContentChecker},provider 不碰。
 *
 * <p>只允许发送:文本片段或图片地址本身 + 一个随机请求 id。不得发送会员 id、手机号、昵称字段、位置。
 * 任何无法确认的回答(超时、非 200、未知等级)一律抛 {@link Unavailable},由调用方 fail-closed。
 */
public interface ContentCheckProvider
{
    enum Verdict
    {
        PASS,
        VIOLATION,
        REVIEW
    }

    /** 一次调用需要的连接信息;密钥在这里只存在于内存。 */
    record Settings(String endpoint, String regionId, String accessKeyId, String accessKeySecret,
                    String service, int connectTimeoutMillis, int readTimeoutMillis)
    {
        @Override
        public String toString()
        {
            return "Settings[service=" + service + "]";
        }
    }

    /** provider 没给出可用结论。retryable=超时/网络/5xx,可以再试一次。消息里不带任何文本、地址或密钥。 */
    class Unavailable extends Exception
    {
        private static final long serialVersionUID = 1L;
        private final boolean retryable;

        public Unavailable(String reason, boolean retryable)
        {
            super(reason, null, false, false);
            this.retryable = retryable;
        }

        public boolean isRetryable()
        {
            return retryable;
        }
    }

    /** provider 名称,用于配置选择、计数与日志。 */
    String name();

    /** 单次文本调用允许的最大字符数(按 UTF-16 长度算,切片同时保证不切开一个字符)。 */
    int maxTextChars();

    Verdict checkText(String text, String requestId, Settings settings) throws Unavailable;

    Verdict checkImage(String imageUrl, String requestId, Settings settings) throws Unavailable;
}
