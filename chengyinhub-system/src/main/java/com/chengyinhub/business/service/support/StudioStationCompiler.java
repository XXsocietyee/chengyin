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
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/** TEST preview namespace only. The room supplies reviewed content, never an HTTP manifest. */
public final class StudioStationCompiler {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final PrivateKey key;

    final String signingProof;

    StudioStationCompiler(PrivateKey key) {
        this.key = key;
        // A fixed non-manifest statement, never caller input. A captain can check the installed
        // pin before creating a room. Every station still requires its own verified signature.
        try {
            var signature = java.security.Signature.getInstance("Ed25519");
            signature.initSign(key);
            signature.update("chein.studio.test.signer.v1".getBytes(StandardCharsets.UTF_8));
            signingProof = java.util.Base64.getEncoder().encodeToString(signature.sign());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("TEST station signing key unavailable", e);
        }
    }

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

    private static ServiceException changed() {
        return new ServiceException("互动内容已改变", 409);
    }

    private static String uuid(JsonNode value) {
        String text = value.textValue();
        try {
            if (text != null && UUID.fromString(text).toString().equals(text)) return text;
        } catch (IllegalArgumentException invalid) {
            throw changed();
        }
        throw changed();
    }

    private static boolean positive(JsonNode value) {
        return value.isIntegralNumber() && value.canConvertToLong() && value.longValue() > 0;
    }

    private static void validatePublication(JsonNode room, int count) {
        JsonNode publication = room.path("publicEdition");
        if (publication.isMissingNode()) return;
        String edition = uuid(publication.path("editionId"));
        String work = uuid(publication.path("workId"));
        String submission = room.path("release").asText();
        JsonNode nodes = publication.path("nodes");
        if (edition.equals(submission) || work.equals(submission) || work.equals(edition)
                || !positive(publication.path("topicId")) || !positive(publication.path("activityId"))
                || !positive(publication.path("revision")) || !publication.path("revision").canConvertToInt()
                || !nodes.isArray() || nodes.size() != count) throw changed();
        var unique = new HashSet<Long>();
        for (var node : nodes) if (!positive(node) || !unique.add(node.longValue())) throw changed();
    }

    private static StudioKitRules.Board checkedBoard(JsonNode source, JsonNode scene) {
        if (!source.isObject() || source.size() != 5 || !source.path("kind").equals(scene.path("items"))
                || !source.path("prompt").equals(scene.path("prompt"))) throw changed();
        uuid(source.path("challengeId"));
        try {
            var board = JSON.treeToValue(source, StudioKitRules.Board.class);
            if (!source.equals(JSON.valueToTree(board)) || !StudioKitRules.compatible(board,
                    scene.path("clueA").asText(), scene.path("clueB").asText())) throw changed();
            return board;
        } catch (IOException invalid) {
            throw changed();
        }
    }

    Pack issue(JsonNode room) { return issue(room, null); }

