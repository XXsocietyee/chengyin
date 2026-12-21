package com.chengyinhub.business.service.support;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** v1 is a closed set of inert, built-in adapters. No URLs, scripts, assets or rewards are granted here. */
public record StudioCapability(String key, int version, String input, String resolution,
                               String device, String fallback, int channelMembers) {
    private static StudioCapability item(String key, String input, String judge, String device, String fallback) {
        return new StudioCapability(key, 1, input, judge, device, fallback, key.equals("partners") ? 2 : 1);
    }

    private static StudioCapability kit(String type) {
        String key = "kit." + type;
        return switch (type) {
            case "steps", "walk" -> item(key, "archive", "local", "motion", "archive");
            case "compass" -> item(key, "archive", "local", "heading", "archive");
            case "photoCheck", "scan" -> item(key, "archive", type.equals("scan") ? "server" : "local", "camera", "archive");
            case "musicCorner", "mixer" -> item(key, "tracks", "server", "audio", "visual");
            case "shout" -> item(key, "none", "local", "microphone", "tap");
            case "ballShake", "quietHold" -> item(key, "target", "local", "motion", "tap");
            case "countdown", "reaction", "stopwatch" -> item(key, "target", "local", "clock", "untimed");
            case "slowTask", "dailySign" -> item(key, "time", "local", "clock", "none");
            case "timeWindow" -> item(key, "time", "server", "clock", "archive");
            case "profile", "branch" -> item(key, "options", "choice", "screen", "none");
            case "note", "diyName" -> item(key, "text", "local", "screen", "none");
            case "jigsaw", "scratchCard", "hiddenObject", "bingo" -> item(key, "cards", "local", "screen", "tap");
            case "typeIn", "estimate" -> item(key, "text", "server", "screen", "none");
            case "sort", "silentOrder", "match" -> item(key, "sequence", "server", "screen", "none");
            default -> item(key, "cards", "server", "screen", "none");
        };
    }

    private static final Map<String, StudioCapability> CATALOG = java.util.stream.Stream.concat(List.of(
            item("quiz", "options", "server", "screen", "none"),
            item("order", "sequence", "server", "screen", "none"),
            item("find", "cards", "server", "screen", "none"),
            item("scratch", "text", "local", "screen", "none"),
            item("fork", "routes", "choice", "screen", "manualChoice"),
            item("shake", "none", "local", "motion", "tap"),
            item("partners", "roles", "twoRoles", "channel", "none"),
            item("field.site", "archive", "server", "map", "archive"),
            item("field.director", "cues", "local", "model", "rules"),
            item("field.sound", "preset", "local", "audio", "none"),
            item("field.beacon", "preset", "local", "spatial", "none"),
            item("field.dial", "preset", "local", "web", "none"),
            item("field.walk", "preset", "local", "map", "indoor"),
            item("field.filter", "preset", "local", "audio", "none"),
            item("field.tape", "preset", "local", "video", "none"),
            item("field.clip", "archive", "local", "video", "archive"),
            item("field.duet", "preset", "local", "nearby", "none")
    ).stream(), StudioKitRules.kinds().stream().map(StudioCapability::kit))
            .collect(Collectors.toUnmodifiableMap(StudioCapability::key, row -> row));

    public static List<StudioCapability> catalog() { return required(CATALOG.keySet()); }
    static boolean supports(String key) { return CATALOG.containsKey(key); }
    static List<StudioCapability> required(Set<String> keys) {
        return keys.stream().sorted().map(CATALOG::get).toList();
    }
}
