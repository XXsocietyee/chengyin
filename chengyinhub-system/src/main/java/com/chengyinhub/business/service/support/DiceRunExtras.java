package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/** 替身:只有 rules.js 的 look;合并时用 M2-g 的。 */
public final class DiceRunExtras {
    private DiceRunExtras() { }

    /** 返回有没有改动。 */
    public static boolean apply(DiceRunRules c, ObjectNode run, String op, JsonNode args, DiceRunJudge.Answers answers) {
        if (!"look".equals(op)) throw new UnsupportedOperationException("替身只有 look");
        int stop = args.path("stop").asInt();
        boolean changed = false;
        ArrayNode hinted = run.path("hinted").isArray() ? (ArrayNode) run.get("hinted") : run.putArray("hinted");
        boolean known = false;
        for (JsonNode one : hinted) known |= one.asInt() == stop;
        if (!known) {
            hinted.add(stop);
            changed = true;
        }
        String key = String.valueOf(stop);
        int left = run.path("passes").path(key).asInt();
        if (left > 0) {
            ObjectNode passes = (ObjectNode) run.get("passes");
            if (left == 1) passes.remove(key); else passes.put(key, left - 1);
            changed = true;
        }
        return changed;
    }
}
