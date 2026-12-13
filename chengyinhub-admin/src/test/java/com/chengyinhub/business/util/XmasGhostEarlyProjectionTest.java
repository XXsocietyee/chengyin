package com.chengyinhub.business.util;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * 圣诞颂歌 · 幽灵提前(Lane B 2026-12-14)的服务端合同:第二节末尾选完幽灵(branch ADD_TAG),第三节起的幽灵句是带
 * {@code when:{op:HAS_TAG}} 的普通正文。玩家读模型只下发本局标签对得上的那一句,站后的那句要等这一站做完才下发;
 * 没选(或公开详情)一句都不下发。块形状与 scripts/xmas/build-xmas-topics.js 生成的一致。
 */
class XmasGhostEarlyProjectionTest
{
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final long NODE = 9920022L;

    private static final String CHAPTER_THREE = "["
            + "{\"key\":\"plate\",\"type\":\"image\",\"url\":\"media-asset:1\"},"
            + "{\"key\":\"gf-o3\",\"type\":\"text\",\"content\":\"未来之灵没有走。\",\"when\":{\"op\":\"HAS_TAG\",\"value\":\"tag.xmas_future\"}},"
            + "{\"key\":\"gp-o3\",\"type\":\"text\",\"content\":\"过去之灵头上的光还亮着。\",\"when\":{\"op\":\"HAS_TAG\",\"value\":\"tag.xmas_past\"}},"
            + "{\"key\":\"t001\",\"type\":\"text\",\"content\":\"万斯从鼾声大作中醒过来。\"},"
            + "{\"key\":\"gf-bn03\",\"type\":\"text\",\"content\":\"未来之灵的手指停在一扇橱窗上。\",\"when\":{\"op\":\"HAS_TAG\",\"value\":\"tag.xmas_future\"}},"
            + "{\"key\":\"gp-bn03\",\"type\":\"text\",\"content\":\"过去之灵问你。\",\"when\":{\"op\":\"HAS_TAG\",\"value\":\"tag.xmas_past\"}},"
            + "{\"key\":\"n03\",\"type\":\"node\",\"nodeId\":" + NODE + "},"
            + "{\"key\":\"gf-an03\",\"type\":\"text\",\"content\":\"这一棵，留给明年的你。\",\"when\":{\"op\":\"HAS_TAG\",\"value\":\"tag.xmas_future\"}},"
            + "{\"key\":\"gp-an03\",\"type\":\"text\",\"content\":\"和小时候一模一样。\",\"when\":{\"op\":\"HAS_TAG\",\"value\":\"tag.xmas_past\"}},"
            + "{\"key\":\"t002\",\"type\":\"text\",\"content\":\"就在这条街上。\",\"voice\":\"media-asset:9\"}"
            + "]";

    private static List<Object> blocks() throws Exception
    {
        return JSON.readValue(CHAPTER_THREE, new TypeReference<List<Object>>() { });
    }

    private static List<String> keys(List<Object> projected)
    {
        return projected.stream().map(b -> String.valueOf(((Map<?, ?>) b).get("key"))).collect(Collectors.toList());
    }

    private static Set<String> tags(String... values)
    {
        return new LinkedHashSet<>(Arrays.asList(values));
    }

    @Test
    void futurePlayerReadsOnlyFutureLinesAndStopsAtTheUnfinishedStop() throws Exception
    {
        List<Object> out = ChapterBlockReadSupport.projectForPlayer(blocks(), Collections.<Long>emptySet(), tags("tag.xmas_future"));
        assertEquals(Arrays.asList("plate", "gf-o3", "t001", "gf-bn03", "n03"), keys(out));
    }

    @Test
    void afterTheStopTheChosenGhostsFeedbackAndTheVoicedBlockAreReleased() throws Exception
    {
        List<Object> out = ChapterBlockReadSupport.projectForPlayer(blocks(), Collections.singleton(NODE), tags("tag.xmas_past"));
        assertEquals(Arrays.asList("plate", "gp-o3", "t001", "gp-bn03", "n03", "gp-an03", "t002"), keys(out));
        assertEquals("media-asset:9", ((Map<?, ?>) out.get(out.size() - 1)).get("voice"), "配音块原样下发");
    }

    @Test
    void withoutAChoiceNoGhostLineIsSent() throws Exception
    {
        List<Object> out = ChapterBlockReadSupport.projectForPlayer(blocks(), Collections.singleton(NODE));
        assertEquals(Arrays.asList("plate", "t001", "n03", "t002"), keys(out));
    }
}
