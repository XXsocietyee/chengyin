package com.chengyinhub.business.service.ai;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** K3-1224:短回包里的签名结果地址不得原样进日志。 */
class ImageSegClientLogRedactionTest {

    @Test
    void shortBodyWithSignedUrlIsMaskedBeforeLogging() {
        String body = "{\"Data\":{\"ImageURL\":\"https://example.invalid/out.png?Expires=1&Signature=abc\"},\"Code\":\"x\"}";
        String logged = ImageSegClient.brief(body);
        assertFalse(logged.contains("Signature"));
        assertFalse(logged.contains("example.invalid"));
        assertTrue(logged.contains("[url]"));
        assertTrue(logged.contains("\"Code\":\"x\""));
    }

    @Test
    void longBodyIsStillTruncated() {
        String logged = ImageSegClient.brief("x".repeat(1000));
        assertTrue(logged.length() <= 303);
    }
}
