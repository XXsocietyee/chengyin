package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * routes16 K3(2026-12-19 真机):问答题面让玩家听音频却没配 audioUrl,客户端没有播放器可画。
 * 作者侧(保存 / 发布)拒,运行期不拒 —— 已上线的站照常能开局。
 */
class QaAudioGuardTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final AdvancedGameConfigValidator validator = new AdvancedGameConfigValidator();

    private static String qa(String title, String lead, String audioUrl) {
        ObjectNode root = JSON.createObjectNode().put("schemaVersion", 1);
        ObjectNode qa = root.putObject("qa").put("enabled", true).put("mode", "TYPE").put("title", title).put("answerText", "x");
        if (lead != null) qa.put("lead", lead);
        if (audioUrl != null) qa.put("audioUrl", audioUrl);
        return root.toString();
    }

    @Test
    void listenCueWithoutAudioIsRejectedOnTheAuthorSide() {
        for (String title : new String[]{
                "在自然博物馆东南侧避风区听完林岚的语音，她为什么暗中保留 BP-2 旁路阀？",
                "点击上方播放键聆听这段秦淮唱段，出自哪部电影？",
                "听这段旋律，猜歌名",
                "点开音频听几秒，凭熟悉的小调选出来"}) {
            assertThrows(IllegalArgumentException.class, () -> validator.assertQaAudio(qa(title, null, null)), title);
            assertThrows(IllegalArgumentException.class, () -> validator.assertQaAudio(qa(title, null, "  ")), "空白音频地址等于没配:" + title);
        }
        assertThrows(IllegalArgumentException.class,
                () -> validator.assertQaAudio(qa("这首歌出自哪部电影？", "戴上耳机点击播放键", null)), "前置说明里的指示同样算");
    }

    @Test
    void listenCueWithAudioAndPlainMentionsOfAVoiceStayValid() {
        assertDoesNotThrow(() -> validator.assertQaAudio(qa("点击上方播放键聆听这段秦淮唱段", null, "https://example.com/a.mp3")));
        // 说的是前面剧情里的语音,不是让人现在去听(9913238 已上线,没有音频也合法)
        assertDoesNotThrow(() -> validator.assertQaAudio(qa(
                "荷李活道大馆由三大法定古迹群组成：前中区警署、中央裁判司署，以及阿岚语音里提到的哪一处？", null, null)));
        assertDoesNotThrow(() -> validator.assertQaAudio("{\"schemaVersion\":1,\"qa\":{\"enabled\":false,\"title\":\"听完再答\"}}"));
        assertDoesNotThrow(() -> validator.assertQaAudio("{\"schemaVersion\":1}"));
        assertDoesNotThrow(() -> validator.assertQaAudio(null));
    }

    /** 负控:这道闸放进 validateAndNormalize 的话,已上线的 9915132 一开局就被卡死。 */
    @Test
    void runtimeNormalizationStillAcceptsTheConfig() {
        assertDoesNotThrow(() -> validator.validateAndNormalize(qa("听完林岚的语音，她为什么保留旁路阀？", null, null)));
    }

    /**
     * 线上 268 个站点配置(2026-12-19 导出,不进仓库:公开仓不放线上题目与答案)跑一遍作者侧完整校验:
     * 只有没配音频的 9915132 被拒,其它全部照常通过。
     * 用 -Droutes16.stations=/path/stations2.json(或环境变量 ROUTES16_STATIONS)指定导出文件;没指定或找不到时跳过。
     */
    @Test
    void liveStationConfigsOnlyRejectTheKnownSilentAudioStation() throws Exception {
        String path = System.getProperty("routes16.stations", System.getenv().getOrDefault("ROUTES16_STATIONS", ""));
        File dump = new File(path);
        Assumptions.assumeTrue(!path.isEmpty() && dump.isFile(), "没有线上站点导出(routes16.stations):" + path);
        JsonNode all = JSON.readTree(dump);
        assertEquals(268, all.size(), "导出份数");
        List<Long> rejected = new ArrayList<>();
        List<String> reasons = new ArrayList<>();
        for (JsonNode station : all) {
            String cfg = station.path("cfg").asText();
            try {
                validator.assertAnswerPolicy(cfg);
                validator.assertQaAudio(cfg);
                validator.validateAndNormalize(cfg);
            } catch (RuntimeException refused) {
                rejected.add(station.path("node").asLong());
                reasons.add(station.path("node").asLong() + " tpl=" + station.path("tpl").asLong() + " :: " + refused.getMessage());
            }
        }
        assertEquals(Collections.singletonList(9915132L), rejected, String.join("\n", reasons));
    }
}
