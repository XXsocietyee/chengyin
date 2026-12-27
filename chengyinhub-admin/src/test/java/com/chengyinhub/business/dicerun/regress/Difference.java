package com.chengyinhub.business.dicerun.regress;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;

/** 两段文本一个字节一个字节地比;不一样时再去找是哪条路径。多一项、少一项、换了顺序、null 变成没有,都算不一样。 */
final class Difference {

    private Difference() { }

    static List<String> between(List<OldTheme.Step> golden, List<OldTheme.Step> now, Agreed agreed, boolean withSql) {
        List<String> out = new ArrayList<>();
        for (int i = 0; i < Math.max(golden.size(), now.size()); i++) {
            if (i >= golden.size()) { out.add("多走了一步:" + now.get(i).name()); continue; }
            if (i >= now.size()) { out.add("少走了一步:" + golden.get(i).name()); continue; }
            OldTheme.Step a = golden.get(i), b = now.get(i);
            if (!a.name().equals(b.name())) { out.add("步子对不上:原来「" + a.name() + "」,现在「" + b.name() + "」"); return out; }
            String[] pair = agreed.withoutPair(a.name(), a.text(), b.text());
            if (!pair[0].equals(pair[1])) out.add("「" + a.name() + "」" + text(pair[0], pair[1]));
            if (!withSql) continue;
            List<String> wantSql = new ArrayList<>(a.sql());
            List<String> sent = new ArrayList<>(b.sql());
            for (int q = 0; q < Math.min(sent.size(), a.sql().size()); q++) {
                String[] sqlPair = agreed.withoutPair(a.name(), a.sql().get(q), sent.get(q));
                wantSql.set(q, sqlPair[0]);
                sent.set(q, sqlPair[1]);
            }
            if (!wantSql.equals(sent)) out.add("「" + a.name() + "」" + sql(wantSql, sent));
        }
        return out;
    }

    private static String sql(List<String> a, List<String> b) {
        int at = 0;
        while (at < a.size() && at < b.size() && a.get(at).equals(b.get(at))) at++;
        String count = a.size() == b.size() ? "数据库语句 " + a.size() + " 条" : "数据库语句原来 " + a.size() + " 条,现在 " + b.size() + " 条";
        if (at >= a.size()) return count + ",多出来的第一条是 " + cut(b.get(at));
        if (at >= b.size()) return count + ",少掉的第一条是 " + cut(a.get(at));
        return count + ",第 " + (at + 1) + " 条不一样 " + text(a.get(at), b.get(at));
    }

    static String text(String a, String b) {
        int skipA = body(a), skipB = body(b);
        try {
            String path = walk("$", OldTheme.JSON.readTree(a.substring(skipA)), OldTheme.JSON.readTree(b.substring(skipB)));
            if (path != null && a.substring(0, skipA).equals(b.substring(0, skipB))) return " " + path;
        } catch (Exception notJson) { /* 不是 JSON,按字的位置说 */ }
        int at = 0;
        while (at < a.length() && at < b.length() && a.charAt(at) == b.charAt(at)) at++;
        return " 第 " + at + " 个字起不一样:原来 …" + around(a, at) + "…,现在 …" + around(b, at) + "…";
    }

    /** 接口那一步前面有「200 」这样的状态码。 */
    static int body(String s) { return s.matches("(?s)\\d{3} .*") ? 4 : 0; }

    private static String walk(String at, JsonNode a, JsonNode b) {
        if (a.isObject() && b.isObject()) {
            List<String> x = new ArrayList<>(), y = new ArrayList<>();
            a.fieldNames().forEachRemaining(x::add);
            b.fieldNames().forEachRemaining(y::add);
            for (String k : y) if (!a.has(k)) return at + "." + k + " 多出来了,值是 " + cut(b.get(k).toString());
            for (String k : x) if (!b.has(k)) return at + "." + k + " 没有了,原来是 " + cut(a.get(k).toString());
            for (String k : x) {
                String found = walk(at + "." + k, a.get(k), b.get(k));
                if (found != null) return found;
            }
            return x.equals(y) ? null : at + " 里的顺序变了:原来 " + x + ",现在 " + y;
        }
        if (a.isArray() && b.isArray()) {
            for (int i = 0; i < Math.min(a.size(), b.size()); i++) {
                String found = walk(at + "[" + i + "]", a.get(i), b.get(i));
                if (found != null) return found;
            }
            return a.size() == b.size() ? null : at + " 原来 " + a.size() + " 项,现在 " + b.size() + " 项";
        }
        if (a.equals(b)) return null;
        // 库里的 JSON 列是一段字,里面再往下找
        if (a.isTextual() && b.isTextual() && a.asText().startsWith("{") && b.asText().startsWith("{")) {
            try {
                String found = walk(at + "→$", OldTheme.JSON.readTree(a.asText()), OldTheme.JSON.readTree(b.asText()));
                if (found != null) return found;
            } catch (Exception notJson) { /* 就当普通的字 */ }
        }
        return at + " 原来是 " + cut(a.toString()) + ",现在是 " + cut(b.toString());
    }

    private static String cut(String s) { return s.length() > 200 ? s.substring(0, 200) + "…" : s; }

    private static String around(String s, int at) { return s.substring(Math.max(0, at - 30), Math.min(s.length(), at + 60)); }
}
