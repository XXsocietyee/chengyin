package com.chengyinhub.business.service.support;

import com.chengyinhub.business.service.support.QuestPackageSigner.Asset;
import com.chengyinhub.business.service.support.QuestPackageSigner.Release;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.Signature;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;

class QuestPackageSignerTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Release RELEASE = new Release(71, "p3", "harbor", "1.2.0", "1.0.0",
            List.of("zh-Hans", "en"), "12+", true, "base");
    private static final String THEME = """
            {"topicId":71,"contentVersion":"p3","style":"PAPER","chapters":[{"id":1,"stations":[
              {"nodeId":9,"task":"game.qa@1","before":"抵达","after":"完成",
               "trigger":{"triggerMode":"manual","nonSequential":false}}]}]}
            """;

    private static Asset theme(String text) {
        return new Asset("theme.json", "base", true, text.getBytes(UTF_8));
    }

    private static ObjectNode snapshot() {
        ObjectNode frozen = JSON.createObjectNode();
        frozen.putObject("themeConfig");
        ObjectNode configs = frozen.putObject("nodeConfigs");
        configs.putObject("9").putObject("qa").put("enabled", true).put("answer", "private-value");
        configs.putObject("10").putObject("sort").put("enabled", true);
        return frozen;
    }

    @Test
    void signsOriginalManifestBytesAndHashesDetachedFilesWithoutLeakingSnapshot() throws Exception {
        KeyPair pair = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        byte[] input = "abc".getBytes(UTF_8);
        Asset text = new Asset("media/notes.txt", "rich", false, input);
        input[0] = 0;
        text.bytes()[1] = 0;
        byte[] bytes = QuestPackageSigner.sign("preview-1", pair.getPrivate(), RELEASE, snapshot(),
                List.of(theme(THEME), text));
        JsonNode envelope = JSON.readTree(bytes);
        assertEquals(2, envelope.size());
        byte[] manifest = Base64.getDecoder().decode(envelope.get("manifest").asText());
        byte[] signature = Base64.getDecoder().decode(envelope.get("signature").asText());
        assertEquals(64, signature.length);
        assertEquals(Base64.getEncoder().encodeToString(signature), envelope.get("signature").asText());
        Signature verifier = Signature.getInstance("Ed25519");
        verifier.initVerify(pair.getPublic());
        verifier.update(manifest);
        assertTrue(verifier.verify(signature));

        JsonNode root = JSON.readTree(manifest);
        assertEquals(11, root.size());
        assertEquals("harbor", root.get("id").textValue());
        assertEquals("1.2.0", root.get("semver").textValue());
        assertEquals(1, root.get("schemaVersion").intValue());
        assertEquals("1.0.0", root.get("minAppVersion").textValue());
        assertEquals("12+", root.get("ageRating").textValue());
        assertEquals("preview-1", root.get("signer").textValue());
        assertEquals("base", root.get("offlineTier").textValue());
        assertTrue(root.get("previewPack").booleanValue());
        assertEquals(JSON.valueToTree(RELEASE.locales()), root.get("locales"));
        assertEquals(JSON.valueToTree(List.of("theme.runtime@1", "game.qa@1", "game.sort@1")), root.get("capabilities"));
        assertFalse(new String(manifest, UTF_8).contains("private-value"));
        JsonNode assets = root.get("assets");
        assertEquals(2, assets.size());
        assertEquals(5, assets.get(0).size());
        assertEquals("theme.json", assets.get(0).get("path").textValue());
        assertEquals(THEME.getBytes(UTF_8).length, assets.get(0).get("size").intValue());
        assertEquals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(THEME.getBytes(UTF_8))),
                assets.get(0).get("sha256").textValue());
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
                assets.get(1).get("sha256").textValue());
        assertFalse(assets.get(1).get("required").booleanValue());

        manifest[0] ^= 1;
        verifier.update(manifest);
        assertFalse(verifier.verify(signature));
    }

    @Test
    void rejectsUnboundTasksAndPrivateOrMalformedThemeFields() throws Exception {
        var key = KeyPairGenerator.getInstance("Ed25519").generateKeyPair().getPrivate();
        for (String invalid : List.of(THEME.replace("71", "72"), THEME.replace("p3", "p2"),
                THEME.replace("game.qa", "game.sort"), THEME.replace("game.qa", "game.unknown"),
                THEME.replace("\"before\"", "\"answer\":\"hidden\",\"before\""),
                THEME.replace("manual", "gps"), THEME.replace("\"nonSequential\"", "\"bearing\":60,\"nonSequential\""))) {
            assertThrows(IllegalArgumentException.class, () ->
                    QuestPackageSigner.sign("preview-1", key, RELEASE, snapshot(), List.of(theme(invalid))));
        }
        for (String malformed : List.of(THEME + "{}", THEME.replace("\"topicId\"", "\"topicId\":72,\"topicId\""))) {
            assertThrows(IOException.class, () ->
                    QuestPackageSigner.sign("preview-1", key, RELEASE, snapshot(), List.of(theme(malformed))));
        }
    }

    @Test
    void rejectsUnsafePathsMissingBaseAndRequiredRichAssets() throws Exception {
        var key = KeyPairGenerator.getInstance("Ed25519").generateKeyPair().getPrivate();
        byte[] data = {1};
        Asset base = theme(THEME);
        Asset media = new Asset("art.png", "base", true, data);
        for (String path : List.of("../x.png", "/x.png", "a//x.png", "a./x.png", "x.js", "ART.PNG",
                "art.png/x.png", "THEME.JSON", "a/b/c/d/e/f/g/h/i.png")) {
            Asset bad = new Asset(path, "base", true, data);
            assertThrows(IllegalArgumentException.class, () ->
                    QuestPackageSigner.sign("preview-1", key, RELEASE, snapshot(), List.of(base, bad, media)));
        }
        for (List<Asset> files : List.of(List.of(media), List.of(new Asset("theme.json", "base", false, base.bytes())),
                List.of(base, new Asset("clip.mp4", "rich", true, data)))) {
            assertThrows(IllegalArgumentException.class, () ->
                    QuestPackageSigner.sign("preview-1", key, RELEASE, snapshot(), files));
        }
        assertThrows(IllegalArgumentException.class, () -> new Asset("empty.txt", "base", true, new byte[0]));
    }

    @Test
    void rejectsAmbiguousReleaseMetadataAndWrongKeyType() throws Exception {
        var key = KeyPairGenerator.getInstance("Ed25519").generateKeyPair().getPrivate();
        List<Asset> files = List.of(theme(THEME));
        for (Release bad : List.of(
                new Release(71, "p3", "harbor", "01.2.0", "1.0.0", List.of("en"), "12+", true, "base"),
                new Release(71, "p3", "harbor", "1.2.0", "1.0.0", List.of("en", "EN"), "12+", true, "base"))) {
            assertThrows(IllegalArgumentException.class, () ->
                    QuestPackageSigner.sign("preview-1", key, bad, snapshot(), files));
        }
        var unrelated = KeyPairGenerator.getInstance("EC").generateKeyPair();
        assertThrows(java.security.InvalidKeyException.class, () ->
                QuestPackageSigner.sign("preview-1", unrelated.getPrivate(), RELEASE, snapshot(), files));
    }
}
