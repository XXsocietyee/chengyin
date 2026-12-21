package com.chengyinhub.business.service.support;

import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;

class StudioStationCompilerTest {
    static JsonNode verifyStation(PublicKey key, StudioChannelService.View view) throws Exception {
        var json = new ObjectMapper();
        var envelope = json.readTree(view.stationPack().envelope());
        var signature = Signature.getInstance("Ed25519");
        signature.initVerify(key);
        byte[] manifestBytes = envelope.get("manifest").binaryValue();
        signature.update(manifestBytes);
        assertTrue(signature.verify(envelope.get("signature").binaryValue()));
        var manifest = json.readTree(manifestBytes);
        assertEquals("studio." + view.roomId(), manifest.path("id").asText());
        assertEquals("1.0." + view.revision(), manifest.path("semver").asText());
        assertEquals("studio.test.v1", manifest.path("signer").asText());
        assertTrue(manifest.path("previewPack").asBoolean());
        assertEquals(2, manifest.path("assets").size());
        byte[] bytes = view.stationPack().theme();
        var content = List.of(bytes, view.releaseId().getBytes(UTF_8));
        for (int i = 0; i < content.size(); i++) {
            var entry = manifest.path("assets").get(i);
            assertEquals(List.of("theme.json", "release.txt").get(i), entry.path("path").asText());
            assertEquals(content.get(i).length, entry.path("size").asInt());
            assertEquals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content.get(i))),
                    entry.path("sha256").asText());
        }
        var theme = json.readTree(bytes);
        assertEquals(view.hint(), theme.path("hint").asText(""));
        assertEquals(view.lastRoute(), theme.path("lastRoute").textValue());
        assertEquals(view.publication().topicId(), theme.path("topicId").asLong());
        assertEquals(view.publication(), json.treeToValue(theme.path("publication"), StudioChannelService.Reference.class));
        assertEquals("s" + (view.revision() + 1), theme.path("contentVersion").asText());
        assertEquals(1, theme.path("chapters").size());
        assertEquals(1, theme.at("/chapters/0/stations").size());
        var station = theme.at("/chapters/0/stations/0");
        if (!view.finished()) assertEquals(view.scene(), station.path("nodeId").asInt());
        assertEquals(view.prompt(), station.path("before").asText());
        assertEquals(view.feedback(), station.path("after").asText());
        assertEquals(station.path("task").asText(), manifest.at("/capabilities/1").asText());
        return theme;
    }

    @Test void readinessProvesOnlyTheFixedTestStatementForThisSigner() throws Exception {
        var generator = KeyPairGenerator.getInstance("Ed25519");
        var keys = generator.generateKeyPair();
        var compiler = new StudioStationCompiler(keys.getPrivate());
        var proof = java.util.Base64.getDecoder().decode(compiler.signingProof);
        assertEquals(64, proof.length);
        var verifier = Signature.getInstance("Ed25519");
        var claim = "chein.studio.test.signer.v1".getBytes(UTF_8);
        verifier.initVerify(keys.getPublic());
        verifier.update(claim);
        assertTrue(verifier.verify(proof));
        verifier.initVerify(generator.generateKeyPair().getPublic());
        verifier.update(claim);
        assertFalse(verifier.verify(proof));
    }

    @Test void malformedPublicBindingsAndPrivateBoardDataAreNeverSigned() throws Exception {
        var compiler = new StudioStationCompiler(KeyPairGenerator.getInstance("Ed25519").generateKeyPair().getPrivate());
        var json = new ObjectMapper();
        UUID source = UUID.randomUUID(), edition = UUID.randomUUID(), work = UUID.randomUUID();
        var room = json.createObjectNode().put("roomId", UUID.randomUUID().toString())
                .put("release", source.toString()).put("approvedId", 71).put("index", 0).put("revision", 0);
        var scenes = room.putObject("story").put("style", "cyber").putArray("scenes");
        scenes.addObject().put("game", "kit").put("items", "typeIn").put("prompt", "公开题面")
                .put("clueA", "").put("clueB", "密钥字");
        scenes.addObject().put("game", "shake").put("prompt", "下一场提示");
        var binding = room.putObject("publicEdition").put("workId", work.toString()).put("revision", 3)
                .put("editionId", edition.toString()).put("topicId", 90).put("activityId", 170);
        binding.putArray("nodes").add(240).add(90);
        var board = room.putObject("kit").put("kind", "typeIn").put("number", 0).put("prompt", "公开题面")
                .put("challengeId", UUID.randomUUID().toString());
        board.putArray("cards");
        var theme = json.readTree(compiler.issue(room).theme());
        assertEquals(board, theme.path("kit"));
        assertEquals(240, theme.at("/publication/nodeId").asInt());
        assertFalse(theme.toString().contains(source.toString()));
        assertFalse(theme.toString().contains("密钥字"));
        board.putArray("cards").add("密钥字");
        assertThrows(ServiceException.class, () -> compiler.issue(room));
        board.putArray("cards");
        board.remove("number");
        board.put("answer", "密钥字");
        assertEquals(5, board.size());
        assertThrows(ServiceException.class, () -> compiler.issue(room));
        board.remove("answer");
        board.put("number", 0);
        compiler.issue(room);
        binding.put("editionId", source.toString());
        assertThrows(ServiceException.class, () -> compiler.issue(room));
        binding.put("editionId", edition.toString()).put("activityId", 0);
        assertThrows(ServiceException.class, () -> compiler.issue(room));
        binding.put("activityId", 170).putArray("nodes").add(240).add(240);
        assertThrows(ServiceException.class, () -> compiler.issue(room));
        binding.putArray("nodes").add(240).add("90");
        assertThrows(ServiceException.class, () -> compiler.issue(room));
    }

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
        var current = scenes.addObject().put("game", "partners").put("prompt", "open")
                .put("items", "secret").put("payoff", "future").put("clueA", "private").put("hint", "一起找");
        scenes.addObject().put("game", "shake").put("prompt", "unvisited").put("hint", "unvisited hint");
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
        assertEquals("一起找", json.readTree(pack.theme()).path("hint").asText());
        assertFalse(new String(pack.theme(), UTF_8).matches(".*(secret|future|private|unvisited).*"));
        assertFalse(json.readTree(pack.theme()).has("lastRoute"));
        room.put("route", "both");
        assertFalse(json.readTree(compiler.issue(room).theme()).has("lastRoute"));
        room.put("route", "second");
        assertEquals("second", json.readTree(compiler.issue(room).theme()).path("lastRoute").asText());
        current.put("hint", "private");
        assertFalse(json.readTree(compiler.issue(room).theme()).has("hint"));
        room.put("index", 2).put("revision", 4);
        assertFalse(json.readTree(compiler.issue(room).theme()).has("hint"));
        assertEquals("game.studioend@1", json.readTree(compiler.issue(room).theme())
                .at("/chapters/0/stations/0/task").asText());
    }
}
