package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPInputStream;

/**
 * 排序题开场:摆在最上面的那一条露出自己那一截大字(合同 contract/dice-run 第 9 节 sort.first)。
 *
 * <p>只给这一截的轮廓,不给字,也不给它该在第几条。字形事先从开源字体算好
 * (contract/dice-run/tools/word-outlines.py),这里只查表、摆位置、裁一截;摆法照原型的 word()。
 */
public final class WordStrip {
    /** 三种字体,和它们四周留的边(原型 mg)。line 是灯管那种,大字窄 8 像素。 */
    private static final String[] FACES = {"kai", "song", "line"};
    private static final int[] MARGIN = {4, 10, 12};
    /** 几条时一条多高,照手机的排版。两端实际宽高不同,下发的是比例,自己拉。 */
    private static final int[] ROW = {0, 0, 128, 112, 92, 84, 76};
    private static final double BLEED = .04;
    private static final double SPACE = 280;

    private WordStrip() { }

    private static final class Glyph {
        final double x0, y0, x1, y1, width;
        final List<double[]> rings = new ArrayList<double[]>();

        Glyph(String row) {
            String[] part = row.split("\t", -1), n = part[0].split(",");
            x0 = Double.parseDouble(n[0]);
            y0 = Double.parseDouble(n[1]);
            x1 = Double.parseDouble(n[2]);
            y1 = Double.parseDouble(n[3]);
            width = Double.parseDouble(n[4]);
            for (String ring : part[1].split(";")) {
                String[] text = ring.split(" ");
                double[] points = new double[text.length];
                for (int i = 0; i < text.length; i++) points[i] = Double.parseDouble(text[i]);
                rings.add(points);
            }
        }
    }

    /** 用到第一道配了大词的排序题才读进来。 */
    private static final class Table {
        static final List<Map<String, String>> ROWS = load();
    }

    /** 配没配大词。太长的老内容当没配。 */
    public static boolean has(JsonNode sort) {
        String word = sort.path("word").asText("").trim();
        int size = word.codePointCount(0, word.length());
        return size > 0 && size <= DiceRunRules.MAX_WORD;
    }

    /** shown 是下发的先后。没配大词、有字没有轮廓、答案里没有这一条,都回 null。 */
    public static ObjectNode first(JsonNode sort, List<JsonNode> shown) {
        String word = sort.path("word").asText("").trim();
        int n = shown.size(), place = -1;
        if (!has(sort) || n < 2) return null;
        JsonNode answer = sort.path("answerOrder");
        for (int i = 0; i < answer.size(); i++) if (answer.get(i).asText().equals(shown.get(0).path("id").asText())) place = i;
        if (place < 0) return null;
        ObjectNode out = JsonNodeFactory.instance.objectNode();
        boolean ink = false;
        for (int face = 0; face < FACES.length; face++) {
            List<double[]> rings = whole(word, n, face);
            if (rings == null) return null;
            ArrayNode d = out.putArray(FACES[face]);
            for (double[] ring : rings) {
                double[] cut = clip(clip(ring, place - BLEED, 1), place + 1 + BLEED, -1);
                if (cut.length < 6) continue;
                ArrayNode points = d.addArray();
                for (int i = 0; i < cut.length; i += 2) points.add(Math.round(cut[i] * 1000)).add(Math.round((cut[i + 1] - place) * 1000));
                ink = true;
            }
        }
        return ink ? out : null;
    }

    /** 整张大字。x 以大字那一栏的宽为 1,y 以一条的高为 1。 */
    private static List<double[]> whole(String word, int n, int face) {
        boolean english = word.matches("[\\x20-\\x7e’]+");
        int[] cps = word.replaceAll("\\s+", english ? " " : "").codePoints().toArray();
        double h = n < ROW.length ? ROW[n] : 72, all = h * n, column = Math.min(150, Math.round(all / 3 * 1.12));
        double wide = "line".equals(FACES[face]) ? column - 8 : column;
        Glyph[] glyphs = new Glyph[cps.length];
        for (int i = 0; i < cps.length; i++) {
            if (cps[i] == ' ') continue;
            String row = Table.ROWS.get(face).get(new String(Character.toChars(cps[i])));
            if (row == null) return null;
            glyphs[i] = new Glyph(row);
        }
        List<double[]> out = new ArrayList<double[]>();
        if (english && cps.length > 2 && !word.matches("\\d+")) {
            lying(glyphs, all, column, wide, MARGIN[face] == 4 ? 16 : 28, h, out);
            return out;
        }
        double[] z = stack(cps.length, n, all, column, MARGIN[face]);
        double tall = Math.max(1.5, Math.min(2.8, (all - MARGIN[face] * 2) / cps.length / column));
        for (int i = 0; i < glyphs.length; i++) {
            Glyph g = glyphs[i];
            double ky = (z[i + 1] - z[i]) * .93 / (g.y1 - g.y0), kx = wide * .97 / (g.x1 - g.x0);
            ky = Math.min(ky, kx * tall);
            kx = Math.min(kx, ky * 1.4);
            double cx = (g.x0 + g.x1) / 2, cy = (g.y0 + g.y1) / 2, mid = (z[i] + z[i + 1]) / 2;
            for (double[] ring : g.rings) {
                double[] to = new double[ring.length];
                for (int k = 0; k < ring.length; k += 2) {
                    to[k] = .5 + (ring[k] - cx) * kx / column;
                    to[k + 1] = (mid + (ring[k + 1] - cy) * ky) / h;
                }
                out.add(to);
            }
        }
        return out;
    }

