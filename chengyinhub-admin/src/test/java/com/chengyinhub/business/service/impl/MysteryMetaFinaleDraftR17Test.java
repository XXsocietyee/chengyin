package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Action;
import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Input;
import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Plan;
import com.chengyinhub.business.service.support.AdvancedGameConfigValidator;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.Date;
import java.util.Iterator;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * r17 #12:sql/draft_20261222_r17_mystery_meta_finale.sql 对 5 条悬疑线终局站的改动,
 * 用同一份结果(test resources r17/mystery-meta-finale.json,由草案生成脚本与 SQL 同时写出)过真实保存闸与判题:
 * 答案的每个字确实来自前面某站已上线的完成句;答对后进入原分支起点;原分支、pass.reply 一字不改(D5)。
 */
class MysteryMetaFinaleDraftR17Test {
    private final ObjectMapper json = new ObjectMapper();

    private JsonNode fixtures() throws Exception {
        try (InputStream in = getClass().getResourceAsStream("/r17/mystery-meta-finale.json")) {
            assertNotNull(in);
            return json.readTree(in);
        }
    }

    @Test void draftedConfigsPassTheAuthorGateAndJudgeTheMetaAnswer() throws Exception {
        JsonNode all = fixtures();
        assertEquals(5, all.size());
        AdvancedActionJudgement judge = new AdvancedActionJudgement(json, () -> new Date(100_000), bound -> 0, () -> 42);
        Iterator<Map.Entry<String, JsonNode>> rows = all.fields();
        while (rows.hasNext()) {
            Map.Entry<String, JsonNode> row = rows.next();
            JsonNode config = row.getValue().path("config");
            JsonNode original = row.getValue().path("original");
            String answer = row.getValue().path("answer").asText();
            new AdvancedGameConfigValidator().validateAndNormalize(config.toString());

            // D5:分支、通关句不动;只多了 qa / 提示 / 答错回复 / 进入分支的 nextStepId
            assertEquals(original.path("branch"), config.path("branch"), row.getKey());
            assertEquals(original.path("outcomeRules").path("pass").path("reply"), config.path("outcomeRules").path("pass").path("reply"));
            assertEquals(config.path("branch").path("startStepId").asText(), config.path("outcomeRules").path("pass").path("nextStepId").asText());

            StringBuilder assembled = new StringBuilder();
            for (JsonNode position : row.getValue().path("positions")) assembled.append(position.path("char").asText());
            assertEquals(answer, assembled.toString(), "答案由各站完成句里的字按站序拼成");

            Plan wrong = judge.evaluate(Action.SUBMIT_QA, new Input(config, json.createObjectNode(), Map.of("input", "不对"), 0, 7L));
            assertNull(judge.serverGameplayDecision("SUBMIT_QA", config, wrong.state()), "不限次:答错不结算,留在本站");
            Plan right = judge.evaluate(Action.SUBMIT_QA, new Input(config, wrong.state(), Map.of("input", answer), 0, 7L));
            JsonNode decision = judge.serverGameplayDecision("SUBMIT_QA", config, right.state());
            assertEquals("PASS", decision.path("outcome").asText(), row.getKey());
        }
    }
}
