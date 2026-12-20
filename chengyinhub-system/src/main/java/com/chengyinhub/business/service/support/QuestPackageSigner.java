package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.Signature;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.Collections;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Trusted publisher only. The caller pins a reviewed release, its frozen snapshot, public assets
 * and a dedicated signer/key. Never bind these inputs to an author request. Preview access and
 * player authorization remain separate. Only the manifest travels in the v1 .qpkg envelope.
 */
public final class QuestPackageSigner {
    private static final ObjectMapper JSON = new ObjectMapper()
            .enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    private static final String ID = "[A-Za-z0-9][A-Za-z0-9._-]{0,63}";
    private static final String VERSION = "(0|[1-9][0-9]{0,8})(\\.(0|[1-9][0-9]{0,8})){2}";
    private static final Set<String> TIERS = Set.of("base", "rich");
    private static final Set<String> TRIGGER_FIELDS = Set.of("triggerMode", "nonSequential", "geo", "bearing",
            "bearingTolerance", "minSpeed", "attemptLimit", "releaseAt", "expireAt");

    private QuestPackageSigner() {}

    public record Release(long topicId, String contentVersion, String id, String semver, String minAppVersion,
                          List<String> locales, String ageRating, boolean previewPack, String offlineTier) {
        public Release {
            locales = List.copyOf(locales);
        }
    }

    public record Asset(String path, String tier, boolean required, byte[] bytes) {
        public Asset {
            require(bytes.length > 0 && bytes.length <= 50 * 1024 * 1024, "asset size");
            bytes = bytes.clone();
        }

        @Override public byte[] bytes() { return bytes.clone(); }
    }

    public static byte[] sign(String signer, PrivateKey key, Release release, JsonNode frozen, List<Asset> files)
            throws GeneralSecurityException, IOException {
        require(signer.matches(ID) && release.id.matches(ID) && release.semver.matches(VERSION)
                && release.minAppVersion.matches(VERSION) && release.topicId > 0
                && release.contentVersion.matches("[ps][1-9][0-9]*"), "identity");
        require(TIERS.contains(release.offlineTier) && Set.of("4+", "9+", "12+", "17+").contains(release.ageRating)
                && !release.locales.isEmpty() && release.locales.size() <= 32, "release");
        ObjectNode manifest = JSON.createObjectNode().put("id", release.id).put("semver", release.semver)
                .put("schemaVersion", 1).put("minAppVersion", release.minAppVersion).put("ageRating", release.ageRating)
                .put("previewPack", release.previewPack).put("offlineTier", release.offlineTier).put("signer", signer);
        ArrayNode locales = manifest.putArray("locales");
        Set<String> languages = new HashSet<>();
        for (String locale : release.locales) {
            require(locale.matches("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}")
                    && languages.add(locale.toLowerCase(Locale.ROOT)), "locale");
            locales.add(locale);
        }

        require(frozen.path("nodeConfigs").isObject(), "frozen snapshot");
        ArrayNode capabilities = manifest.putArray("capabilities").add("theme.runtime@1");
        for (JsonNode row : ContentCapabilityRequirements.required(frozen)) {
            String name = row.path("key").asText();
            int version = row.path("minVersion").asInt();
            if (name.equals("theme.runtime")) {
                require(version == 1, "theme runtime version");
                continue;
            }
            require(name.matches(ID) && version > 0 && version <= 999999999
                    && capabilities.size() < 128, "capability");
            capabilities.add(name + "@" + version);
        }
        addAssets(manifest.putArray("assets"), release, frozen, List.copyOf(files));
        return seal(key, manifest);
    }

    // Shared only by trusted compilers. Neither accepts a manifest over HTTP.
    static byte[] seal(PrivateKey key, ObjectNode manifest) throws IOException, GeneralSecurityException {
        byte[] bytes = JSON.writeValueAsBytes(manifest);
        require(bytes.length <= 256 * 1024, "manifest size");
        Signature signature = Signature.getInstance("Ed25519");
        signature.initSign(key);
        signature.update(bytes);
        Base64.Encoder encoder = Base64.getEncoder();
        return JSON.writeValueAsBytes(JSON.createObjectNode().put("manifest", encoder.encodeToString(bytes))
                .put("signature", encoder.encodeToString(signature.sign())));
    }

