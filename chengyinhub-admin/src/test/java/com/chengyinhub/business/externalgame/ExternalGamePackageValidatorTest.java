package com.chengyinhub.business.externalgame;

import static org.junit.jupiter.api.Assertions.*;

import com.chengyinhub.business.service.support.externalgame.ExternalGamePackageValidator;
import com.chengyinhub.business.service.support.externalgame.ExternalGamePackageValidator.Rejected;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ExternalGamePackageValidatorTest {
    private static String code(byte[] archive) {
        return assertThrows(Rejected.class, () -> ExternalGamePackageValidator.validate(archive)).getCode();
    }

    @Test void acceptsAppShapedArchive() {
        var parsed = ExternalGamePackageValidator.validate(ExternalGameFixtures.archive("demo.game", "1.0.0"));
        assertEquals("demo.game", parsed.gameId());
        assertEquals(2, parsed.fileCount());
        assertEquals(List.of("storage"), parsed.permissions());
        assertEquals("4+", parsed.contentRating());
    }

    @Test void packageHashMatchesAppAlgorithmVector() {
        // path\0len\0data\0 over sorted paths — the same bytes the Swift hasher feeds.
        var files = new java.util.TreeMap<String, byte[]>();
        files.put("b.txt", "B".getBytes(StandardCharsets.UTF_8));
        files.put("a.html", "A".getBytes(StandardCharsets.UTF_8));
        String expected = ExternalGamePackageValidator.sha256("a.html\u00001\u0000A\u0000b.txt\u00001\u0000B\u0000".getBytes(StandardCharsets.UTF_8));
        assertEquals(expected, ExternalGamePackageValidator.packageSha256(files));
    }

    @Test void rejectsPaymentCodeInScripts() {
        var files = ExternalGameFixtures.files("<script>new PaymentRequest([], {})</script>");
        assertEquals("PAYMENT_DETECTED", code(ExternalGameFixtures.archive(ExternalGameFixtures.manifest("pay.game", "1.0.0", files), files)));
        var wx = ExternalGameFixtures.files("<a href=\"weixin://wap/pay?x\">pay</a>");
        assertEquals("PAYMENT_DETECTED", code(ExternalGameFixtures.archive(ExternalGameFixtures.manifest("pay.game", "1.0.0", wx), wx)));
    }

    @Test void rejectsForbiddenPermissionAndUnknownPermission() {
        var files = ExternalGameFixtures.files("<html></html>");
        Map<String, Object> manifest = ExternalGameFixtures.manifest("perm.game", "1.0.0", files);
        manifest.put("permissions", List.of("payment"));
        assertEquals("FORBIDDEN_PERMISSION", code(ExternalGameFixtures.archive(manifest, files)));
        manifest.put("permissions", List.of("camera"));
        assertEquals("FORBIDDEN_PERMISSION", code(ExternalGameFixtures.archive(manifest, files)));
        manifest.put("permissions", List.of("teleport"));
        assertEquals("FORBIDDEN_PERMISSION", code(ExternalGameFixtures.archive(manifest, files)));
    }

    @Test void rejectsDisallowedTypesTraversalAndHiddenFiles() {
        for (String path : List.of("evil.exe", "lib/native.dylib", "../escape.js", ".hidden.js", "a//b.js", "c:\\x.js", "/abs.js")) {
            var files = ExternalGameFixtures.files("<html></html>");
            files.put(path, "x".getBytes(StandardCharsets.UTF_8));
            String result = code(ExternalGameFixtures.archive(ExternalGameFixtures.manifest("type.game", "1.0.0", files), files));
            assertTrue(result.equals("DISALLOWED_FILE_TYPE") || result.equals("PATH_TRAVERSAL"), path + " -> " + result);
        }
    }

    @Test void rejectsOversizedFileAndPackage() {
        var big = ExternalGameFixtures.files("<html></html>");
        big.put("big.png", new byte[ExternalGamePackageValidator.MAX_FILE_BYTES + 1]);
        assertEquals("FILE_OVERSIZED", code(ExternalGameFixtures.archive(ExternalGameFixtures.manifest("big.game", "1.0.0", big), big)));
        assertEquals("PACKAGE_OVERSIZED", code(new byte[ExternalGamePackageValidator.MAX_ARCHIVE_BYTES + 1]));
    }

    @Test void rejectsHashMismatchZipAndMalformed() {
        var files = ExternalGameFixtures.files("<html></html>");
        Map<String, Object> manifest = ExternalGameFixtures.manifest("hash.game", "1.0.0", files);
        manifest.put("sha256", "0".repeat(64));
        assertEquals("HASH_MISMATCH", code(ExternalGameFixtures.archive(manifest, files)));
        assertEquals("UNSUPPORTED_ARCHIVE", code(new byte[] { 0x50, 0x4b, 3, 4 }));
        assertEquals("MALFORMED_ARCHIVE", code("{\"manifest\":1}".getBytes(StandardCharsets.UTF_8)));
    }

    @Test void rejectsBadManifestFieldsAndAnswers() {
        var files = ExternalGameFixtures.files("<html></html>");
        Map<String, Object> manifest = ExternalGameFixtures.manifest("Bad ID", "1.0.0", files);
        assertEquals("INVALID_ID", code(ExternalGameFixtures.archive(manifest, files)));
        manifest = ExternalGameFixtures.manifest("ok.game", "v1", files);
        assertEquals("INVALID_VERSION", code(ExternalGameFixtures.archive(manifest, files)));
        manifest = ExternalGameFixtures.manifest("ok.game", "1.0.0", files);
        manifest.put("contentRating", "18+");
        assertEquals("INVALID_RATING", code(ExternalGameFixtures.archive(manifest, files)));
        manifest = ExternalGameFixtures.manifest("ok.game", "1.0.0", files);
        manifest.put("entry", "js/game.js");
        assertEquals("DISALLOWED_FILE_TYPE", code(ExternalGameFixtures.archive(manifest, files)));
        manifest = ExternalGameFixtures.manifest("ok.game", "1.0.0", files);
        manifest.put("allowedDomains", List.of("127.0.0.1"));
        assertEquals("INVALID_DOMAIN", code(ExternalGameFixtures.archive(manifest, files)));
        manifest = ExternalGameFixtures.manifest("ok.game", "1.0.0", files);
        manifest.put("answers", List.of("42"));
        assertEquals("ANSWERS_FORBIDDEN", code(ExternalGameFixtures.archive(manifest, files)));
    }

    @Test void domainRulesMirrorApp() {
        assertTrue(ExternalGamePackageValidator.isValidDomain("cdn.example.com"));
        for (String bad : List.of("localhost", "a.local", "https://x.com", "x.com:8080", "*.x.com", "10.0.0.1", "x", "x.1"))
            assertFalse(ExternalGamePackageValidator.isValidDomain(bad), bad);
    }
}
