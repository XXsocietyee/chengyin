package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.GameRuntimeSession;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.chengyinhub.business.util.PuzzleScorePolicy;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.function.BooleanSupplier;
import java.util.function.Predicate;
import java.util.function.Function;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.StringJoiner;

/** 只从判完的个人玩法和本次提交摘取展示字段。既不用标准答案补缺，也不把玩法状态发给读端。 */
public final class DiceQuestionCard {
    private static final JsonNodeFactory N = JsonNodeFactory.instance;

    private DiceQuestionCard() { }

    public static boolean countable(JsonNode snapshot, ObjectNode run, DiceRunEngine.Road road, Long nodeId, String kit) {
        return DiceRunStory.stop(run, nodeId) == road.now && !DiceRunStory.solved(run, road.now)
                && countable(snapshot, run, nodeId, kit);
    }

    public static boolean countable(JsonNode snapshot, ObjectNode run, Long nodeId, String kit) {
        int stop = DiceRunStory.stop(run, nodeId);
        if (!run.hasNonNull("points") || stop == 0 || run.path("given").path(String.valueOf(stop)).path("graded").asBoolean()
                || !Set.of("qa", "hangman", "match", "classify", "sort").contains(kit)) return false;
        JsonNode saved = run.path("reviews").path(nodeId.toString());
        if (!saved.isMissingNode() && !"story".equals(saved.path("kind").asText())) return false;
        return supported(snapshot, nodeId, kit);
    }

    public static boolean supported(JsonNode snapshot, Long nodeId, String kit) {
        if (!Set.of("qa", "hangman", "match", "classify", "sort").contains(kit)) return false;
        JsonNode section = NodeJourneySnapshot.nodeContentSource(snapshot, nodeId)
                .path("nodeConfigs").path(nodeId.toString()).path(kit);
        if (!section.path("enabled").asBoolean()) return false;
        if ("hangman".equals(kit)) return LetterPoolSupport.hangmanPool(section);
        if ("sort".equals(kit)) for (JsonNode row : section.path("items")) if (text(row.path("img"))) return false;
        if (!"qa".equals(kit)) return true;
        if (!section.path("judge").asBoolean(true)) return false;
        if ("TYPE".equals(section.path("mode").asText())) return LetterPoolSupport.qaPool(section);
        if (!"PICK".equals(section.path("mode").asText()) || text(section.path("audioUrl"))
                || text(section.path("referenceImage"))) return false;
        JsonNode options = section.path("options");
        int images = 0;
        for (JsonNode option : options) if (text(option.path("img"))) images++;
        return options.isArray() && options.size() >= 2 && (images == 0 || images == options.size() && images <= 4);
    }

    public static boolean wrongAt(JsonNode snapshot, ObjectNode run, Long node, String kit, int stop, int seq) {
        JsonNode judge = run.path("judges").path(String.valueOf(stop));
        JsonNode block = NodeJourneySnapshot.nodeContentSource(snapshot, node).path("nodeConfigs").path(node.toString());
        return stop > 0 && judge.path("stop").asInt() == stop && judge.path("seq").asInt() == seq
                && "wrong".equals(judge.path("result").asText())
                && kit.equals(DiceRunJudge.kit(block, judge.path("kind").asText()));
    }

    public static boolean wrongStep(JsonNode snapshot, Long node, String kit, JsonNode step) {
        JsonNode block = NodeJourneySnapshot.nodeContentSource(snapshot, node).path("nodeConfigs").path(node.toString());
        return "wrong".equals(step.path("result").asText()) && kit.equals(DiceRunJudge.kit(block, step.path("kind").asText()));
    }

    public static int wrongAttempt(JsonNode state, String kit) {
        JsonNode part = state.path(kit);
        return part.path("lastCorrect").isBoolean() && !part.path("lastCorrect").asBoolean()
                && !part.path("passed").asBoolean() && !part.path("keepGoing").asBoolean()
                ? part.path("attempts").asInt() : 0;
    }

    public static boolean opening(String id) {
        return id != null && id.matches("r[0-9a-z]{1,12}-[0-9a-z]{1,12}");
    }

    public static boolean entryId(String id) {
        return id != null && id.matches("open|[ars][0-9a-z-]{1,32}");
    }

