package com.chengyinhub.business.dicerun.race;

import com.chengyinhub.web.controller.api.ApiPlayCheckController;
import com.fasterxml.jackson.databind.JsonNode;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 小程序实际构造表单。复用现有 RaceWorld 的事务代理、映射、迁移和测试主题。 */
class DiceNetworkMySqlIT {
    @Test
    void replayFirstArrivalAfterLosingItsResponse() throws Exception {
        assertFalse(RaceWorld.MYSQL.isEmpty(), "必须使用隔离 MySQL");
        try (RaceWorld world = new RaceWorld()) {
            Phone phone = world.phone(world.member(), RaceTheme.STORY).start(14);
            phone.must(phone.act("points", "hp", 5, "sta", 8, "luck", 1));
            AnswerNetworkFixture.answerTwice(phone);
            int version = phone.must(phone.state()).required("stateVersion").asInt();
            int writes = phone.written();
            JsonNode landed = phone.must(phone.arrive(1, "LONG", false, "arrival-p2b", version));
            world.crash();
            JsonNode replay = phone.must(phone.arrive(1, "LONG", false, "arrival-p2b", version));
            assertEquals(landed, replay);
            assertEquals(1, phone.written() - writes);
            assertEquals(2, replay.required("road").required("now").asInt());
            assertEquals(7, replay.required("stat").required("sta").asInt());
            assertEquals(2, replay.required("stat").required("luck").asInt());
            assertEquals(1, replay.required("items").size());
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"roll", "reroll", "accept", "nudge", "heal", "ball", "end"})
    @Timeout(60)
    void duplicateDeliveryAndLostReplies(String op) throws Exception {
        assertFalse(RaceWorld.MYSQL.isEmpty(), "必须使用隔离 MySQL");
        try (RaceWorld world = new RaceWorld()) {
            String stage = switch (op) {
                case "roll", "ball" -> "路上能掷";
                case "end" -> "结尾能掷";
                case "heal" -> "归零";
                default -> "路上在问";
            };
            String command = switch (op) {
                case "ball" -> "heal";
                case "end" -> "roll";
                default -> op;
            };
            Phone phone = RaceStage.open(world, stage).from;
            int before = phone.written();
            AtomicInteger rolls = new AtomicInteger();
            phone.dice(() -> {
                rolls.incrementAndGet();
                return switch (op) {
                    case "reroll" -> 19;
                    case "end" -> 20;
                    default -> 8;
                };
            });
            ApiPlayCheckController controller = new ApiPlayCheckController() {
                @Override public Long getAppUserId() { return phone.member; }
            };
            ReflectionTestUtils.setField(controller, "topicRouteRuntimeService", world.runtime);
            // 与 application.yml 的 preferred-json-mapper 一致，独立 MockMvc 默认使用 Jackson 3。
            MockMvc http = MockMvcBuilders.standaloneSetup(controller)
                    .setMessageConverters(new MappingJackson2HttpMessageConverter()).build();
            Process node = new ProcessBuilder("node", "chengyinhub-xcx/tests/playrun/p2b-net/run-client.js",
                    op, String.valueOf(phone.theme.id), String.valueOf(phone.row().getId()))
                    .directory(RaceWorld.repo().toFile()).redirectError(ProcessBuilder.Redirect.INHERIT).start();
            try (var input = node.inputReader(StandardCharsets.UTF_8);
                 var output = node.outputWriter(StandardCharsets.UTF_8)) {
                int posts = 0;
                for (String line; (line = input.readLine()) != null; ) {
                    JsonNode message = RaceWorld.JSON.readTree(line);
                    boolean write = "POST".equals(message.path("method").asText());
                    if (write) posts++;
                    String url = message.path("url").asText();
                    assertEquals("/api/play/check/run/" + (write ? command : "state"), url);
                    var request = write ? post(url) : get(url);
                    message.path("data").fields().forEachRemaining(e -> request.param(e.getKey(), e.getValue().asText()));
                    world.on(phone, () -> {
                        try {
                            String json = http.perform(request).andExpect(status().isOk()).andReturn()
                                    .getResponse().getContentAsString(StandardCharsets.UTF_8);
                            output.write(json);
                            output.newLine();
                            output.flush();
                        } catch (Exception e) {
                            throw new AssertionError(e);
                        }
                    });
                }
                assertTrue(node.waitFor(5, TimeUnit.SECONDS));
                assertEquals(0, node.exitValue(), op);
                assertEquals(2, posts);
            } finally {
                node.destroyForcibly();
            }
            assertEquals(1, phone.rows().size());
            assertEquals(1, phone.written() - before);
            assertEquals(command.equals("roll") || command.equals("reroll") ? 1 : 0, rolls.get());
        }
    }
}
