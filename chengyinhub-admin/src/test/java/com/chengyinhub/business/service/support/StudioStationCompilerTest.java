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

public class StudioStationCompilerTest {
    /** Load an ephemeral key through the ordinary TEST file loader. Only the public half leaves this helper. */
    public static PublicKey configureTestSigner(StudioChannelService channel) throws Exception {
        var pair = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        var file = java.nio.file.Files.createTempFile("studio-login-", ".pk8");
        try {
            java.nio.file.Files.write(file, pair.getPrivate().getEncoded());
            channel.configureSigner(file.toString());
            return pair.getPublic();
        } finally {
            java.nio.file.Files.delete(file);
        }
    }

    public static JsonNode verifyStation(PublicKey key, StudioChannelService.View view) throws Exception {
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
        if (view.visit() != null) assertEquals(json.valueToTree(view.visit()), theme.path("visit"));
        else assertFalse(theme.has("visit"));
        if ("site".equals(view.field())) assertEquals(view.clue(), theme.path("siteClue").textValue());
        else assertFalse(theme.has("siteClue"));
        assertEquals(view.lastRoute(), theme.path("lastRoute").textValue());
        if (view.finished()) {
            assertNotNull(view.recap());
            assertEquals(json.valueToTree(view.recap()), theme.path("recap"));
        } else {
            assertNull(view.recap());
            assertFalse(theme.has("recap"));
        }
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

    @Test void signedRecapReplaysEveryForkAndSkipsTheOtherBranches() throws Exception {
        var keys = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        var compiler = new StudioStationCompiler(keys.getPrivate());
        var json = new ObjectMapper();
        var room = json.createObjectNode().put("roomId", UUID.randomUUID().toString())
                .put("release", UUID.randomUUID().toString()).put("approvedId", 17)
                .put("index", 5).put("revision", 4).put("route", "second");
        var scenes = room.putObject("story").put("style", "paper").putArray("scenes");
        scenes.addObject().put("game", "fork").put("route", "both").put("items", "留守\n离开");
        scenes.addObject().put("game", "partners").put("route", "first").put("items", "答案\n错误")
                .put("clueA", "私证甲").put("clueB", "私证乙");
        scenes.addObject().put("game", "shake").put("route", "second");
        scenes.addObject().put("game", "fork").put("route", "both").put("items", "绕路\n  靠岸  ");
        scenes.addObject().put("game", "partners").put("route", "first");
        scenes.addObject().put("game", "shake").put("route", "second").put("prompt", "等待");
        room.putArray("forkChoices").add("first").add("second");
        assertFalse(json.readTree(compiler.issue(room).theme()).has("recap"));
        room.put("index", 6).put("revision", 5);
        var pack = compiler.issue(room);
        var envelope = json.readTree(pack.envelope());
        byte[] manifest = envelope.get("manifest").binaryValue();
        var verifier = Signature.getInstance("Ed25519");
        verifier.initVerify(keys.getPublic());
        verifier.update(manifest);
        assertTrue(verifier.verify(envelope.get("signature").binaryValue()));
        assertEquals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(pack.theme())),
                json.readTree(manifest).at("/assets/0/sha256").asText());
        var expected = json.readTree("""
                {"stages":4,"partners":[2],"decisions":[
                  {"scene":1,"route":"first","text":"留守"},{"scene":4,"route":"second","text":"靠岸"}]}
                """);
        assertEquals(expected, json.readTree(pack.theme()).path("recap"));
        assertEquals(expected, json.valueToTree(StudioChannelService.recap(room)));
        room.put("route", "first");
        assertThrows(ServiceException.class, () -> compiler.issue(room));
        room.remove("forkChoices");
        assertFalse(json.readTree(compiler.issue(room).theme()).has("recap"));
        assertThrows(ServiceException.class, () -> StudioReleaseJournal.proof(room));
        scenes.remove(5);
        scenes.remove(4);
        scenes.remove(3);
        room.put("index", 3).put("revision", 3);
        assertEquals(new StudioChannelService.Recap(2, List.of(2),
                List.of(new StudioChannelService.Decision(1, "first", "留守"))), StudioChannelService.recap(room));
        room.put("revision", 2);
        assertNull(StudioChannelService.recap(room));
    }

    @Test void unsafeLegacyChoiceOmitsOnlyTheOptionalRecapAndStillSignsTheEnding() throws Exception {
        var compiler = new StudioStationCompiler(KeyPairGenerator.getInstance("Ed25519").generateKeyPair().getPrivate());
        var json = new ObjectMapper();
        var room = json.createObjectNode().put("roomId", UUID.randomUUID().toString())
                .put("release", UUID.randomUUID().toString()).put("approvedId", 21)
                .put("index", 3).put("revision", 2).put("route", "second");
        var scenes = room.putObject("story").put("style", "paper").putArray("scenes");
        var fork = scenes.addObject().put("game", "fork").put("route", "both");
        scenes.addObject().put("game", "shake").put("route", "first");
        scenes.addObject().put("game", "shake").put("route", "second");
        for (int cp : new int[]{9, 0x7f, 0x061c, 0x200e, 0x200f, 0x2028, 0x2029, 0x202a, 0x202e, 0x2066, 0x2069}) {
            fork.put("items", "留守\n靠" + (char) cp + "岸");
            assertNull(StudioChannelService.recap(room));
            var theme = json.readTree(compiler.issue(room).theme());
            assertFalse(theme.has("recap"));
            assertEquals("second", theme.path("lastRoute").asText());
            assertEquals("game.studioend@1", theme.at("/chapters/0/stations/0/task").asText());
        }
        fork.put("items", "留" + (char) 0x202e + "守\n靠岸");
        assertEquals("靠岸", StudioChannelService.recap(room).decisions().getFirst().text());
    }

    @Test void signedSiteIncludesPublicEvidenceButNeverTheCandidateOrAnswer() throws Exception {
        var compiler = new StudioStationCompiler(KeyPairGenerator.getInstance("Ed25519").generateKeyPair().getPrivate());
        var json = new ObjectMapper();
        var room = json.createObjectNode().put("roomId", UUID.randomUUID().toString())
                .put("release", UUID.randomUUID().toString()).put("approvedId", 7).put("index", 0).put("revision", 1);
        var scene = room.putObject("story").put("style", "paper").putArray("scenes").addObject()
                .put("game", "field").put("items", "site").put("prompt", "观察牌子")
                .put("clueA", "未核验地点").put("clueB", "查档线索\n答案：回声");
        var visit = new StudioSiteBindingService.PublicVisit("测试钟楼", "广场", 2, "看牌", "读档",
                "远离车道", "在室内读档", 1900000000000L);
        var theme = json.readTree(compiler.issue(room, visit).theme());
        assertEquals("测试钟楼\n查档线索", theme.path("siteClue").asText());
        assertEquals(json.valueToTree(visit), theme.path("visit"));
        assertFalse(theme.toString().contains("未核验地点"));
        assertFalse(theme.toString().contains("回声"));
        var archive = json.readTree(compiler.issue(room).theme());
        assertEquals("仅查档\n查档线索", archive.path("siteClue").asText());
        assertFalse(archive.has("visit"));
        scene.put("items", "tape");
        assertThrows(ServiceException.class, () -> compiler.issue(room, visit));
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
        assertFalse(json.readTree(compiler.issue(room).theme()).has("recap"));
        assertEquals("game.studioend@1", json.readTree(compiler.issue(room).theme())
                .at("/chapters/0/stations/0/task").asText());
    }
}