    /** 传给旅程事务的临时视图，不回写游戏 JSON。 */
    public static ObjectNode submission(GameRuntimeSession game, Long member, ObjectNode state, JsonNode config, JsonNode prior, JsonNode tileIds) {
        ObjectNode view = N.objectNode().setAll(state);
        view.remove(Set.of("_instance", "_config", "_letters", "_tiles", "_entry", "_game", "_entryVersion", "_entrySeq", "_openId", "_priorTry", "_priorStep", "_pendingEntries"));
        if (member.equals(game.getOwnerId()) && Integer.valueOf(GameRuntimeSession.OWNER_PLAYER).equals(game.getOwnerType())
                && (Integer.valueOf(GameRuntimeSession.STATUS_RUNNING).equals(game.getStatus())
                    || Integer.valueOf(GameRuntimeSession.STATUS_FAILED).equals(game.getStatus())
                    || Integer.valueOf(GameRuntimeSession.STATUS_COMPLETED).equals(game.getStatus()))) {
            view.put("_instance", game.getPlayInstanceId());
            view.put("_game", game.getId());
            if (Integer.valueOf(GameRuntimeSession.STATUS_FAILED).equals(game.getStatus())) return view;
            view.set("_config", config);
            if (prior != null) view.set("_letters", prior);
            if (tileIds != null) view.set("_tiles", tileIds);
        }
        return view;
    }

    public static void keep(TopicRouteSession session, ObjectNode run, Long node, String action,
                            JsonNode play, DiceRunStory.Answer answer, BooleanSupplier dot, Predicate<String> visible) {
        String key = node.toString();
        JsonNode prior = run.path("reviews").path(key);
        if (!prior.isMissingNode() && !"story".equals(prior.path("kind").asText())
                || !play.hasNonNull("_instance")
                || !play.path("_instance").asText().equals(session.getPlayInstanceId())
                || Boolean.FALSE.equals(answer.right) || answer.payload == null) return;
        // 同站有判题时，剧情不是这道题的完成凭据。即使题面不完整也不能退回前置剧情。
        if ("story".equals(answer.kind)) {
            if (!prior.isMissingNode()) return;
            JsonNode config = play.path("_config");
            for (String name : Set.of("qa", "hangman", "match", "classify", "sort")) {
                JsonNode part = config.path(name);
                if (part.path("enabled").asBoolean() && (!"qa".equals(name) || part.path("judge").asBoolean(true))) return;
            }
        } else if (Boolean.TRUE.equals(answer.right) && !prior.isMissingNode()) {
            ((ObjectNode) run.get("reviews")).remove(key);
        }
        try {
            ObjectNode card = capture(action, play, answer, run, DiceRunStory.stop(run, node), dot, visible);
            if (card == null) return;
            ObjectNode q = (ObjectNode) card.get("question");
            if (q.path("text").asText().isBlank()) {
                JsonNode frozen = NodeJourneySnapshot.answer(session.getConfigSnapshotJson(), node);
                String stem = frozen == null ? "" : frozen.path("templatePresentation").path("questionName").asText("");
                q.put("text", stem);
            }
            if (valid(card) && (!run.has("reviews") || run.path("reviews").isObject())) run.with("reviews").set(key, card);
        } catch (IllegalArgumentException invalid) {
            // 旧题缺少展示信息不阻断原来的判题与到站。
        }
    }

    public static JsonNode review(TopicRouteSession session, ObjectNode run, Long node, PlayerNodeProgress proof) {
        if (proof == null || !Integer.valueOf(1).equals(proof.getStatus())
                || !node.equals(proof.getNodeId()) || !session.getMemberId().equals(proof.getMemberId())
                || !session.getTopicId().equals(proof.getTopicId())
                || !Objects.equals(session.getActivityId(), proof.getActivityId())
                || session.getPlayInstanceId() == null || !session.getPlayInstanceId().equals(proof.getPlayInstanceId())
                || proof.getCompletionMode() != null && !proof.getCompletionMode().isBlank()
                    && !PuzzleScorePolicy.COMPLETION_SOLVED.equals(proof.getCompletionMode())) return null;
        JsonNode card = run.path("reviews").path(node.toString());
        if ("story".equals(card.path("kind").asText())) {
            int stop = DiceRunStory.stop(run, node);
            for (JsonNode row : run.path("answers")) if (row.path("stop").asInt() == stop
                    && !"story".equals(row.path("kind").asText())) return null;
        }
        return valid(card) ? card.deepCopy() : null;
    }

