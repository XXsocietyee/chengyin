package com.chengyinhub.business.mapper;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;

import static org.junit.jupiter.api.Assertions.assertTrue;

/** review-1221 backend #4:自玩配额只算仍有效的通行证，过期的 90 天票不再让路线永久「已售罄」。 */
class SelfPlayQuotaCountSqlTest {

    @Test
    void quotaCountsPendingAndUnexpiredPaidPassesOnly() throws Exception {
        String source = new String(Files.readAllBytes(Paths.get(
                "../chengyinhub-system/src/main/resources/mapper/business/CmsRegistrationMapper.xml")),
                StandardCharsets.UTF_8).replaceAll("\\s+", " ");
        int start = source.indexOf("<select id=\"countActiveSelfPlayPasses\" resultType=\"int\">");
        int end = source.indexOf("</select>", start);
        assertTrue(start >= 0 && end > start, "必须存在自玩配额计数 SQL");
        String count = source.substring(start, end);
        assertTrue(count.contains("AND registration_status IN (1, 2)"), "取消 / 退款单仍不占位");
        assertTrue(count.contains("AND (registration_status = 1 OR expires_at IS NULL OR expires_at &gt; NOW())"),
                "已支付通行证过了有效期必须释放名额；待支付单照旧占位");
    }
}
