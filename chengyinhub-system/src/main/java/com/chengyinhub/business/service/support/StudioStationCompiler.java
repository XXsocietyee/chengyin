package com.chengyinhub.business.service.support;

import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/** TEST preview namespace only. The room supplies reviewed content, never an HTTP manifest. */
public final class StudioStationCompiler {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final PrivateKey key;

    StudioStationCompiler(PrivateKey key) { this.key = key; }
    public record Pack(byte[] envelope, byte[] theme) {}

    static StudioStationCompiler load(String file) {
        try (var stream = Files.newInputStream(Path.of(file))) {
            byte[] raw = stream.readNBytes(4097);
            try {
                if (raw.length > 4096) throw new IllegalArgumentException("invalid key size");
                return new StudioStationCompiler(KeyFactory.getInstance("Ed25519")
                        .generatePrivate(new PKCS8EncodedKeySpec(raw)));
            } finally {
                Arrays.fill(raw, (byte) 0);
            }
        } catch (GeneralSecurityException | IOException e) {
            throw new IllegalStateException("TEST station signing key unavailable");
        }
    }

    Pack issue(JsonNode room) {
        long approvedId = room.path("approvedId").asLong();
        int index = room.path("index").asInt(-1), revision = room.path("revision").asInt(-1);
        JsonNode story = room.path("story"), scenes = story.path("scenes"), scene = scenes.path(index);
        String style = story.path("style").asText().toUpperCase(Locale.ROOT);
        if (!room.hasNonNull("release") || approvedId <= 0 || index < 0 || !scenes.isArray()
                || index > scenes.size() || revision < 0 || !Set.of("STARDUST","CYBER","SURVIVAL","PAPER").contains(style))
            throw new ServiceException("请重新开启已审试局", 409);
        String type = scene.isMissingNode() ? "end" : scene.path("game").asText();
        if (!scene.isMissingNode()) {
            String adapter = StudioComplexity.type(scene);
            if (!StudioCapability.supports(adapter)) throw new ServiceException("场景类型不可用", 409);
            type = adapter.replace(".", "");
        }
        String task = "game.studio" + type + "@1";
        // The numeric topic ID is the TEST submission row, never a CMS topic or an entitlement.
        var theme = JSON.createObjectNode().put("topicId", approvedId).put("style", style)
                .put("contentVersion", "s" + (revision + 1));
        var station = theme.putArray("chapters").addObject().put("id", 1).putArray("stations").addObject()
                .put("nodeId", index + 1).put("task", task).put("before", scene.path("prompt").asText())
                .put("after", room.path("feedback").asText());
        station.putObject("trigger").put("triggerMode", "manual").put("nonSequential", false);
        // Omit answer lists, hints, branch graph, candidate places and private role data.
        String id = "studio." + UUID.fromString(room.path("roomId").asText());
        var manifest = JSON.createObjectNode().put("id", id).put("semver", "1.0." + revision)
                .put("schemaVersion", 1).put("minAppVersion", "0.1.0").put("ageRating", "17+")
                .put("previewPack", true).put("offlineTier", "base").put("signer", "studio.test.v1");
        manifest.putArray("locales").add("zh-Hans");
        manifest.putArray("capabilities").add("theme.runtime@1").add(task);
        try {
            byte[] bytes = JSON.writeValueAsBytes(theme);
            byte[] source = room.path("release").asText().getBytes(StandardCharsets.UTF_8);
            var assets = manifest.putArray("assets");
            for (var asset : List.of(new QuestPackageSigner.Asset("theme.json", "base", true, bytes),
                                     new QuestPackageSigner.Asset("release.txt", "base", true, source))) {
                byte[] data = asset.bytes();
                assets.addObject().put("path", asset.path()).put("tier", asset.tier()).put("required", true)
                        .put("size", data.length).put("sha256", HexFormat.of().formatHex(
                                MessageDigest.getInstance("SHA-256").digest(data)));
            }
            return new Pack(QuestPackageSigner.seal(key, manifest), bytes);
        } catch (IOException | GeneralSecurityException e) {
            throw new ServiceException("无法签发场景", 503);
        }
    }
}