    /** 只在本人回包的副本上解析已批准的媒体。任一引用失效就不发整张卡。 */
    public static JsonNode present(JsonNode card, Function<String, String> resolve) {
        if (card == null || !valid(card)) return null;
        JsonNode copy = card.deepCopy();
        for (JsonNode image : copy.findParents("image")) {
            try {
                String url = resolve.apply(image.path("image").asText());
                if (url == null || url.isBlank()) return null;
                ((ObjectNode) image).put("image", url);
            } catch (RuntimeException unavailable) {
                return null;
            }
        }
        return copy;
    }

    // 回读仍按白名单核对嵌套结构，拒绝旧格式和混入判题配置的记录。
    private static boolean valid(JsonNode card) {
        JsonNode q = card.path("question"), pick = card.path("selection");
        if (card.size() != 4 || !text(card.path("resultText")) || !text(q.path("text"))
                || !pick.isObject() || pick.size() != 1) return false;
        Set<String> ids = new HashSet<>();
        return switch (card.path("kind").asText()) {
            case "choice", "image" -> {
                boolean image = "image".equals(card.path("kind").asText());
                JsonNode options = q.path("options");
                if (options.size() < 2 || !rowsValid(options, ids, image) || !subset(pick.path("ids"), ids)) yield false;
                int fields = q.size();
                if (q.has("image")) {
                    if (!text(q.path("image")) || !QaOptionMediaSupport.isAllowedReference(q.path("image").asText())) yield false;
                    fields--;
                }
                if (image) yield fields == 2 && options.size() <= 4;
                yield fields == 2 || fields == 3 && !q.has("image") && "choice-dot".equals(q.path("variant").asText())
                        || fields == 5 && "table".equals(q.path("variant").asText()) && pick.path("ids").size() == 1 && tableValid(q);
            }
            case "story" -> {
                JsonNode steps = q.path("steps"), chosen = pick.path("ids");
                if (!text(q.path("step")) || !strings(chosen)) yield false;
                if (!q.has("steps")) yield q.size() == 3 && rowsValid(q.path("options"), ids, false)
                        && chosen.size() == 1 && ids.contains(chosen.get(0).asText());
                if (q.size() != 4 || !steps.isArray() || steps.size() < 2 || chosen.size() != steps.size()) yield false;
                int i = 0;
                for (JsonNode step : steps) {
                    if (step.size() != 3 || !text(step.path("step")) || !text(step.path("text"))
                            || !rowsValid(step.path("options"), ids, false)
                            || !contains(step.path("options"), chosen.get(i++).asText())) yield false;
                }
                JsonNode last = steps.get(steps.size() - 1);
                yield last.path("step").equals(q.path("step")) && last.path("options").equals(q.path("options"))
                        && last.path("text").equals(q.path("text"));
            }
            case "order" -> q.size() == 2 && rowsValid(q.path("items"), ids, false)
                    && ids.size() == pick.path("order").size() && subset(pick.path("order"), ids);
            case "match" -> {
                JsonNode pairs = pick.path("pairs");
                if (q.size() != 3 || !rowsValid(q.path("left"), ids, false) || !rowsValid(q.path("right"), ids, false)
                        || !pairs.isArray() || pairs.size() != q.path("left").size()) yield false;
                for (JsonNode pair : pairs) {
                    if (pair.size() != 2 || !strings(pair) || !contains(q.path("left"), pair.get(0).asText())
                            || !contains(q.path("right"), pair.get(1).asText())
                            || !ids.remove(pair.get(0).asText()) || !ids.remove(pair.get(1).asText())) yield false;
                }
                yield true;
            }
            case "sorting" -> {
                JsonNode groups = pick.path("placement");
                if (q.size() != 3 || !rowsValid(q.path("bins"), ids, false) || !rowsValid(q.path("items"), ids, false)
                        || !groups.isArray() || groups.size() != q.path("bins").size()) yield false;
                int i = 0;
                for (JsonNode group : groups) {
                    if (group.size() != 2 || !group.path("binId").equals(q.path("bins").get(i++).path("id"))
                            || !group.path("ids").isArray() || !ids.remove(group.path("binId").asText())) yield false;
                    for (JsonNode id : group.path("ids")) if (!text(id) || !ids.remove(id.asText())) yield false;
                }
                yield ids.isEmpty();
            }
            case "spell" -> {
                if (q.size() != 3 || !rowsValid(q.path("candidates"), ids, false) || !subset(pick.path("picks"), ids)
                        || !rowsValid(q.path("slots"), ids, false)) yield false;
                int blanks = 0;
                for (JsonNode slot : q.path("slots")) if (slot.path("text").asText().isEmpty()) blanks++;
                yield blanks == pick.path("picks").size();
            }
            default -> false;
        };
    }