    /** 三个以上字母的英文:整行躺下,从上读到下。 */
    private static void lying(Glyph[] glyphs, double all, double column, double wide, double edge, double h, List<double[]> out) {
        double pen = 0, x0 = Double.MAX_VALUE, y0 = x0, x1 = -x0, y1 = -x0;
        double[] at = new double[glyphs.length];
        for (int i = 0; i < glyphs.length; i++) {
            at[i] = pen;
            Glyph g = glyphs[i];
            if (g != null) {
                x0 = Math.min(x0, pen + g.x0);
                x1 = Math.max(x1, pen + g.x1);
                y0 = Math.min(y0, g.y0);
                y1 = Math.max(y1, g.y1);
            }
            pen += g == null ? SPACE : g.width;
        }
        double kx = (all - edge) / (x1 - x0), ky = Math.min(wide * .9 / (y1 - y0), kx * 1.7);
        kx = Math.min(kx, ky * 1.7);
        for (int i = 0; i < glyphs.length; i++) {
            if (glyphs[i] == null) continue;
            for (double[] ring : glyphs[i].rings) {
                double[] to = new double[ring.length];
                for (int k = 0; k < ring.length; k += 2) {
                    to[k] = .5 - (ring[k + 1] - (y0 + y1) / 2) * ky / column;
                    to[k + 1] = (all / 2 + (at[i] + ring[k] - (x0 + x1) / 2) * kx) / h;
                }
                out.add(to);
            }
        }
    }

    /** 每个字占哪一段:试一圈大小和位置,取被缝切得最深的。算法照原型 word()。 */
    private static double[] stack(int count, int n, double all, double column, int margin) {
        double h = all / n, tall = Math.max(1.5, Math.min(2.8, (all - margin * 2) / count / column)), top = -1e9;
        double[] best = null;
        for (int qi = 0; qi < (count == 2 ? 4 : 1); qi++) {
            double q = 1 + qi * .1;
            for (int si = 0; si <= 13; si++) {
                double unit = count == 2 ? 1 + q : count;
                double cell = Math.min((all - margin * 2) * (1 - si * .02) / unit, column * tall / q), total = cell * unit;
                for (int oi = 0; oi <= 20; oi++) {
                    double o = oi * .05, y0 = margin + (all - margin * 2 - total) * o, score = 9;
                    double[] z = new double[count + 1];
                    for (int i = 0; i <= count; i++) z[i] = y0 + (count == 2 ? (i == 0 ? 0 : i == 1 ? cell * q : total) : i * cell);
                    for (int k = 1; k < n; k++) {
                        double seam = k * h, deep = 0;
                        for (int i = 0; i < count; i++) {
                            if (seam > z[i] && seam < z[i + 1]) deep = Math.min(seam - z[i], z[i + 1] - seam) / (z[i + 1] - z[i]);
                        }
                        score = Math.min(score, deep);
                    }
                    score = Math.min(score, .19) * 5 + total / all * .5 - Math.abs(o - .5) * .05 - (q - 1) * .12;
                    if (score > top) {
                        top = score;
                        best = z;
                    }
                }
            }
        }
        return best;
    }

    /** 留下横线一边的。side=1 留下面,-1 留上面。 */
    private static double[] clip(double[] ring, double line, int side) {
        int size = 0;
        double[] out = new double[ring.length * 2];
        for (int i = 0; i < ring.length; i += 2) {
            int p = i == 0 ? ring.length - 2 : i - 2;
            double before = (ring[p + 1] - line) * side, now = (ring[i + 1] - line) * side;
            if (before >= 0 != now >= 0) {
                double t = before / (before - now);
                out[size++] = ring[p] + (ring[i] - ring[p]) * t;
                out[size++] = line;
            }
            if (now >= 0) {
                out[size++] = ring[i];
                out[size++] = ring[i + 1];
            }
        }
        return java.util.Arrays.copyOf(out, size);
    }

    private static List<Map<String, String>> load() {
        List<Map<String, String>> all = new ArrayList<Map<String, String>>();
        for (String face : FACES) {
            Map<String, String> rows = new HashMap<String, String>(16384);
            try (InputStream raw = WordStrip.class.getResourceAsStream("/gameplay/word-" + face + ".txt.gz");
                 BufferedReader in = new BufferedReader(new InputStreamReader(new GZIPInputStream(raw), StandardCharsets.UTF_8))) {
                for (String line = in.readLine(); line != null; line = in.readLine()) {
                    int cut = line.indexOf('\t');
                    rows.put(line.substring(0, cut), line.substring(cut + 1));
                }
            } catch (IOException broken) {
                throw new IllegalStateException("大字轮廓读不出来", broken);
            }
            all.add(rows);
        }
        return Collections.unmodifiableList(all);
    }
}
