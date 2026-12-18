package com.chengyinhub.business.creator;

import com.chengyinhub.business.domain.dto.ChapterBlockDTO;
import com.chengyinhub.business.domain.dto.ChapterDTO;
import com.chengyinhub.business.domain.dto.CmsTemplatePublishRequest;
import com.chengyinhub.business.domain.dto.NodeDTO;
import com.chengyinhub.business.domain.dto.TopicCreateDTO;
import com.chengyinhub.business.domain.dto.TopicUpdateDTO;
import com.chengyinhub.business.service.support.TopicLocationContract;
import com.chengyinhub.common.constant.ProductType;
import com.chengyinhub.common.constant.ValidationMethod;
import com.chengyinhub.common.utils.GeoDistanceUtils;
import com.chengyinhub.common.utils.geo.CoordSys;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import com.chengyinhub.common.utils.geo.Wgs84Point;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 迷你模板 → 既有发布链的纯编译器(无 IO、无 Spring)。
 *
 * <p>输出只有两种既有请求:每站一个节点玩法草稿 {@link CmsTemplatePublishRequest}(走 /api/template/draft),
 * 整体一个 V2 主题请求 {@link TopicCreateDTO}/{@link TopicUpdateDTO}(走 /api/topic/v2/create|update)。
 * 这里只做「迷你」这一层的形状约束(3–5 站、三种任务);章节故事流、内容安全、额度、封面、审核
 * 全部仍由原链路判定,不在此复制。
 */
public final class MiniTemplateCompiler {

    public static final int MIN_STOPS = 3;
    public static final int MAX_STOPS = 5;
    /** 两站最小间距(米)。小于它在现实中是同一个点,围栏会互相覆盖。 */
    public static final double MIN_STOP_SPACING_M = 20d;

    public static final String TASK_QUESTION = "QUESTION";
    public static final String TASK_PHOTO = "PHOTO";
    public static final String TASK_SCAN = "SCAN";

    public static final String MODE_DRAFT = "DRAFT";
    public static final String MODE_SUBMIT = "SUBMIT";

    private static final String[] OPTION_LETTERS = {"A", "B", "C", "D"};
    private static final Map<String, String> DIFFICULTY_LABEL = new LinkedHashMap<>();

    static {
        DIFFICULTY_LABEL.put("EASY", "简单");
        DIFFICULTY_LABEL.put("NORMAL", "中等");
        DIFFICULTY_LABEL.put("HARD", "困难");
    }

    private MiniTemplateCompiler() {
    }

    /** 一条校验问题:字段路径 + 稳定错误码 + 用户可读文案。 */
    public static final class Issue {
        private final String field;
        private final String code;
        private final String message;

        public Issue(String field, String code, String message) {
            this.field = field;
            this.code = code;
            this.message = message;
        }

        public String getField() { return field; }
        public String getCode() { return code; }
        public String getMessage() { return message; }