    private static boolean tableValid(JsonNode q) {
        JsonNode columns = q.path("columns"), rows = q.path("rows");
        if (!strings(columns) || columns.size() < 2 || !rows.isArray() || rows.size() != q.path("options").size()) return false;
        int i = 0;
        for (JsonNode row : rows) {
            if (row.size() != 2 || !row.path("id").equals(q.path("options").get(i++).path("id"))
                    || !row.path("cells").isArray() || row.path("cells").size() != columns.size()) return false;
            for (JsonNode cell : row.path("cells")) if (!cell.isTextual()) return false;
        }
        return true;
    }

    private static boolean text(JsonNode value) {
        return value.isTextual() && !value.asText().isBlank();
    }

    private static boolean strings(JsonNode list) {
        if (!list.isArray() || list.isEmpty()) return false;
        for (JsonNode v : list) if (!text(v)) return false;
        return true;
    }

    private static boolean subset(JsonNode values, Set<String> ids) {
        if (!strings(values)) return false;
        Set<String> unused = new HashSet<>(ids);
        for (JsonNode id : values) if (!unused.remove(id.asText())) return false;
        return true;
    }

    private static boolean contains(JsonNode rows, String id) {
        for (JsonNode row : rows) if (row.path("id").asText().equals(id)) return true;
        return false;
    }

    private static boolean rowsValid(JsonNode rows, Set<String> ids, boolean image) {
        if (!rows.isArray() || rows.isEmpty()) return false;
        for (JsonNode row : rows) {
            if (row.size() != (image ? 3 : 2) || !text(row.path("id")) || !ids.add(row.path("id").asText())
                    || !row.path("text").isTextual() || image && (!text(row.path("image"))
                    || !QaOptionMediaSupport.isAllowedReference(row.path("image").asText()))) return false;
        }
        return true;
    }

    public static String segment(String action) {
        return switch (action) {
            case "SUBMIT_QA" -> "qa";
            case "SUBMIT_SORT" -> "sort";
            case "SUBMIT_MATCH" -> "match";
            case "SUBMIT_CLASSIFY" -> "classify";
            case "SUBMIT_HANGMAN" -> "hangman";
            case "CHOOSE" -> "branch";
            default -> null;
        };
    }

