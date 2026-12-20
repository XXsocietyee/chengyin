package com.chengyinhub.business.service.support;

import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.Signature;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;

class StudioStationCompilerTest {
    @Test void rehearsalCapabilitiesSeparateLocalReceiptsAndServerChecks() {
        var list = StudioCapability.required(java.util.Set.of("field.site", "field.tape", "partners"));
        assertEquals("archive", list.get(0).fallback());
        assertEquals("local", list.get(1).resolution());
        assertEquals(2, list.get(2).channelMembers());
        assertFalse(StudioCapability.supports("field.remoteScript"));
    }

    @Test void signsOnlyTheCurrentVisibleSceneAndThePreviousConsequence() throws Exception {
        var key = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        var compiler = new StudioStationCompiler(key.getPrivate());
        var json = new ObjectMapper();
        var room = json.createObjectNode().put("roomId", UUID.randomUUID().toString())
                .put("index", 0).put("revision", 2).put("feedback", "arrived");
        var scenes = room.putObject("story").put("style", "paper").putArray("scenes");
        scenes.addObject().put("game", "partners").put("prompt", "open")
                .put("items", "secret").put("payoff", "future").put("clueA", "private");
        scenes.addObject().put("game", "shake").put("prompt", "unvisited");
        assertThrows(ServiceException.class, () -> compiler.issue(room));
        room.put("release", UUID.randomUUID().toString()).put("approvedId", 123);
        var pack = compiler.issue(room);
        var envelope = json.readTree(pack.envelope());
        var check = Signature.getInstance("Ed25519");
        check.initVerify(key.getPublic());
        byte[] bytes = envelope.get("manifest").binaryValue();
        check.update(bytes);
        assertTrue(check.verify(envelope.get("signature").binaryValue()));
        var manifest = json.readTree(bytes);
        assertTrue(manifest.path("previewPack").asBoolean());
        assertEquals("1.0.2", manifest.path("semver").asText());
        var digest = MessageDigest.getInstance("SHA-256");
        assertEquals(HexFormat.of().formatHex(digest.digest(pack.theme())), manifest.at("/assets/0/sha256").asText());
        assertEquals(HexFormat.of().formatHex(digest.digest(room.get("release").asText().getBytes(UTF_8))),
                manifest.at("/assets/1/sha256").asText());
        var station = json.readTree(pack.theme()).at("/chapters/0/stations/0");
        assertEquals("open", station.get("before").asText());
        assertEquals("arrived", station.get("after").asText());
        assertEquals("game.studiopartners@1", station.get("task").asText());
        assertFalse(new String(pack.theme(), UTF_8).matches(".*(secret|future|private|unvisited).*"));
        room.put("index", 2).put("revision", 4);
        assertEquals("game.studioend@1", json.readTree(compiler.issue(room).theme())
                .at("/chapters/0/stations/0/task").asText());
    }
}