    Pack issue(JsonNode room, StudioSiteBindingService.PublicVisit visit) {
        long approvedId = room.path("approvedId").asLong();
        int index = room.path("index").asInt(-1), revision = room.path("revision").asInt(-1);
        JsonNode story = room.path("story"), scenes = story.path("scenes"), scene = scenes.path(index);
        String style = story.path("style").asText().toUpperCase(Locale.ROOT);
        if (!room.hasNonNull("release") || !positive(room.path("approvedId")) || !room.path("index").isInt()
                || !room.path("revision").isInt() || index < 0 || !scenes.isArray() || scenes.isEmpty()
                || scenes.size() > 128 || index > scenes.size() || revision < 0 || revision > 999999999
                || !Set.of("STARDUST","CYBER","SURVIVAL","PAPER").contains(style))
            throw new ServiceException("请重新开启已审试局", 409);
        uuid(room.path("release"));
        validatePublication(room, scenes.size());
        String type = scene.isMissingNode() ? "end" : scene.path("game").asText();
        if (!scene.isMissingNode()) {
            if (!scene.path("game").isTextual() || !scene.path("prompt").isTextual()
                    || (("field".equals(type) || "kit".equals(type)) && !scene.path("items").isTextual()))
                throw changed();
            String adapter = StudioComplexity.type(scene);
            if (!StudioCapability.supports(adapter)) throw new ServiceException("场景类型不可用", 409);
            type = adapter.replace(".", "").toLowerCase(Locale.ROOT);
        }
        String task = "game.studio" + type + "@1";
        // Invited rehearsals bind a submission. The isolated public directory binds its CMS projection.
        var publication = StudioChannelService.reference(room);
        var theme = JSON.createObjectNode().put("topicId", publication == null ? approvedId : publication.topicId()).put("style", style)
                .put("contentVersion", "s" + (revision + 1));
        if (publication != null) theme.set("publication", JSON.valueToTree(publication));
        if ("fieldsite".equals(type)) {
            theme.put("siteClue", StudioChannelService.siteClue(scene, visit == null ? "仅查档" : visit.landmark()));
            if (visit != null) theme.set("visit", JSON.valueToTree(visit));
        } else if (visit != null) {
            throw changed();
        }
        String lastRoute = StudioChannelService.lastRoute(room);
        if (lastRoute != null) theme.put("lastRoute", lastRoute);
        var recap = StudioChannelService.recap(room);
        if (recap != null) theme.set("recap", JSON.valueToTree(recap));
        String hint = StudioChannelService.publicHint(scene);
        if (!hint.isEmpty()) theme.put("hint", hint);
        var assets = theme.putArray("fieldAssets");
        if (type.equals("fielddial")) {
            assets.addObject().put("id", "dial").put("sha256", "8d206ac4da196fc1f33df1b0421a2b19270cf10d158441c47f2864d83cb82c03")
                    .put("size", 1983).put("durationMs", 0).put("language", "zh-Hans")
                    .put("source", "chein-original-bundled-v1").put("mediaType", "text/html")
                    .put("accessibility", "三盘最初分别向上、右下、左下。每次转动当前盘和它的右邻盘，让三盘都朝上。");
        } else if (type.equals("fieldtape")) {
            assets.addObject().put("id", "tape").put("sha256", "a73cc13c355b8d8b52ed8da52d8264a8a306723df94bd9d9514a25cd4794ecd8")
                    .put("size", 15543).put("durationMs", 5000).put("language", "zxx")
                    .put("source", "chein-original-bundled-v1").put("mediaType", "video/mp4")
                    .put("accessibility", "逐帧记录里，三道纹的牌暗下后，只有一道纹的牌亮了。它熄灭后，两道纹的牌才亮。");
        }
        if (type.startsWith("kit")) {
            theme.set("kit", JSON.valueToTree(checkedBoard(room.path("kit"), scene)));
        }
        var station = theme.putArray("chapters").addObject().put("id", 1).putArray("stations").addObject()
                .put("nodeId", index + 1).put("task", task).put("before", StudioPreviewService.publicPrompt(scene))
                .put("after", room.path("feedback").asText());
        // chein.studio/3 display fields follow the same release rule as the View; absent otherwise.
        var display = StudioDisplay.before(scene);
        if (display != null) station.set("display", display);
        var solved = StudioChannelService.solvedDisplay(room);
        if (solved != null) station.set("afterDisplay", solved);
        station.putObject("trigger").put("triggerMode", "manual").put("nonSequential", false);
        // Omit answer lists, branch graph, candidate places and private role data.
        String id = "studio." + uuid(room.path("roomId"));
        var manifest = JSON.createObjectNode().put("id", id).put("semver", "1.0." + revision)
                .put("schemaVersion", 1).put("minAppVersion", "0.1.0").put("ageRating", "17+")
                .put("previewPack", true).put("offlineTier", "base").put("signer", "studio.test.v1");
        manifest.putArray("locales").add("zh-Hans");
        manifest.putArray("capabilities").add("theme.runtime@1").add(task);
        try {
            byte[] bytes = JSON.writeValueAsBytes(theme);
            byte[] source = StudioChannelService.playerRelease(room).getBytes(StandardCharsets.UTF_8);
            var files = manifest.putArray("assets");
            for (var asset : List.of(new QuestPackageSigner.Asset("theme.json", "base", true, bytes),
                                     new QuestPackageSigner.Asset("release.txt", "base", true, source))) {
                byte[] data = asset.bytes();
                files.addObject().put("path", asset.path()).put("tier", asset.tier()).put("required", true)
                        .put("size", data.length).put("sha256", HexFormat.of().formatHex(
                                MessageDigest.getInstance("SHA-256").digest(data)));
            }
            return new Pack(QuestPackageSigner.seal(key, manifest), bytes);
        } catch (IOException | GeneralSecurityException e) {
            throw new ServiceException("无法签发场景", 503);
        }
    }
}