    private static ObjectNode capture(String action, JsonNode play, DiceRunStory.Answer answer, ObjectNode run,
                                      int stop, BooleanSupplier dot, Predicate<String> visible) {
        String kit = segment(action);
        if (kit == null) return null;
        JsonNode cfg = play.path("_config").path(kit), state = play.path(kit), said = answer.payload;
        boolean branch = "branch".equals(kit);
        if (!cfg.path("enabled").asBoolean() || !said.isObject()) return null;
        if ("sort".equals(kit)) for (JsonNode row : cfg.path("items")) if (text(row.path("img"))) return null;
        if (branch) {
            String next = state.path("currentStepId").asText();
            if (!find(cfg.path("steps"), next).path("terminal").asBoolean()) return null;
            cfg = find(cfg.path("steps"), answer.step);
            if (!next.equals(find(cfg.path("options"), said.path("optionId").asText()).path("nextStepId").asText())) return null;
        } else if (!state.path("hangman".equals(kit) ? "solved" : "passed").asBoolean()
                || !(Boolean.TRUE.equals(answer.right) || "story".equals(answer.kind) && !cfg.path("judge").asBoolean(true))) {
            return null;
        }
        ObjectNode card = N.objectNode().put("kind", answer.kind);
        ObjectNode q = card.putObject("question"), selection = card.putObject("selection");
        String title = cfg.path("title").asText(""), prompt = cfg.path("prompt").asText("");
        String body = cfg.path(branch ? "body" : "lead").asText("");
        if ("spell".equals(answer.kind) && !title.isBlank() && !title.equals(prompt) && !prompt.isBlank()) {
            body = body.isEmpty() ? prompt : body + "\n" + prompt;
            prompt = title;
        }
        q.put("text", join(prompt.isBlank() ? title : prompt, body));
        StringJoiner text = new StringJoiner("、");
        Set<String> used = new HashSet<>();
        switch (answer.kind) {
            case "choice", "image", "story" -> {
                boolean image = "image".equals(answer.kind);
                if (branch) return story(card, run, stop, play, answer);
                String stem = cfg.path("imageUrl").asText("");
                if (!stem.isBlank()) {
                    if (!"PICK".equals(cfg.path("mode").asText()) || "story".equals(answer.kind)
                            || !(entryId(play.path("_entry").asText("")) || "visible".equals(play.path("_entry").asText()))
                            || !QaOptionMediaSupport.isAllowedReference(stem)
                            || !visible.test(stem)) return null;
                    q.put("image", stem);
                }
                if (!cfg.path("audioUrl").asText("").isBlank()
                        || !cfg.path("referenceImage").asText("").isBlank()) return null;
                ArrayNode options = rows(AdvancedGamePublicProjection.qaDisplayOrder(cfg), image);
                q.set("options", options);
                for (JsonNode option : options) if (image && !visible.test(option.path("image").asText())) return null;
                if ("story".equals(answer.kind)) {
                    if (cfg.hasNonNull("table")) return null;
                    for (JsonNode option : cfg.path("options")) if (text(option.path("img"))) return null;
                    q.put("step", "qa");
                } else if (cfg.hasNonNull("table")) {
                    JsonNode table = cfg.path("table");
                    if (cfg.path("multi").asBoolean() || !table.path("rows").isArray()) return null;
                    q.put("variant", "table").set("columns", table.path("columns"));
                    ArrayNode rows = q.putArray("rows");
                    for (JsonNode row : table.path("rows")) rows.addObject().put("id", row.path("id").asText("")).set("cells", row.path("cells"));
                } else if (!image && stem.isBlank() && dot.getAsBoolean()) q.put("variant", "choice-dot");
                ArrayNode ids = selection.putArray("ids");
                if (cfg.path("multi").asBoolean() && !"story".equals(answer.kind)) {
                    if (!said.path("optionIds").isArray()) return null;
                    for (JsonNode id : said.path("optionIds")) ids.add(id.asText());
                } else ids.add(said.path("optionId").asText(""));
                for (JsonNode id : ids) {
                    JsonNode picked = find(options, id.asText());
                    String shown = label(picked);
                    text.add(image && shown.isBlank() ? "第" + (options.findValues("id").indexOf(picked.get("id")) + 1) + "张" : shown);
                }
            }
            case "order" -> {
                ArrayNode items = rows(AdvancedGamePublicProjection.sortForPlay(cfg, AdvancedGamePublicProjection.openingSeed(play)), false);
                q.set("items", items);
                ArrayNode order = selection.putArray("order");
                if (!said.path("order").isArray() || said.path("order").size() != items.size()) return null;
                for (JsonNode id : said.path("order")) {
                    if (!used.add(id.asText())) return null;
                    text.add(label(find(items, id.asText())));
                    order.add(id.asText());
                }
            }
            case "match" -> {
                ArrayNode left = rows(cfg.path("left"), false), right = rows(AdvancedGamePublicProjection.matchForPlay(cfg, AdvancedGamePublicProjection.openingSeed(play)), false);
                q.set("left", left);
                Map<String, String> rightIds = distinct(left, right);
                q.set("right", right);
                ArrayNode pairs = selection.putArray("pairs");
                Set<String> matched = new HashSet<>();
                if (!said.path("pairs").isArray() || said.path("pairs").size() != left.size()) return null;
                for (JsonNode pair : said.path("pairs")) {
                    String a = pair.path(0).asText(), b = pair.path(1).asText();
                    if (!pair.isArray() || pair.size() != 2 || !used.add(a) || !matched.add(b)) return null;
                    b = rightIds.get(b);
                    text.add(label(find(left, a)) + "－" + label(find(right, b)));
                    pairs.addArray().add(a).add(b);
                }
            }
            case "sorting" -> {
                ArrayNode bins = rows(cfg.path("bins"), false), items = rows(cfg.path("items"), false);
                q.set("bins", bins);
                q.set("items", items);
                JsonNode placed = said.path("placement");
                if (!placed.isObject() || placed.size() != items.size()) return null;
                Map<String, String> binIds = distinct(items, bins);
                ArrayNode groups = selection.putArray("placement");
                Map<String, ArrayNode> byBin = new LinkedHashMap<>();
                for (JsonNode bin : bins) {
                    String id = bin.path("id").asText();
                    byBin.put(id, groups.addObject().put("binId", id).putArray("ids"));
                }
                // 题面在每一组按原 items 顺序筛选，不按放入时间排序。
                for (JsonNode item : items) {
                    String id = item.path("id").asText(), bin = binIds.get(placed.path(id).asText(""));
                    if (bin == null) return null;
                    text.add(label(item) + "－" + label(find(bins, bin)));
                    byBin.get(bin).add(id);
                }
            }
            case "spell" -> text.add(spell(q, selection, cfg, play, said, kit));
            default -> { return null; }
        }
        if (text.toString().isBlank()) return null;
        return card.put("resultText", text.toString());
    }

