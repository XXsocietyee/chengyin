package com.chengyinhub.business.service.support.externalgame;

import static org.junit.jupiter.api.Assertions.*;

import java.net.InetAddress;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** 同包测试:直接测解析、可嵌入判定与内网地址拦截(不出网)。 */
class HttpExternalGameLinkMetadataFetcherTest {

    @Test void parsesTitleOpenGraphAndDescription() {
        String html = "<html><head><title> Moon &amp; Runner </title>"
                + "<meta property=\"og:title\" content=\"Moon Runner (WebGL)\">"
                + "<meta name='description' content='Run on the moon'>"
                + "<meta property=\"og:image\" content=\"https://img.itch.zone/c.png\"></head></html>";
        ExternalGameLinkMetadata m = HttpExternalGameLinkMetadataFetcher.parse(200, "https://a.itch.io/m",
                Map.of("Content-Type", List.of("text/html; charset=utf-8")), html);
        assertEquals("OK", m.status());
        assertEquals("Moon Runner (WebGL)", m.title());
        assertEquals("Run on the moon", m.description());
        assertEquals("https://img.itch.zone/c.png", m.imageUrl());
        assertEquals(true, m.embeddable());
    }

    @Test void httpImageAndErrorsAreNotTrusted() {
        ExternalGameLinkMetadata m = HttpExternalGameLinkMetadataFetcher.parse(200, "https://a.itch.io/m", Map.of(),
                "<title>T</title><meta property=\"og:image\" content=\"http://insecure/x.png\">");
        assertNull(m.imageUrl(), "封面只收 https");
        assertEquals("T", m.title());
        ExternalGameLinkMetadata notFound = HttpExternalGameLinkMetadataFetcher.parse(404, "https://a.itch.io/m", Map.of(), "");
        assertEquals("UNAVAILABLE", notFound.status());
        assertEquals("HTTP_404", notFound.reason());
    }

    @Test void frameHeadersDecideEmbeddability() {
        assertFalse(HttpExternalGameLinkMetadataFetcher.embeddable("DENY", null));
        assertFalse(HttpExternalGameLinkMetadataFetcher.embeddable("sameorigin", null));
        assertFalse(HttpExternalGameLinkMetadataFetcher.embeddable(null, "default-src 'self'; frame-ancestors 'self'"));
        assertTrue(HttpExternalGameLinkMetadataFetcher.embeddable(null, "frame-ancestors *"));
        assertTrue(HttpExternalGameLinkMetadataFetcher.embeddable(null, "default-src 'self'"));
    }

    @Test void privateAndSpecialAddressesAreNeverFetched() throws Exception {
        for (String ip : new String[]{"127.0.0.1", "10.1.2.3", "172.16.0.5", "192.168.1.1", "169.254.169.254",
                "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fd00::1", "fe80::1"}) {
            assertFalse(HttpExternalGameLinkMetadataFetcher.isPublic(InetAddress.getByName(ip)), ip);
        }
        assertTrue(HttpExternalGameLinkMetadataFetcher.isPublic(InetAddress.getByName("93.184.216.34")));
    }
}
