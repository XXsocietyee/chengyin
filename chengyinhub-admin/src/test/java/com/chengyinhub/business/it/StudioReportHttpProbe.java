package com.chengyinhub.business.it;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

import static org.junit.jupiter.api.Assertions.*;

/** One isolated TEST report. Only act on the exact ticket returned to our logged-in player. */
final class StudioReportHttpProbe {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String REPORT = "/api/studio/directory/report";
    private static final String REVIEW = "/business/studio/release-review/";
    private final StudioStoryPlayProbe.Http http;
    private final String reporter, peer, reviewer, statusPath;
    private final JsonNode card;
    private final long review;
    private JsonNode receipt;

    StudioReportHttpProbe(StudioStoryPlayProbe.Http http, String reporter, String peer, String reviewer,
                          JsonNode card, long review) {
        this.http = http;
        this.reporter = reporter;
        this.peer = peer;
        this.reviewer = reviewer;
        this.card = card;
        this.review = review;
        statusPath = REPORT + "?workId=" + card.path("workId").asText() + "&revision=" + card.path("revision").asInt();
    }

    void submit(Map<String, Object> room, String reason) throws IOException {
        get(statusPath, reporter, 404);
        var input = new HashMap<>(room);
        input.put("workId", card.path("workId").asText());
        input.put("revision", card.path("revision").asInt());
        input.put("reason", reason);
        input.put("requestId", UUID.randomUUID());
        receipt = post(REPORT, reporter, input, 200);
        UUID.fromString(receipt.path("reportId").asText());
        assertTrue(card.path("workId").equals(receipt.path("workId")));
        assertTrue(card.path("revision").equals(receipt.path("revision")));
        assertEquals(reason, receipt.path("reason").asText());
        assertTrue(receipt.equals(post(REPORT, reporter, input, 200)));
        input.put("requestId", UUID.randomUUID());
        assertTrue(receipt.equals(post(REPORT, reporter, input, 200)));
        input.put("reason", "UNSAFE_SITE");
        post(REPORT, reporter, input, 409);
        checkStatus("PENDING");
        queued(true, true);
    }

    void decide(String result) throws IOException {
        boolean current = !"STALE".equals(result);
        queued(true, current);
        if (current) {
            post(REVIEW + "decide", reviewer, decision("STALE"), 409);
        } else {
            post(REVIEW + "decide", reviewer, decision("REVOKED"), 409);
            post(REVIEW + "decide", reviewer, decision("DISMISSED"), 409);
        }
        checkStatus("PENDING");
        var input = decision(result);
        var updated = post(REVIEW + "decide", reviewer, input, 200);
        for (String key : List.of("reportId", "workId", "revision", "reason"))
            assertTrue(receipt.path(key).equals(updated.path(key)), key);
        receipt = updated;
        assertTrue(receipt.equals(post(REVIEW + "decide", reviewer, input, 200)));
        post(REVIEW + "decide", reviewer, decision(result), 409);
        checkStatus(result);
        queued(false, false);
    }

    void checkStatus(String expected) throws IOException {
        assertEquals(5, receipt.size());
        assertEquals(expected, receipt.path("status").asText());
        assertTrue(receipt.equals(get(statusPath, reporter, 200)));
        get(statusPath, peer, 404);
    }

    void history(StudioReportHttpProbe... older) throws IOException {
        String path = REPORT + "s";
        var page = get(path, reporter, 200);
        assertFalse(page.path("hasMore").asBoolean(true));
        var items = page.path("items");
        assertEquals(older.length + 1, items.size());
        for (int i = 0; i < items.size(); i++) {
            var row = items.get(i);
            var expected = i == 0 ? receipt : older[i - 1].receipt;
            assertEquals(6, row.size());
            assertTrue(row.path("reportedAt").asLong() > 0);
            for (String field : List.of("workId", "reportId", "revision", "reason", "status"))
                assertTrue(expected.path(field).equals(row.path(field)), field);
        }
        var next = path + "?before=" + receipt.path("reportId").asText();
        get(next, peer, 404);
        var rest = get(next, reporter, 200).path("items");
        assertEquals(older.length, rest.size());
        for (int i = 0; i < rest.size(); i++) assertTrue(items.get(i + 1).equals(rest.get(i)));
    }

    private Map<String, Object> decision(String status) {
        return Map.of("reportId", receipt.path("reportId").asText(), "status", status, "requestId", UUID.randomUUID());
    }

    private void queued(boolean pending, boolean current) throws IOException {
        var page = get(REVIEW + "queue", reviewer, 200);
        assertTrue(page.path("items").isArray());
        assertFalse(page.path("hasMore").asBoolean(true), "unexpected backlog in isolated report queue");
        int matches = 0;
        for (var ticket : page.path("items")) {
            if (!receipt.path("reportId").equals(ticket.path("reportId"))) continue;
            matches++;
            assertEquals(10, ticket.size());
            for (String key : List.of("workId", "revision", "version", "title"))
                assertTrue(card.path(key).equals(ticket.path(key)), key);
            assertTrue(receipt.path("reason").equals(ticket.path("reason")));
            assertTrue(ticket.path("id").asLong() > 0 && ticket.path("reportedAt").asLong() > 0);
            assertEquals(review, ticket.path("reviewId").asLong());
            assertTrue(ticket.path("current").isBoolean());
            assertEquals(current, ticket.path("current").booleanValue());
        }
        assertEquals(pending ? 1 : 0, matches);
    }

    private JsonNode get(String path, String actor, int code) throws IOException {
        return http.request(HttpMethod.GET, path, actor, null, null, code).path("data");
    }

    private JsonNode post(String path, String actor, Map<String, ?> body, int code) throws IOException {
        return http.request(HttpMethod.POST, path, actor, MediaType.APPLICATION_JSON,
                JSON.writeValueAsBytes(body), code).path("data");
    }
}