    private static String join(String title, String body) {
        return title.isBlank() ? body : body.isBlank() ? title : title + "\n" + body;
    }

    private static Map<String, String> distinct(ArrayNode first, ArrayNode second) {
        Map<String, String> ids = new LinkedHashMap<>();
        for (JsonNode item : second) {
            String raw = item.path("id").asText(), id = raw;
            while (contains(first, id) || ids.containsValue(id)) id = "_" + id;
            ids.put(raw, id);
            ((ObjectNode) item).put("id", id);
        }
        return ids;
    }

    private static ObjectNode story(ObjectNode card, ObjectNode run, int stop, JsonNode play, DiceRunStory.Answer answer) {
        JsonNode visited = play.path("branch").path("visitedStepIds"), config = play.path("_config").path("branch").path("steps");
        if (!visited.isArray() || visited.size() < 2 || stop <= 0
                || !visited.get(visited.size() - 1).equals(play.path("branch").path("currentStepId"))) return null;
        ArrayNode trail = N.arrayNode(), steps = N.arrayNode(), seen = N.arrayNode();
        for (JsonNode pick : run.path("picks")) if (pick.path("stop").asInt() == stop) trail.add(pick);
        if (trail.size() != visited.size() - 1) return null;
        ObjectNode question = (ObjectNode) card.get("question");
        ArrayNode ids = ((ObjectNode) card.get("selection")).putArray("ids");
        for (int i = 0; i < trail.size(); i++) {
            String step = visited.get(i).asText(), id = trail.get(i).path("option").asText("");
            if (!step.equals(trail.get(i).path("step").asText())) return null;
            JsonNode cfg = find(config, step), picked = find(cfg.path("options"), id);
            if (!visited.get(i + 1).asText().equals(picked.path("nextStepId").asText())) return null;
            ArrayNode options = rows(cfg.path("options"), false);
            ids.add(distinct(seen, options).get(id));
            seen.addAll(options);
            ObjectNode row = steps.addObject().put("step", step).put("text", join(cfg.path("title").asText(""), cfg.path("body").asText("")));
            row.set("options", options);
            if (i == trail.size() - 1) {
                if (!id.equals(answer.payload.path("optionId").asText()) || !step.equals(answer.step)) return null;
                question.setAll(row);
                card.put("resultText", picked.path("label").asText(""));
            }
        }
        if (steps.size() > 1) question.set("steps", steps);
        return card;
    }