        public Map<String, Object> toMap() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("field", field);
            m.put("code", code);
            m.put("message", message);
            return m;
        }
    }

    /** 校验整份载荷。空列表 = 可以交给既有链路;既有链路仍可能按自己的规则拒绝。 */
    public static List<Issue> validate(MiniTemplateRequest request) {
        List<Issue> issues = new ArrayList<>();
        if (request == null) {
            issues.add(new Issue("", "BODY", "请求体不能为空"));
            return issues;
        }
        checkText(issues, "title", "TITLE", request.getTitle(), 1, 30, "标题");
        checkText(issues, "description", "DESCRIPTION", request.getDescription(), 0, 500, "简介");
        if (isBlank(request.getCoverUrl())) {
            issues.add(new Issue("coverUrl", "COVER", "请上传封面"));
        } else if (request.getCoverUrl().trim().length() > 500) {
            issues.add(new Issue("coverUrl", "COVER", "封面地址过长"));
        }
        if (request.getDifficulty() != null && !DIFFICULTY_LABEL.containsKey(upper(request.getDifficulty()))) {
            issues.add(new Issue("difficulty", "DIFFICULTY", "难度只能是 EASY / NORMAL / HARD"));
        }
        if (request.getMode() != null && !MODE_DRAFT.equals(upper(request.getMode()))
                && !MODE_SUBMIT.equals(upper(request.getMode()))) {
            issues.add(new Issue("mode", "MODE", "mode 只能是 DRAFT / SUBMIT"));
        }
        try {
            TopicLocationContract.cityCode(request.getCityCode(), "cityCode");
        } catch (IllegalArgumentException e) {
            issues.add(new Issue("cityCode", "CITY_CODE", "城市编码必须是 6 位 adcode"));
        }
        CoordSys coordSys = coordSys(request.getCoordSystem());
        if (coordSys == null) {
            issues.add(new Issue("coordSystem", "COORD_SYSTEM", "坐标系只能是 WGS84 / GCJ02 / BD09"));
        }
        List<MiniTemplateRequest.Stop> stops = request.getStops() == null
                ? Collections.<MiniTemplateRequest.Stop>emptyList() : request.getStops();
        if (stops.size() < MIN_STOPS || stops.size() > MAX_STOPS) {
            issues.add(new Issue("stops", "STOPS_COUNT", "迷你模板需要 3–5 个站点"));
        }
        List<Wgs84Point> points = new ArrayList<>();
        for (int i = 0; i < stops.size(); i++) {
            String base = "stops[" + i + "]";
            MiniTemplateRequest.Stop stop = stops.get(i);
            if (stop == null) {
                issues.add(new Issue(base, "STOP", "站点不能为空"));
                points.add(null);
                continue;
            }
            checkText(issues, base + ".name", "STOP_NAME", stop.getName(), 1, 30, "站点名");
            checkText(issues, base + ".address", "STOP_ADDRESS", stop.getAddress(), 0, 100, "地址");
            Wgs84Point point = null;
            if (coordSys != null) {
                GeoCoordinates.Parsed parsed = GeoCoordinates.parse(stop.getLng(), stop.getLat(), coordSys);
                if (parsed.clean()) {
                    point = parsed.point();
                } else {
                    issues.add(new Issue(base, "STOP_COORD", "站点坐标无效:" + parsed.dirtyReason()));
                }
            }
            points.add(point);
            validateTask(issues, base + ".task", stop.getTask());
        }
        for (int i = 0; i < points.size(); i++) {
            for (int j = i + 1; j < points.size(); j++) {
                Wgs84Point a = points.get(i);
                Wgs84Point b = points.get(j);
                if (a != null && b != null && GeoDistanceUtils.haversineMeters(a.lat(), a.lng(), b.lat(), b.lng())
                        < MIN_STOP_SPACING_M) {
                    issues.add(new Issue("stops[" + j + "]", "STOP_TOO_CLOSE",
                            "第 " + (j + 1) + " 站离第 " + (i + 1) + " 站不到 20 米"));
                }
            }
        }
        return issues;
    }

    private static void validateTask(List<Issue> issues, String base, MiniTemplateRequest.Task task) {
        if (task == null) {
            issues.add(new Issue(base, "TASK_TYPE", "每站要选一个任务:问答 / 拍照 / 扫码"));
            return;
        }
        String type = upper(task.getType());
        if (TASK_QUESTION.equals(type)) {
            checkText(issues, base + ".prompt", "TASK_PROMPT", task.getPrompt(), 1, 200, "题目");
            boolean hasOptions = task.getOptions() != null && !task.getOptions().isEmpty();
            if (hasOptions) {
                if (task.getOptions().size() < 2 || task.getOptions().size() > 4) {
                    issues.add(new Issue(base + ".options", "TASK_OPTIONS", "选项需要 2–4 个"));
                } else {
                    for (int k = 0; k < task.getOptions().size(); k++) {
                        checkText(issues, base + ".options[" + k + "]", "TASK_OPTIONS",
                                task.getOptions().get(k), 1, 40, "选项");
                    }
                    int correct = optionIndex(task.getCorrectOption());
                    if (correct < 0 || correct >= task.getOptions().size()) {
                        issues.add(new Issue(base + ".correctOption", "TASK_OPTIONS", "正确选项超出范围"));
                    }
                }
                if (!isBlank(task.getAnswer())) {
                    issues.add(new Issue(base + ".answer", "TASK_ANSWER", "选项题不填文字答案"));
                }
            } else {
                checkText(issues, base + ".answer", "TASK_ANSWER", task.getAnswer(), 1, 50, "答案");
            }
        } else if (TASK_PHOTO.equals(type)) {
            checkText(issues, base + ".prompt", "TASK_PROMPT", task.getPrompt(), 1, 200, "拍照要求");
        } else if (TASK_SCAN.equals(type)) {
            checkText(issues, base + ".prompt", "TASK_PROMPT", task.getPrompt(), 0, 200, "扫码提示");
        } else {
            issues.add(new Issue(base + ".type", "TASK_TYPE", "任务类型只能是 QUESTION / PHOTO / SCAN"));
        }
    }

    /** 第 index 站的节点玩法草稿请求。调用前必须 {@link #validate} 通过。 */
    public static CmsTemplatePublishRequest compileStopTemplate(MiniTemplateRequest request, int index) {
        MiniTemplateRequest.Stop stop = request.getStops().get(index);
        MiniTemplateRequest.Task task = stop.getTask();
        CmsTemplatePublishRequest t = new CmsTemplatePublishRequest();
        t.setId(stop.getTemplateId());
        t.setTitle(truncate(stop.getName().trim() + " · " + request.getTitle().trim(), 50));
        t.setDescription(trimToNull(task.getPrompt()));
        t.setDifficulty(DIFFICULTY_LABEL.get(difficulty(request)));
        t.setPlayers("1");
        t.setIsSync(0);
        String type = upper(task.getType());
        if (TASK_QUESTION.equals(type)) {
            t.setQuestionName(task.getPrompt().trim());
            if (task.getOptions() != null && !task.getOptions().isEmpty()) {
                t.setValidationMethod(3);
                List<String> o = task.getOptions();
                t.setQuestionA(o.get(0).trim());
                t.setQuestionB(o.get(1).trim());
                if (o.size() > 2) t.setQuestionC(o.get(2).trim());
                if (o.size() > 3) t.setQuestionD(o.get(3).trim());
                t.setCorrectAnswer(OPTION_LETTERS[optionIndex(task.getCorrectOption())]);
            } else {
                t.setValidationMethod(1);
                t.setQuestionAnswer(task.getAnswer().trim());
            }
        } else if (TASK_PHOTO.equals(type)) {
            t.setValidationMethod(ValidationMethod.PHOTO);
            t.setPhotoRequireDesc(task.getPrompt().trim());
            t.setRuleInstructions(task.getPrompt().trim());
        } else {
            t.setValidationMethod(4);
            t.setRuleInstructions(trimToNull(task.getPrompt()));
        }
        return t;
    }

    /**
     * 整体 V2 主题请求。templateIds 与 stops 一一对应(已由草稿口落库并归属本人)。
     * 一章、每站一个 node 块;坐标在边界只转一次:WGS84/BD09 → 节点既有口径 GCJ-02(中国境外即 WGS-84)。
     */
    public static TopicCreateDTO compileTopic(MiniTemplateRequest request, List<Long> templateIds) {
        TopicCreateDTO dto = request.getTopicId() == null ? new TopicCreateDTO() : new TopicUpdateDTO();
        if (dto instanceof TopicUpdateDTO) {
            ((TopicUpdateDTO) dto).setId(request.getTopicId());
        }
        dto.setName(request.getTitle().trim());
        dto.setDescription(trimToNull(request.getDescription()));
        dto.setImgUrl(request.getCoverUrl().trim());
        dto.setProductType(ProductType.ORIENTEERING);
        dto.setRouteMode("LINEAR");
        dto.setSaveDraft(MODE_DRAFT.equals(mode(request)) ? 1 : 0);
        dto.setPublishToCreative(0);
        dto.setRequestId(request.getRequestId());

        CoordSys coordSys = coordSys(request.getCoordSystem());
        ChapterDTO chapter = new ChapterDTO();
        chapter.setId(request.getChapterId());
        chapter.setName(request.getTitle().trim());
        chapter.setSchemaVersion(1);
        chapter.setRequired(1);
        List<NodeDTO> nodes = new ArrayList<>();
        List<ChapterBlockDTO> blocks = new ArrayList<>();
        List<MiniTemplateRequest.Stop> stops = request.getStops();
        for (int i = 0; i < stops.size(); i++) {
            MiniTemplateRequest.Stop stop = stops.get(i);
            Wgs84Point wgs = GeoCoordinates.parse(stop.getLng(), stop.getLat(), coordSys).point();
            double[] stored = GeoCoordinates.wgs84ToGcj02(wgs.lng(), wgs.lat());
            NodeDTO node = new NodeDTO();
            node.setId(stop.getNodeId());
            node.setClientNodeKey("mini-" + (i + 1));
            node.setName(stop.getName().trim());
            node.setAddress(trimToNull(stop.getAddress()));
            node.setLongitude(coordinate(stored[0]));
            node.setLatitude(coordinate(stored[1]));
            node.setTemplateId(templateIds.get(i));
            node.setSortID(i + 1);
            nodes.add(node);
            ChapterBlockDTO block = new ChapterBlockDTO();
            block.setKey("mini-node-" + (i + 1));
            block.setType("node");
            block.setNodeIndex(i);
            blocks.add(block);
        }
        chapter.setNodes(nodes);
        chapter.setBlocks(blocks);
        dto.setChapters(new ArrayList<>(Collections.singletonList(chapter)));
        return dto;
    }

    public static String mode(MiniTemplateRequest request) {
        String mode = upper(request == null ? null : request.getMode());
        return mode == null ? MODE_SUBMIT : mode;
    }

    public static String difficulty(MiniTemplateRequest request) {
        String d = upper(request == null ? null : request.getDifficulty());
        return d == null ? "NORMAL" : d;
    }

    public static CoordSys coordSys(String raw) {
        return raw == null || raw.trim().isEmpty() ? CoordSys.WGS84 : CoordSys.parse(raw);
    }

    static int optionIndex(String letter) {
        String v = upper(letter);
        if (v == null) return -1;
        for (int i = 0; i < OPTION_LETTERS.length; i++) {
            if (OPTION_LETTERS[i].equals(v)) return i;
        }
        return -1;
    }

    private static String coordinate(double value) {
        return String.format(Locale.ROOT, "%.7f", value);
    }

    private static void checkText(List<Issue> issues, String field, String code, String value,
                                  int min, int max, String label) {
        int len = value == null ? 0 : value.trim().codePointCount(0, value.trim().length());
        if (len < min) {
            issues.add(new Issue(field, code, label + "不能为空"));
        } else if (len > max) {
            issues.add(new Issue(field, code, label + "最多 " + max + " 个字"));
        }
    }

    private static String truncate(String value, int max) {
        if (value.codePointCount(0, value.length()) <= max) return value;
        return value.substring(0, value.offsetByCodePoints(0, max));
    }

    private static String upper(String raw) {
        return raw == null || raw.trim().isEmpty() ? null : raw.trim().toUpperCase(Locale.ROOT);
    }

    private static String trimToNull(String raw) {
        return raw == null || raw.trim().isEmpty() ? null : raw.trim();
    }

    private static boolean isBlank(String raw) {
        return raw == null || raw.trim().isEmpty();
    }
}
