package com.chengyinhub.business.creator;

import com.chengyinhub.business.domain.dto.ChapterBlockDTO;
import com.chengyinhub.business.domain.dto.ChapterDTO;
import com.chengyinhub.business.domain.dto.CmsTemplatePublishRequest;
import com.chengyinhub.business.domain.dto.NodeDTO;
import com.chengyinhub.business.domain.dto.TopicCreateDTO;
import com.chengyinhub.business.domain.dto.TopicUpdateDTO;
import com.chengyinhub.common.constant.ProductType;
import com.chengyinhub.common.constant.ValidationMethod;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MiniTemplateCompilerTest {

    static MiniTemplateRequest.Task question(String prompt, String answer) {
        MiniTemplateRequest.Task t = new MiniTemplateRequest.Task();
        t.setType("QUESTION");
        t.setPrompt(prompt);
        t.setAnswer(answer);
        return t;
    }

    static MiniTemplateRequest.Task choice(String prompt, String correct, String... options) {
        MiniTemplateRequest.Task t = new MiniTemplateRequest.Task();
        t.setType("question");
        t.setPrompt(prompt);
        t.setOptions(Arrays.asList(options));
        t.setCorrectOption(correct);
        return t;
    }

    static MiniTemplateRequest.Task simple(String type, String prompt) {
        MiniTemplateRequest.Task t = new MiniTemplateRequest.Task();
        t.setType(type);
        t.setPrompt(prompt);
        return t;
    }

    static MiniTemplateRequest.Stop stop(String name, double lng, double lat, MiniTemplateRequest.Task task) {
        MiniTemplateRequest.Stop s = new MiniTemplateRequest.Stop();
        s.setName(name);
        s.setLng(lng);
        s.setLat(lat);
        s.setTask(task);
        return s;
    }

    static MiniTemplateRequest bund() {
        MiniTemplateRequest r = new MiniTemplateRequest();
        r.setRequestId("mt-test-000001");
        r.setTitle("外滩老建筑 20 分钟");
        r.setDescription("三栋楼三个问题");
        r.setCoverUrl("https://oss.example/cover.jpg");
        r.setDifficulty("easy");
        r.setCityCode("310100");
        r.setCoordSystem("WGS84");
        r.setStops(new ArrayList<>(Arrays.asList(
                stop("和平饭店", 121.4905, 31.2400, question("门口铜牌上写的年份?", "1929")),
                stop("海关大楼", 121.4912, 31.2385, choice("钟楼几面钟?", "B", "2", "4", "6")),
                stop("外滩源", 121.4890, 31.2425, simple("PHOTO", "拍下拱门和天空")),
                stop("情人墙", 121.4930, 31.2360, simple("SCAN", null)))));
        return r;
    }

    private static List<String> codes(MiniTemplateRequest r) {
        return MiniTemplateCompiler.validate(r).stream().map(MiniTemplateCompiler.Issue::getCode)
                .collect(Collectors.toList());
    }

    @Test
    void validRequestHasNoIssues() {
        assertTrue(MiniTemplateCompiler.validate(bund()).isEmpty());
    }

    @Test
    void stopCountMustBeThreeToFive() {
        MiniTemplateRequest r = bund();
        r.setStops(r.getStops().subList(0, 2));
        assertTrue(codes(r).contains("STOPS_COUNT"));
        MiniTemplateRequest six = bund();
        six.getStops().add(stop("五", 121.50, 31.25, simple("SCAN", "")));
        six.getStops().add(stop("六", 121.51, 31.26, simple("SCAN", "")));
        assertTrue(codes(six).contains("STOPS_COUNT"));
    }

    @Test
    void rejectsBadTasksCoordinatesAndSpacing() {
        MiniTemplateRequest r = bund();
        r.getStops().get(0).setTask(question("年份?", " "));
        r.getStops().get(1).setTask(choice("几面?", "D", "2", "4"));
        r.getStops().get(2).setTask(simple("VIDEO", "x"));
        r.getStops().get(3).setLat(0d);
        r.getStops().get(3).setLng(0d);
        List<String> codes = codes(r);
        assertTrue(codes.contains("TASK_ANSWER"), codes.toString());
        assertTrue(codes.contains("TASK_OPTIONS"), codes.toString());
        assertTrue(codes.contains("TASK_TYPE"), codes.toString());
        assertTrue(codes.contains("STOP_COORD"), codes.toString());

        MiniTemplateRequest close = bund();
        close.getStops().get(1).setLng(121.49051);
        close.getStops().get(1).setLat(31.24001);
        assertTrue(codes(close).contains("STOP_TOO_CLOSE"));
    }

    @Test
    void rejectsMissingCoverUnknownCoordSystemAndBadCity() {
        MiniTemplateRequest r = bund();
        r.setCoverUrl(" ");
        r.setCoordSystem("EPSG3857");
        r.setCityCode("Shanghai");
        r.setMode("PUBLISH");
        List<String> codes = codes(r);
        assertTrue(codes.containsAll(Arrays.asList("COVER", "COORD_SYSTEM", "CITY_CODE", "MODE")), codes.toString());
    }

    @Test
    void stopTasksCompileToExistingValidationMethods() {
        MiniTemplateRequest r = bund();
        CmsTemplatePublishRequest text = MiniTemplateCompiler.compileStopTemplate(r, 0);
        assertEquals(Integer.valueOf(1), text.getValidationMethod());
        assertEquals("门口铜牌上写的年份?", text.getQuestionName());
        assertEquals("1929", text.getQuestionAnswer());
        assertEquals("简单", text.getDifficulty());

        CmsTemplatePublishRequest options = MiniTemplateCompiler.compileStopTemplate(r, 1);
        assertEquals(Integer.valueOf(3), options.getValidationMethod());
        assertEquals("4", options.getQuestionB());
        assertEquals("6", options.getQuestionC());
        assertNull(options.getQuestionD());
        assertEquals("B", options.getCorrectAnswer());

        CmsTemplatePublishRequest photo = MiniTemplateCompiler.compileStopTemplate(r, 2);
        assertEquals(Integer.valueOf(ValidationMethod.PHOTO), photo.getValidationMethod());
        assertEquals("拍下拱门和天空", photo.getPhotoRequireDesc());
        assertNull(photo.getImgUrl(), "作者不给拍照任务配图;照片只由玩家拍");

        CmsTemplatePublishRequest scan = MiniTemplateCompiler.compileStopTemplate(r, 3);
        assertEquals(Integer.valueOf(4), scan.getValidationMethod());
    }

    @Test
    void topicIsOneStoryFlowChapterWithOneNodeBlockPerStop() {
        MiniTemplateRequest r = bund();
        TopicCreateDTO dto = MiniTemplateCompiler.compileTopic(r, Arrays.asList(1L, 2L, 3L, 4L));
        assertEquals("外滩老建筑 20 分钟", dto.getName());
        assertEquals(Integer.valueOf(ProductType.ORIENTEERING), dto.getProductType());
        assertEquals(Integer.valueOf(0), dto.getSaveDraft(), "缺省 mode = SUBMIT");
        assertEquals(1, dto.getChapters().size());
        ChapterDTO chapter = dto.getChapters().get(0);
        assertEquals(Integer.valueOf(1), chapter.getSchemaVersion());
        assertEquals(4, chapter.getNodes().size());
        assertEquals(4, chapter.getBlocks().size());
        for (int i = 0; i < 4; i++) {
            ChapterBlockDTO block = chapter.getBlocks().get(i);
            assertEquals("node", block.getType());
            assertEquals(Integer.valueOf(i), block.getNodeIndex());
            assertEquals(Long.valueOf(i + 1L), chapter.getNodes().get(i).getTemplateId());
        }
    }

    @Test
    void draftModeAndEditCompileToSaveDraftAndUpdateDto() {
        MiniTemplateRequest r = bund();
        r.setMode("draft");
        r.setTopicId(7002L);
        r.getStops().get(0).setNodeId(501L);
        TopicCreateDTO dto = MiniTemplateCompiler.compileTopic(r, Arrays.asList(1L, 2L, 3L, 4L));
        assertInstanceOf(TopicUpdateDTO.class, dto);
        assertEquals(Long.valueOf(7002L), ((TopicUpdateDTO) dto).getId());
        assertEquals(Integer.valueOf(1), dto.getSaveDraft());
        assertEquals(Long.valueOf(501L), dto.getChapters().get(0).getNodes().get(0).getId());
    }

    @Test
    void coordinatesAreConvertedOnceToTheNodeConvention() {
        MiniTemplateRequest r = bund();
        NodeDTO cn = MiniTemplateCompiler.compileTopic(r, Arrays.asList(1L, 2L, 3L, 4L))
                .getChapters().get(0).getNodes().get(0);
        double[] gcj = GeoCoordinates.wgs84ToGcj02(121.4905, 31.2400);
        assertEquals(gcj[0], Double.parseDouble(cn.getLongitude()), 1e-6, "国内节点按既有 GCJ-02 口径落库");
        assertEquals(gcj[1], Double.parseDouble(cn.getLatitude()), 1e-6);

        MiniTemplateRequest us = bund();
        us.setCityCode(null);
        us.getStops().set(0, stop("Ferry Building", -122.3937, 37.7955, question("Clock faces?", "4")));
        us.getStops().set(1, stop("Pier 7", -122.3990, 37.7990, question("Bench color?", "green")));
        us.getStops().set(2, stop("Coit Tower", -122.4058, 37.8024, simple("PHOTO", "Tower and sky")));
        us.getStops().set(3, stop("Lombard", -122.4187, 37.8021, simple("SCAN", "Scan the sign")));
        assertTrue(MiniTemplateCompiler.validate(us).isEmpty());
        NodeDTO sf = MiniTemplateCompiler.compileTopic(us, Arrays.asList(1L, 2L, 3L, 4L))
                .getChapters().get(0).getNodes().get(0);
        assertEquals(-122.3937, Double.parseDouble(sf.getLongitude()), 1e-7, "境外 GCJ-02 ≡ WGS-84,不偏移");
        assertEquals(37.7955, Double.parseDouble(sf.getLatitude()), 1e-7);
    }
}
