package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.zip.GZIPInputStream;

/**
 * 选字题的残笔(合同 contract/dice-run 第 9 节):一个字露在缺口外面的那几笔的轮廓,不带字本身。
 *
 * <p>数据按马善政楷书事先算好(contract/dice-run/tools/spell-stubs.py),这里只查表,不画字、不靠机器上装了什么字体。
 * 用到第一道选字题才读进来。
 */
final class SpellStubs {
    private static final String FILE = "/gameplay/spell-stubs.txt.gz";

    private SpellStubs() { }

    private static final class Table {
        static final Map<String, String> ROWS = load();
    }

    /** 没有这个字回 null,手机就画一个空缺口。tall:整块匾都是英文数字,格子高 1.75 倍。 */
    static ObjectNode of(int codePoint, boolean tall) {
        String row = Table.ROWS.get(new String(Character.toChars(codePoint)) + (tall ? "T" : ""));
        if (row == null) return null;
        String[] part = row.split("\t", -1);
        ObjectNode out = JsonNodeFactory.instance.objectNode();
        ArrayNode box = out.putArray("box"), shift = out.putArray("o"), rings = out.putArray("d");
        for (String n : part[0].split(",")) box.add(Integer.parseInt(n));
        for (String n : part[1].split(",")) shift.add(Double.parseDouble(n));
        if (part[2].isEmpty()) return out;
        for (String ring : part[2].split(";")) {
            ArrayNode points = rings.addArray();
            for (String n : ring.split(" ")) points.add(Integer.parseInt(n));
        }
        return out;
    }

    private static Map<String, String> load() {
        Map<String, String> rows = new HashMap<String, String>(8192);
        try (InputStream raw = SpellStubs.class.getResourceAsStream(FILE);
             BufferedReader in = new BufferedReader(new InputStreamReader(new GZIPInputStream(raw), StandardCharsets.UTF_8))) {
            for (String line = in.readLine(); line != null; line = in.readLine()) {
                int cut = line.indexOf('\t');
                rows.put(line.substring(0, cut), line.substring(cut + 1));
            }
        } catch (IOException broken) {
            throw new IllegalStateException("残笔数据读不出来", broken);
        }
        return rows;
    }
}
