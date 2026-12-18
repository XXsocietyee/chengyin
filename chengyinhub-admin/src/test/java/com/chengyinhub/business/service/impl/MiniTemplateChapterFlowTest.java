package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.creator.MiniTemplateCompiler;
import com.chengyinhub.business.creator.MiniTemplateRequest;
import com.chengyinhub.business.domain.dto.TopicCreateDTO;
import org.junit.jupiter.api.Test;

import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 迷你模板编译结果必须被**既有**章节故事流编译器接受(不复制校验器):
 * 一章、每站一个 node 块、节点全部被引用,节点排序按站点顺序。
 */
class MiniTemplateChapterFlowTest {

    @Test
    void compiledMiniTemplateIsAcceptedByExistingChapterFlowCompiler() {
        MiniTemplateRequest request = new MiniTemplateRequest();
        request.setTitle("外滩老建筑");
        request.setCoverUrl("https://oss.example/cover.jpg");
        request.setStops(Arrays.asList(
                stop("和平饭店", 121.4905, 31.2400),
                stop("海关大楼", 121.4912, 31.2385),
                stop("外滩源", 121.4890, 31.2425)));
        assertTrue(MiniTemplateCompiler.validate(request).isEmpty());

        TopicCreateDTO dto = MiniTemplateCompiler.compileTopic(request, Arrays.asList(11L, 12L, 13L));
        ChapterFlowCompiler.CompiledChapter compiled =
                ChapterFlowCompiler.compileChapterFlow(dto.getChapters()).getChapters().get(0);

        assertEquals(Long.valueOf(1L), compiled.getNodeSortId(0));
        assertEquals(Long.valueOf(2L), compiled.getNodeSortId(1));
        assertEquals(Long.valueOf(3L), compiled.getNodeSortId(2));
    }

    private static MiniTemplateRequest.Stop stop(String name, double lng, double lat) {
        MiniTemplateRequest.Task task = new MiniTemplateRequest.Task();
        task.setType("PHOTO");
        task.setPrompt("拍下门口");
        MiniTemplateRequest.Stop stop = new MiniTemplateRequest.Stop();
        stop.setName(name);
        stop.setLng(lng);
        stop.setLat(lat);
        stop.setTask(task);
        return stop;
    }
}
