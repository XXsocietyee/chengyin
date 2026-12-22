package com.chengyinhub.business.externalgame;

import static org.junit.jupiter.api.Assertions.*;

import com.chengyinhub.business.service.support.externalgame.ExternalGameKind;
import com.chengyinhub.business.service.support.externalgame.ExternalGameLinkPolicy;
import java.util.List;
import org.junit.jupiter.api.Test;

class ExternalGameLinkPolicyTest {
    private final ExternalGameLinkPolicy policy = ExternalGameLinkPolicy.defaults();

    private String code(String url) {
        return assertThrows(ExternalGameLinkPolicy.Rejected.class, () -> policy.check(url)).getCode();
    }

    @Test void acceptsHttpsOnAllowListedHostsAndNormalisesHost() {
        assertEquals("someone.itch.io", policy.check("https://SomeOne.Itch.IO/game?x=1#start").host());
        assertEquals("itch.io", policy.check("https://itch.io/embed-upload/1").host());
        assertEquals("a.github.io", policy.check("https://a.github.io:443/g/").host());
    }

    @Test void rejectsEverythingElse() {
        assertEquals("LINK_SCHEME", code("http://someone.itch.io/"));
        assertEquals("LINK_SCHEME", code("javascript:alert(1)"));
        assertEquals("LINK_SCHEME", code("data:text/html,hi"));
        assertEquals("LINK_USERINFO", code("https://a:b@someone.itch.io/"));
        assertEquals("LINK_PORT", code("https://someone.itch.io:8080/"));
        assertEquals("LINK_HOST", code("https://10.0.0.1/"));
        assertEquals("LINK_HOST", code("https://[::1]/"));
        assertEquals("LINK_HOST", code("https://localhost/"));
        assertEquals("LINK_HOST_NOT_ALLOWED", code("https://github.io.evil.com/"));
        assertEquals("LINK_HOST_NOT_ALLOWED", code("https://github.io/"), "*.github.io 不匹配 github.io 本身");
        assertEquals("LINK_INVALID", code("https://a.github.io/x/../../etc"));
        assertEquals("LINK_INVALID", code("https://a.github.io/a b"));
        assertEquals("LINK_MISSING", code("  "));
        assertEquals("LINK_TOO_LONG", code("https://a.github.io/" + "x".repeat(2100)));
    }

    @Test void configuredAllowListReplacesDefaults() {
        ExternalGameLinkPolicy custom = ExternalGameLinkPolicy.fromConfig("games.example.org, *.cdn.example.net");
        assertTrue(custom.allowed("games.example.org"));
        assertTrue(custom.allowed("eu.cdn.example.net"));
        assertFalse(custom.allowed("someone.itch.io"));
        assertEquals(List.of("games.example.org", "*.cdn.example.net"), custom.describe());
    }

    @Test void everyKindDeclaresAtLeastOneSourceAndDefaultsFollowTheSource() {
        for (ExternalGameKind kind : ExternalGameKind.values()) assertFalse(kind.sources().isEmpty(), kind.name());
        assertEquals(ExternalGameKind.HTML_PACKAGE, ExternalGameKind.parse(null, ExternalGameKind.Source.PACKAGE));
        assertEquals(ExternalGameKind.HTML5_LINK, ExternalGameKind.parse("", ExternalGameKind.Source.LINK));
        assertEquals(ExternalGameKind.AR_SCENE, ExternalGameKind.parse(null, ExternalGameKind.Source.AR_MODEL));
        assertEquals(ExternalGameKind.WEBGL_LINK, ExternalGameKind.parse("webgl_link", ExternalGameKind.Source.LINK));
        assertNull(ExternalGameKind.parse("UNITY", ExternalGameKind.Source.LINK));
    }
}