    private static String spell(ObjectNode q, ObjectNode selection, JsonNode cfg, JsonNode play, JsonNode said, String kit) {
        boolean qa = "qa".equals(kit);
        JsonNode before = null, pool;
        int count;
        int[] typed = said.path("input").asText("").codePoints().toArray();
        if (qa) {
            if (!LetterPoolSupport.qaPool(cfg) || typed.length != LetterPoolSupport.qaAnswerLength(cfg)) return "";
            pool = LetterPoolSupport.qaView(cfg, play.path("qa")).charsNode();
            count = typed.length;
        } else {
            JsonNode prior = play.path("_letters");
            if (!prior.isObject() || prior.path("solved").asBoolean() || !said.path("slots").isObject()) return "";
            before = HangmanGameplay.publicProjection(cfg, prior);
            pool = before.path("pool");
            count = before.path("slots").size();
        }
        if (!strings(pool)) return "";
        ArrayNode slots = q.putArray("slots"), candidates = q.putArray("candidates"), picks = selection.putArray("picks");
        for (int i = 0; i < pool.size(); i++) candidates.addObject().put("id", "c" + i).put("text", pool.get(i).asText());
        StringBuilder text = new StringBuilder();
        JsonNode submitted = play.path("_tiles");
        if (!submitted.isMissingNode() && !strings(submitted)) return "";
        for (int i = 0; i < count; i++) {
            JsonNode slot = qa ? null : before.path("slots").get(i);
            String type = qa ? "BLANK" : slot.path("kind").asText();
            String key = qa ? String.valueOf(i) : slot.path("i").asText();
            boolean fixed = "PREFILLED".equals(type) || "SEPARATOR".equals(type);
            if (!fixed && !"BLANK".equals(type) && !("FILLED".equals(type)
                    && HangmanGameplay.VERDICT_WRONG.equals(play.path("_letters").path("lastVerdict").asText()))) return "";
            String ch = qa ? Character.toString(typed[i]) : fixed ? slot.path("ch").asText("") : said.path("slots").path(key).asText("");
            if (ch.codePointCount(0, ch.length()) != 1) return "";
            slots.addObject().put("id", "s" + key).put("text", fixed ? ch : "");
            text.append(ch);
            if (fixed) continue;
            String selected = null;
            for (JsonNode candidate : candidates) {
                String id = candidate.path("id").asText();
                if (submitted.isArray()) {
                    if (!id.equals(submitted.path(picks.size()).asText()) || !ch.equals(candidate.path("text").asText())) continue;
                } else if (!ch.equalsIgnoreCase(candidate.path("text").asText())) continue;
                if (selected != null) return ""; // 重字没有本人字块编号，不能靠顺序猜
                selected = id;
            }
            if (selected == null) return "";
            picks.add(selected);
        }
        if (submitted.isArray() && submitted.size() != picks.size() || !qa && said.path("slots").size() != picks.size()) return "";
        return text.toString();
    }

    private static ArrayNode rows(Iterable<JsonNode> source, boolean image) {
        ArrayNode rows = N.arrayNode();
        Set<String> ids = new HashSet<>();
        for (JsonNode item : source) {
            String id = item.path("id").asText("");
            if (id.isBlank() || !ids.add(id)) throw new IllegalArgumentException();
            ObjectNode row = rows.addObject().put("id", id).put("text", item.path("label").asText(""));
            if (image) {
                Map<String, String> media = QaOptionMediaSupport.media(item);
                if (media.isEmpty() || !QaOptionMediaSupport.isAllowedReference(media.get("img"))) throw new IllegalArgumentException();
                row.put("image", media.get("img"));
                if (label(row).isBlank() && media.containsKey("alt")) row.put("text", media.get("alt"));
            }
            if (label(row).isBlank() && !image) throw new IllegalArgumentException();
        }
        if (rows.isEmpty()) throw new IllegalArgumentException();
        return rows;
    }

    private static String label(JsonNode row) {
        return row.path("text").asText("");
    }

    private static JsonNode find(JsonNode rows, String id) {
        for (JsonNode row : rows) if (row.path("id").asText("").equals(id)) return row;
        throw new IllegalArgumentException();
    }
}
