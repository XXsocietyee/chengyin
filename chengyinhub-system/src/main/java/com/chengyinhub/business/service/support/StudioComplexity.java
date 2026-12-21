package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** Compare mechanics after validation. Counts never attest to difficulty, site attendance or enjoyment. */
public final class StudioComplexity {
    private StudioComplexity() {}

    public record Profile(int scenes, Map<String, Integer> interactions, List<Path> paths) {}
    public record Path(String route, int scenes, int partners, int site, int sound, int space,
                       int director, Map<String, Integer> interactions) {}

    // Consume the same validated 1-based paths used by rehearsal, including shared scenes after a fork.
    static Profile describe(JsonNode scenes, List<StudioPreviewService.Path> paths) {
        Map<String, Integer> all = new TreeMap<>();
        for (JsonNode scene : scenes) all.merge(type(scene), 1, Integer::sum);
        return new Profile(scenes.size(), Map.copyOf(all), paths.stream().map(path -> {
            Map<String, Integer> counts = new TreeMap<>();
            for (int ordinal : path.scenes()) counts.merge(type(scenes.get(ordinal - 1)), 1, Integer::sum);
            return new Path(path.route(), path.scenes().size(),
                    counts.getOrDefault("partners", 0) + counts.getOrDefault("field.duet", 0),
                    counts.getOrDefault("field.site", 0),
                    counts.getOrDefault("field.sound", 0) + counts.getOrDefault("field.filter", 0)
                            + counts.getOrDefault("field.tape", 0) + counts.getOrDefault("field.clip", 0),
                    counts.getOrDefault("field.beacon", 0), counts.getOrDefault("field.director", 0),
                    Map.copyOf(counts));
        }).toList());
    }

    // Ordinary items contain answers. Only field and kit have validated type keys in this slot.
    static String type(JsonNode scene) {
        String game = scene.get("game").textValue();
        return switch (game) {
            case "field", "kit" -> game + "." + scene.get("items").textValue();
            default -> game;
        };
    }
}
