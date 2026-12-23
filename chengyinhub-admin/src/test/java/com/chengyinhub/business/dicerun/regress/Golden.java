package com.chengyinhub.business.dicerun.regress;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertTrue;

/** 标准答案:在合同合入以前的提交上录一次,以后每次都跟它比。录和比走的是同一段 {@link OldTheme#play}。 */
final class Golden {

    static final boolean RECORD = Boolean.getBoolean("regress.record");

    private Golden() { }

    static Path home() {
        String set = System.getProperty("regress.home");
        return set == null ? Stage.repo().resolve("contract/dice-run/regress") : Path.of(set);
    }

    static List<OldTheme.Step> play(String key, boolean later, Class<?>... swaps) throws Exception {
        JsonNode theme = null;
        for (JsonNode t : read("themes.json")) if (key.equals(t.path("key").asText())) theme = t;
        if (theme == null) throw new IllegalArgumentException("themes.json 里没有 " + key);
        Map<String, JsonNode> kits = new LinkedHashMap<>();
        for (JsonNode k : read("kits.json")) kits.put(k.path("key").asText(), k);
        JsonNode one = theme;
        // 每次都从头装一份:产品里有懒加载和进程内的缓存,共用一份的话,谁先跑会影响后面的
        try (Stage stage = new Stage(swaps)) {
            return stage.inside(() -> OldTheme.play(stage, one, kits, later));
        }
    }

    static void same(String key) throws Exception { same(key, false); }

    static void same(String key, boolean later) throws Exception {
        List<OldTheme.Step> now = play(key, later && !RECORD);
        if (RECORD) {
            write(key, now);
            return;
        }
        List<String> diff = compare(key, now, Boolean.getBoolean("regress.sql"));
        assertTrue(diff.isEmpty(), () -> "主题「" + key + "」和起点不一样,共 " + diff.size() + " 处:\n" + String.join("\n", diff));
    }

    /** withSql:发出去的每一条 SQL 也比。平时整套测试只比回来的内容,别组改查询不该让它红;run.sh 里才比。 */
    static List<String> compare(String key, List<OldTheme.Step> now, boolean withSql) throws Exception {
        return Difference.between(load(key), now, new Agreed(read("agreed.json"), key), withSql);
    }

    static List<OldTheme.Step> load(String key) throws Exception {
        List<OldTheme.Step> out = new ArrayList<>();
        for (JsonNode s : read("golden/" + key + ".json")) {
            List<String> sql = new ArrayList<>();
            for (JsonNode q : s.path("sql")) sql.add(q.asText());
            out.add(new OldTheme.Step(s.path("step").asText(), s.path("text").asText(), sql));
        }
        return out;
    }

    private static void write(String key, List<OldTheme.Step> steps) throws Exception {
        ArrayNode all = OldTheme.JSON.createArrayNode();
        for (OldTheme.Step s : steps) {
            ObjectNode one = all.addObject().put("step", s.name()).put("text", s.text());
            ArrayNode sql = one.putArray("sql");
            s.sql().forEach(sql::add);
        }
        Path to = home().resolve("golden/" + key + ".json");
        Files.createDirectories(to.getParent());
        Files.writeString(to, OldTheme.JSON.writerWithDefaultPrettyPrinter().writeValueAsString(all) + "\n", StandardCharsets.UTF_8);
    }

    private static JsonNode read(String file) throws Exception { return OldTheme.JSON.readTree(home().resolve(file).toFile()); }
}