    private static void addAssets(ArrayNode rows, Release release, JsonNode frozen, List<Asset> files)
            throws GeneralSecurityException, IOException {
        require(!files.isEmpty() && files.size() <= 512, "asset count");
        Set<String> names = new HashSet<>(), directories = new HashSet<>();
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        long total = 0;
        boolean hasTheme = false;
        for (Asset file : files) {
            String path = file.path.toLowerCase(Locale.ROOT);
            require(file.path.length() <= 240 && file.path.matches(ID + "(/" + ID + "){0,7}")
                    && !path.contains("./") && names.add(path)
                    && path.matches(".*\\.(json|txt|png|jpe?g|webp|heic|mp3|m4a|wav|mp4|mov|usdz)"), "asset path");
            for (int i = path.indexOf('/'); i >= 0; i = path.indexOf('/', i + 1)) directories.add(path.substring(0, i));
            total += file.bytes.length;
            require(total <= 256L * 1024 * 1024 && TIERS.contains(file.tier)
                    && (!file.required || file.tier.equals("base") || release.offlineTier.equals("rich")), "asset tier or size");
            if (file.path.equals("theme.json")) {
                require(file.required && file.tier.equals("base") && file.bytes.length <= 2 * 1024 * 1024, "theme asset");
                String text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(file.bytes)).toString();
                checkTheme(JSON.readTree(text), release, frozen);
                hasTheme = true;
            }
            rows.addObject().put("path", file.path).put("tier", file.tier).put("required", file.required)
                    .put("size", file.bytes.length).put("sha256", HexFormat.of().formatHex(digest.digest(file.bytes)));
        }
        require(hasTheme && Collections.disjoint(names, directories), "missing theme or path collision");
    }

    private static void checkTheme(JsonNode theme, Release release, JsonNode frozen) {
        JsonNode chapters = theme.path("chapters");
        require(theme.size() == 4 && positive(theme.path("topicId")) == release.topicId
                && release.contentVersion.equals(theme.path("contentVersion").textValue())
                && Set.of("STARDUST", "PAPER", "SURVIVAL", "CYBER").contains(theme.path("style").asText())
                && chapters.isArray() && !chapters.isEmpty(), "theme identity");
        Set<Long> chapterIds = new HashSet<>(), nodeIds = new HashSet<>();
        for (JsonNode chapter : chapters) {
            JsonNode stations = chapter.path("stations");
            require(chapter.size() == 2 && chapterIds.add(positive(chapter.path("id")))
                    && stations.isArray() && !stations.isEmpty(), "chapter");
            for (JsonNode station : stations) {
                long id = positive(station.path("nodeId"));
                String task = station.path("task").asText();
                require(station.size() == 5 && nodeIds.add(id) && nodeIds.size() <= 512
                        && task.matches("game\\.[a-z0-9]+@1"), "station");
                JsonNode config = frozen.path("nodeConfigs").path(Long.toString(id));
                JsonNode node = ContentCapabilityRequirements.advancedSnapshot(id, config, null);
                boolean supported = false;
                for (JsonNode row : ContentCapabilityRequirements.required(node)) {
                    if (task.equals(row.path("key").asText() + "@" + row.path("minVersion").asInt())) supported = true;
                }
                require(supported, "task absent from frozen station");
                for (String field : List.of("before", "after")) {
                    String text = station.path(field).textValue();
                    require(text != null && text.codePointCount(0, text.length()) <= 4096, "station text");
                }
                checkTrigger(station.path("trigger"));
            }
        }
    }

    private static void checkTrigger(JsonNode trigger) {
        String mode = trigger.path("triggerMode").asText();
        require(Set.of("gps", "qr", "manual").contains(mode) && trigger.path("nonSequential").isBoolean(), "trigger");
        trigger.fieldNames().forEachRemaining(field -> require(TRIGGER_FIELDS.contains(field), "trigger field"));
        if (trigger.has("attemptLimit")) positive(trigger.get("attemptLimit"));
        OffsetDateTime start = trigger.has("releaseAt") ? OffsetDateTime.parse(trigger.get("releaseAt").asText()) : null;
        OffsetDateTime end = trigger.has("expireAt") ? OffsetDateTime.parse(trigger.get("expireAt").asText()) : null;
        require(start == null || end == null || start.isBefore(end), "trigger window");
        require(trigger.has("bearing") == trigger.has("bearingTolerance"), "bearing pair");
        if (!mode.equals("gps")) {
            require(!trigger.has("geo") && !trigger.has("bearing") && !trigger.has("minSpeed"), "non-GPS trigger");
            return;
        }
        JsonNode geo = trigger.path("geo");
        require(geo.size() == 4 && Math.abs(number(geo, "lat")) <= 90 && Math.abs(number(geo, "lng")) <= 180
                && number(geo, "unlockRadiusM") > 0 && number(geo, "accuracyMaxM") >= 0, "geo");
        if (trigger.has("minSpeed")) require(number(trigger, "minSpeed") >= 0, "speed");
        if (trigger.has("bearing")) {
            double angle = number(trigger, "bearing"), tolerance = number(trigger, "bearingTolerance");
            require(angle >= 0 && angle < 360 && tolerance >= 0 && tolerance <= 180, "bearing");
        }
    }

    private static double number(JsonNode node, String field) {
        JsonNode value = node.path(field);
        require(value.isNumber() && Double.isFinite(value.doubleValue()), field);
        return value.doubleValue();
    }

    private static long positive(JsonNode value) {
        require(value.isIntegralNumber() && value.canConvertToLong() && value.longValue() > 0, "positive integer");
        return value.longValue();
    }

    private static void require(boolean condition, String field) {
        if (!condition) throw new IllegalArgumentException("Invalid quest package: " + field);
    }
}
