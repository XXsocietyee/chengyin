package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioReleaseRunMapper.Measure;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;

/** The live board owns bounded retry keys. Only anonymous per-scene bands reach the journal. */
final class StudioJourneyFacts {
    private StudioJourneyFacts() {}

    static void begin(ObjectNode room) {
        room.putObject("journey").put("since", room.path("openedAt").asLong());
    }

    static void advanced(ObjectNode room, int index, long now) {
        if (!(room.get("journey") instanceof ObjectNode facts)) return;
        long start = facts.path("since").asLong();
        if (start > 0 && now >= start && now - start <= 7_200_000L)
            facts.withObject("/elapsed").put(Integer.toString(index + 1), now - start < 120_000L ? 1 : 2);
        facts.put("since", now);
    }

    static void checkRetry(ObjectNode room, String request, String digest) {
        JsonNode prior = room.path("journey").path("rejected").path(request);
        if (prior.isMissingNode()) return;
        if (!digest.equals(prior.asText())) throw new ServiceException("作答编号已使用", 409);
        throw new ServiceException("再核对一下线索", 422);
    }

    static boolean wrong(ObjectNode room, String request, String digest, String answer) {
        if (!(room.get("journey") instanceof ObjectNode facts)) return false;
        int index = room.path("index").asInt();
        JsonNode stage = room.path("story").path("scenes").path(index);
        String key = Integer.toString(index + 1);
        int attempts = facts.path("wrong").path(key).asInt();
        if (!scored(stage) || attempts >= 3 || answer.isBlank() || facts.path("rejected").has(request)) return false;
        String value = Normalizer.normalize(answer, Normalizer.Form.NFC);
        var choices = StudioPreviewService.lines(stage.path("items").asText());
        boolean submitted = switch (stage.path("game").asText()) {
            case "quiz", "find", "partners" -> choices.contains(value);
            case "order" -> choices.stream().sorted().toList().equals(value.lines().sorted().toList());
            case "field" -> value.length() <= 256;
            case "kit" -> true; // A 422 follows the existing board and payload checks.
            default -> false;
        };
        if (!submitted) return false;
        facts.withObject("/rejected").put(request, digest);
        facts.withObject("/wrong").put(key, attempts + 1);
        return true;
    }

    private static boolean scored(JsonNode stage) {
        return switch (stage.path("game").asText()) {
            case "quiz", "find", "partners", "order", "kit" -> true;
            case "field" -> "site".equals(stage.path("items").asText());
            default -> false;
        };
    }

    static List<Measure> facts(ObjectNode room, List<Integer> passed, int current) {
        if (!room.has("journey")) return List.of();
        var facts = room.path("journey");
        var scenes = new ArrayList<>(passed);
        if (current != 0) scenes.add(current);
        return scenes.stream().map(scene -> {
            String key = Integer.toString(scene);
            JsonNode stage = room.path("story").path("scenes").path(scene - 1);
            Integer errors = scored(stage) ? facts.path("wrong").path(key).asInt() : null;
            Integer elapsed = facts.path("elapsed").has(key) ? facts.path("elapsed").path(key).asInt() : null;
            return new Measure(scene, errors, elapsed);
        }).toList();
    }

    static boolean valid(List<Measure> rows, List<Integer> passed, int current) {
        if (rows == null || rows.isEmpty()) return true; // original pre-instrumentation proofs
        if (rows.size() != passed.size() + (current == 0 ? 0 : 1)) return false;
        for (int i = 0; i < rows.size(); i++) {
            Measure row = rows.get(i);
            if (row == null || row.scene() != (i < passed.size() ? passed.get(i) : current)
                    || row.errors() != null && (row.errors() < 0 || row.errors() > 3)
                    || row.elapsed() != null && (row.elapsed() < 1 || row.elapsed() > 2 || current == row.scene()))
                return false;
        }
        return true;
    }
}
