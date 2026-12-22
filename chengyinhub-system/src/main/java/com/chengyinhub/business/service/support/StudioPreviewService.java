package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.core.JsonFactory;
import com.fasterxml.jackson.core.StreamReadConstraints;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

/**
 * Structural rehearsal of StudioStory and StudioRun.advance. This is not a game judge:
 * paths assume each puzzle was solved and do not attest to location, rights or completion.
 * Only local ordinals and fixed diagnostics leave the validator.
 */
@Service
public class StudioPreviewService {
    public static final int MAX_BYTES = 512 * 1024;
    private static final ObjectMapper JSON = new ObjectMapper(JsonFactory.builder()
            .streamReadConstraints(StreamReadConstraints.builder().maxNestingDepth(6)
                    .maxStringLength(8192).maxNameLength(64).maxNumberLength(32).build()).build())
            .enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    static final String FORMAT_1 = "chein.studio/1", FORMAT_2 = "chein.studio/2", FORMAT_3 = "chein.studio/3";
    static final Set<String> STYLES = Set.of("paper", "cyber", "stardust", "survival");
    static final Set<String> SCENE_KEYS = Set.of(
            "id", "game", "prompt", "items", "payoff", "route", "hint", "clueA", "clueB");
    static final Set<String> ROUTES = Set.of("both", "first", "second");
    static final String CLIP_KEY = "(?:audio|video):[1-9][0-9]{0,18}:(?:0|[1-9][0-9]{0,18}):[0-9a-f]{64}";
    // All payload values stay inert plain text, even beyond these checks for obvious embedded content.
    private static final Pattern ACTIVE = Pattern.compile(
            "(?i)://|//[a-z0-9]|www[.]|(?:javascript|vbscript|data|file|mailto|tel)\\s*:|"
            + "<\\s*+(?:/\\s*+)?[a-z]|\\b(?:eval|fetch|alert|require|import|function)\\s*\\(|"
            + "\\b(?:window|document|webkit)\\s*\\.|=>|\\bfunction\\s+[a-z_$][a-z0-9_$]*\\s*\\(");
    private static final Pattern ECHO_LINK = Pattern.compile("(?i)https?\\s*:|(?:[a-z0-9-]+\\.)+[a-z]{2,}(?![a-z0-9_])");
    private static final Pattern CLIP_REFERENCE = Pattern.compile(
            "(?i)(?:audio|video):[0-9]{1,19}:[0-9]{1,19}:[0-9a-f]{64}");
    private static final Pattern PRIVATE = Pattern.compile(
            "(?i)(?<![0-9])(?:1[3-9][0-9]{9}|[0-9]{17}[0-9x])(?![0-9])|"
            + "[a-z0-9._+-]@[a-z0-9.-]+\\.[a-z]{2,}|"
            + "(?:微信号|手机号|身份证号|银行卡号|密码|authorization|access_token)\\s*[:=]");

    public record Issue(int scene, String code, String message) {}
    public record Path(String route, List<Integer> scenes) {}
    public record Report(boolean playable, List<Issue> issues, List<Path> paths, List<Issue> suggestions,
                         StudioComplexity.Profile complexity) {
        @com.fasterxml.jackson.annotation.JsonProperty("requiredGames")
        public List<StudioCapability> requiredGames() {
            return playable && complexity != null ? StudioCapability.required(complexity.interactions().keySet()) : List.of();
        }
    }

    List<String> layout(byte[] document) {
        if (!inspect(document).playable()) throw new com.chengyinhub.common.exception.ServiceException("版本不可比较", 409);
        try {
            List<String> result = new java.util.ArrayList<>();
            var scenes = JSON.readTree(document).path("story").path("scenes");
            for (var scene : scenes) {
                String type = StudioComplexity.type(scene);
                if ("fork".equals(type) && "studio.directed.v1".equals(scene.path("clueA").asText())
                        && scene.path("clueB").asText().isEmpty()) type = "fork.directed";
                if (scene.has("echo")) type += "/echo@" + (echoSource(scenes, result.size()) + 1);
                result.add(scene.path("route").asText() + "/" + type);
            }
            return result;
        } catch (java.io.IOException malformed) {
            throw new com.chengyinhub.common.exception.ServiceException("版本不可比较", 409);
        }
    }

    public Report inspect(byte[] document) {
        if (document == null || document.length == 0 || document.length > MAX_BYTES) {
            return invalid("SIZE", "文件不能为空或超过 512 KiB");
        }
        JsonNode root;
        try {
            String utf8 = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(document)).toString();
            root = JSON.readTree(utf8);
        } catch (IOException e) {
            return invalid("JSON", "请提供单个 UTF-8 JSON 文件，不允许重复键");
        }
        if (root == null || !root.isObject() || root.size() != 2) return invalid("FORMAT", "请选择工作室文件");
        String format = root.path("format").textValue();
        // /3 is /2 with the same rules plus optional display fields; it does not demand an echo.
        int version = FORMAT_1.equals(format) ? 1 : FORMAT_2.equals(format) ? 2 : FORMAT_3.equals(format) ? 3 : 0;
        if (version == 0) return invalid("FORMAT", "请选择支持的工作室文件");
        JsonNode story = root.path("story");
        JsonNode scenes = story.path("scenes");
        if (!story.isObject() || story.size() != 3 || !story.path("title").isTextual()
                || !story.path("style").isTextual() || !scenes.isArray()) {
            return invalid("STORY", "主题只能包含标题、风格和场景");
        }
        if (!STYLES.contains(story.get("style").textValue())) {
            return invalid("STYLE", "不支持此主题风格");
        }
        String title = story.get("title").textValue();
        if (trim(title).isEmpty() || title.codePointCount(0, title.length()) > 96) {
            return invalid("TITLE", "标题长度应为 1 至 96 个字符");
        }
        if (scenes.isEmpty() || scenes.size() > 128) return invalid("COUNT", "需要 1 至 128 个场景");
        // A title or earlier scene can repeat a later clip's receipt without the typed prefix.
        Set<String> receipts = new HashSet<>();
        for (var scene : scenes) {
            var ref = clipRef(scene);
            if (ref != null) receipts.add(ref.receipt());
        }
        if (unsafe(title, receipts)) return invalid("TEXT", "请从标题移除音视频引用或回执、链接、脚本和私人联系方式");

        List<Issue> issues = new ArrayList<>();
        Set<UUID> ids = new HashSet<>();
        Set<String> branches = new HashSet<>();
        int fork = 0, count = 0;
        boolean hasEcho = false;
        Map<Integer, String> chapters = new HashMap<>();
        for (int i = 0; i < scenes.size(); i++) {
            JsonNode node = scenes.get(i);
            int number = i + 1;
            hasEcho |= node.has("echo");
            Issue issue = validateScene(scenes, number, ids, version, receipts);
            if (issue == null && version == 3) issue = StudioDisplay.issue(node, number, chapters, text -> unsafe(text, receipts));
            if (issue != null) {
                issues.add(issue);
                continue;
            }
            String route = node.get("route").textValue();
            if ("fork".equals(node.get("game").textValue())) {
                if (!"both".equals(route) || count >= 4) {
                    issues.add(new Issue(number, "FORK", "分支选择只能放在共同路线，最多安排四次"));
                } else if (fork != 0 && branches.size() != 2) {
                    issues.add(new Issue(number, "FORK", "请先为上一处分支的两条路线各安排至少一个专属场景"));
                } else {
                    fork = number;
                    count++;
                    branches.clear();
                }
                continue;
            }
            if (!"both".equals(route)) {
                if (fork == 0) issues.add(new Issue(number, "EARLY_ROUTE", "请先安排分支选择"));
                branches.add(route);
            }
        }
        if (fork != 0 && branches.size() != 2) {
            issues.add(new Issue(fork, "EMPTY_ROUTE", "两条分支都需要专属场景"));
        }
        if (version == 2 && !hasEcho) issues.add(new Issue(0, "FORMAT", "未使用选择回应的工作室文件请使用原格式"));
        if (!issues.isEmpty()) return new Report(false, List.copyOf(issues), List.of(), List.of(), null);
        List<Path> paths = paths(scenes, count);
        return new Report(true, List.of(), paths, suggestions(scenes, paths),
                StudioComplexity.describe(scenes, paths));
    }

    // A common scene rejoins both paths without clearing the current choice.
    // Enumerate earlier choices first, retaining original 1-based scene ordinals.
    private static List<Path> paths(JsonNode scenes, int forks) {
        List<Path> paths = new ArrayList<>();
        for (int mask = 0; mask < (1 << forks); mask++) {
            List<Integer> visited = new ArrayList<>();
            List<String> names = new ArrayList<>();
            String selected = "both";
            for (int i = 0; i < scenes.size(); i++) {
                JsonNode scene = scenes.get(i);
                String route = scene.path("route").asText();
                if ("both".equals(route) || route.equals(selected)) visited.add(i + 1);
                if ("fork".equals(scene.path("game").asText())) {
                    int bit = forks - names.size() - 1;
                    selected = (mask & (1 << bit)) == 0 ? "first" : "second";
                    names.add(selected);
                }
            }
            paths.add(new Path(names.isEmpty() ? "both" : String.join("/", names), List.copyOf(visited)));
        }
        return List.copyOf(paths);
    }

    // Run only after validation. These are editing prompts, never scores or publication gates.
    private static List<Issue> suggestions(JsonNode scenes, List<Path> paths) {
        List<Issue> advice = new ArrayList<>();
        boolean partnerNotice = false;
        for (int i = 0; i < scenes.size(); i++) {
            int number = i + 1;
            JsonNode node = scenes.get(i);
            String game = node.get("game").textValue();
            String items = node.get("items").textValue();
            String prompt = node.get("prompt").textValue();
            String hint = node.get("hint").textValue();
            String payoff = node.get("payoff").textValue();
            String a = node.get("clueA").textValue(), b = node.get("clueB").textValue();
            if (i == 0 && Set.of("请选择正确答案", "选择正确答案", "点击继续", "开始游戏", "待补充").contains(shortText(prompt))) {
                advice.add(new Issue(number, "OPENING", "开场只有操作指令或占位文字。请交代玩家是谁、为什么要做第一件事。"));
            }
            if ("fork".equals(game)) {
                int first = 0, second = 0;
                for (int j = i + 1; j < scenes.size(); j++) {
                    JsonNode stage = scenes.get(j);
                    if ("fork".equals(stage.path("game").asText())) break;
                    String route = stage.path("route").asText();
                    if ("first".equals(route)) first++;
                    if ("second".equals(route)) second++;
                }
                if (Math.abs(first - second) >= 2 && Math.max(first, second) >= 2 * Math.min(first, second)) {
                    advice.add(new Issue(number, "ROUTE_LENGTH", "两条路线各有 " + first + " 和 " + second
                            + " 个专属场景。请分别试玩计时，确认长短差异符合设计。"));
                }
            }
            if ("partners".equals(game)) {
                if (!partnerNotice) {
                    partnerNotice = true;
                    advice.add(new Issue(number, "TEAM_REQUIRED", "频道合作题需要队长和另一名队员。开局前说明分工，单人可在本机轮读。"));
                }
                if (lines(a).equals(lines(b))) {
                    advice.add(new Issue(number, "SAME_CLUES", "两位玩家拿到相同的线索。可让一人掌握位置，另一人掌握顺序，交换后再作答。"));
                }
            }
            if ("field".equals(game) && "director".equals(items) && lines(a).equals(lines(b))) {
                advice.add(new Issue(number, "SAME_DIRECTION", "人物线和物证线提示相同。可以分别引导玩家追问人物和核对实物。"));
            }
            if ("field".equals(game) && "site".equals(items)) {
                List<String> archive = lines(b);
                List<String> evidence = archive.subList(0, archive.size() - 1);
                if (evidence.stream().allMatch(line -> Set.of("档案", "虚构档案", "待补充", "待核实", "暂无",
                        "无", "见现场", "请到现场", "请现场观察", "需到现场", "以现场为准", "见上图", "见附件",
                        "进馆后查看", "请扫描现场二维码").contains(shortText(line)))) {
                    advice.add(new Issue(number, "SITE_FALLBACK", "闭场档案只有标签、占位或到场指令。请补入在室内也能独立推理的文字证据。"));
                }
                siteAdvice(advice, number, a, prompt, hint);
                String aliases = archive.getLast().split("[:：]", 2)[1];
                String inPrompt = explicitValue(prompt), inHint = explicitValue(hint);
                String inEvidence = evidence.size() == 1 ? shortText(evidence.getFirst()) : "";
                if (Arrays.stream(aliases.split("[|｜]")).map(StudioPreviewService::trim)
                        .anyMatch(answer -> answer.equalsIgnoreCase(inPrompt) || answer.equalsIgnoreCase(inHint)
                                || answer.equalsIgnoreCase(inEvidence))) {
                    advice.add(leak(number));
                }
            } else if (Set.of("quiz", "find", "partners", "order").contains(game)) {
                List<String> options = lines(items);
                boolean order = "order".equals(game);
                if (trim(hint).isEmpty() && options.size() >= (order ? 4 : 6)) {
                    advice.add(new Issue(number, "MISSING_HINT", "本场有 " + options.size()
                            + " 个选项，尚未设置提示。可以提示先找哪条证据，避免直接给出答案。"));
                }
                if ((!order && (explicitValue(prompt).equalsIgnoreCase(options.getFirst())
                        || explicitValue(hint).equalsIgnoreCase(options.getFirst())))
                        || (order && lines(hint).equals(options))) advice.add(leak(number));
            }
            if (trim(prompt).equals(trim(payoff)) || Set.of("完成", "通过", "成功", "答对了", "正确", "待补充").contains(shortText(payoff))) {
                boolean ending = paths.stream().anyMatch(path -> path.scenes().getLast() == number);
                advice.add(new Issue(number, "PAYOFF", ending
                        ? "结尾只重复任务或给出通用回应。请写出玩家的行动怎样改变了人物的处境。"
                        : "回应只重复任务或给出通用结果。请说明刚才发现了什么，下一步为什么要继续。"));
            }
        }
        return List.copyOf(advice);
    }

    // Mirror StudioSitePuzzle.allowsVisit. These are editing checks only: a name and
    // author-written instructions never prove a route is open, accessible or safe.
    private static void siteAdvice(List<Issue> advice, int scene, String place, String prompt, String hint) {
        String label = Normalizer.normalize(place, Normalizer.Form.NFKC).toLowerCase(java.util.Locale.ROOT)
                .replaceAll("[\\p{Z}\\p{Cc}\\p{Cf}]", "");
        String instructions = prompt + "\n" + hint;
        if (label.isEmpty() || mentions(label, "虚构", "仅查档", "只查档", "仅室内", "示例城", "示例地点", "示例站点",
                "虚拟地点", "待绑定", "待核实", "未核验", "占位", "测试地点",
                "fictional", "archiveonly", "archive-only", "placeholder", "examplesite")) {
            if (!(label.startsWith("虚构") || label.startsWith("仅查档"))
                    || mentions(instructions, "必须到场", "请前往现场", "仅限现场", "必须到现场")) {
                advice.add(new Issue(scene, "SITE_ARCHIVE_ONLY",
                        "此地点带有虚构、仅查档或未绑定标记。请按室内档案设计，移除要求到场的指令。"));
            }
            return;
        }
        boolean alternative = mentions(instructions, "查档", "室内档案", "改读档案", "替代证据");
        if (!mentions(instructions, "开放时间", "开放时段", "开放日", "营业时间", "全天开放")
                || !mentions(instructions, "观察点", "站在", "停稳", "安全站位", "公共区域")) {
            advice.add(new Issue(scene, "SITE_REVIEW",
                    "请实走复核开放时段和公共观察点，在题面说明从哪里看、何时改用查档。地点名称不能证明现场可用。"));
        }
        if (mentions(instructions, "爬楼", "上楼梯", "沿台阶", "登顶", "跨过门槛", "走上天桥", "必须上楼")
                && !mentions(instructions, "无障碍", "坡道", "电梯", "平路") && !alternative) {
            advice.add(new Issue(scene, "SITE_ACCESS",
                    "任务可能需要跨越高差。请核实无障碍路线，或在出发前明确可直接查档完成的方式。"));
        }
        if (mentions(instructions, "日照", "阳光下", "影子", "倒影", "日落时", "天黑后", "晴天", "雨后", "夕阳")
                && !(alternative && mentions(instructions, "看不清", "不可见", "下雨", "雨天", "天气", "光线不足"))) {
            advice.add(new Issue(scene, "SITE_WEATHER",
                    "证据可能受天气或光线影响。请写明看不清时如何转为查档，并让室内玩家独立推理同一答案。"));
        }
    }

    private static boolean mentions(String text, String... markers) {
        return Arrays.stream(markers).anyMatch(text::contains);
    }

    private static Issue leak(int scene) {
        return new Issue(scene, "ANSWER_VISIBLE", "题面、提示或档案可能直接给出了答案。请改成可供观察或推理的证据。");
    }

    private static String shortText(String value) {
        return trim(value).replaceFirst("[。！？.!?]$", "");
    }

    private static String explicitValue(String visible) {
        String text = Normalizer.normalize(shortText(visible), Normalizer.Form.NFC);
        for (String marker : List.of("答案是", "答案为", "答案：", "答案:")) {
            int start = text.indexOf(marker);
            if (start >= 0) return trim(text.substring(start + marker.length()));
        }
        return text;
    }

    // Resolve against earlier shared forks, never the current route or an author-provided array index.
    static int echoSource(JsonNode scenes, int index) {
        String source = scenes.path(index).path("echo").path("source").textValue();
        if (source == null || source.length() != 36) return -1;
        for (int i = 0; i < index; i++) {
            var scene = scenes.get(i);
            if ("fork".equals(scene.path("game").textValue()) && "both".equals(scene.path("route").textValue())
                    && source.equalsIgnoreCase(scene.path("id").textValue())) return i;
        }
        return -1;
    }

    private static boolean validEchoLine(String value, Set<String> receipts) {
        return value != null && !trim(value).isEmpty() && value.codePointCount(0, value.length()) <= 300
                && value.codePoints().noneMatch(c -> Character.isISOControl(c) || c == 0x061c
                    || c == 0x200e || c == 0x200f || c >= 0x2028 && c <= 0x202e || c >= 0x2066 && c <= 0x2069)
                && !unsafe(value, receipts) && !ECHO_LINK.matcher(Normalizer.normalize(value, Normalizer.Form.NFKC)).find();
    }

    static boolean isClip(JsonNode scene) {
        return "field".equals(scene.path("game").textValue()) && "clip".equals(scene.path("items").textValue());
    }

    static StudioClipSource.Ref clipRef(JsonNode scene) {
        if (!isClip(scene)) return null;
        String key = scene.path("clueA").asText();
        if (!key.matches(CLIP_KEY)) return null;
        var parts = key.split(":");
        try {
            return new StudioClipSource.Ref(parts[0].toUpperCase(java.util.Locale.ROOT),
                    Long.parseLong(parts[1]), Long.parseLong(parts[2]), parts[3]);
        } catch (NumberFormatException tooLarge) {
            return null;
        }
    }

    static JsonNode frozenScenes(String document) {
        try {
            JsonNode scenes = JSON.readTree(document).at("/story/scenes");
            if (scenes.isArray() && !scenes.isEmpty() && scenes.size() <= 128) return scenes;
        } catch (IOException invalid) {
            // Never return parser output or private manuscript text to the caller.
        }
        throw new com.chengyinhub.common.exception.ServiceException("冻结副本无效", 409);
    }

    static String publicPrompt(JsonNode scene) {
        String prompt = scene.path("prompt").asText();
        return isClip(scene) ? prompt + "\n" + scene.path("clueB").asText() : prompt;
    }

    private static Issue validateScene(JsonNode scenes, int number, Set<UUID> ids, int version, Set<String> receipts) {
        var node = scenes.get(number - 1);
        if (!node.isObject() || node.size() != SCENE_KEYS.size() + (version >= 2 && node.has("echo") ? 1 : 0)
                + (version == 3 ? StudioDisplay.present(node) : 0)
                || !SCENE_KEYS.stream().allMatch(key -> node.path(key).isTextual())) {
            return new Issue(number, "SCHEMA", "场景必须使用工作室的九个文本字段");
        }
        String rawId = node.get("id").textValue();
        try {
            UUID id = UUID.fromString(rawId);
            if (!id.toString().equalsIgnoreCase(rawId) || !ids.add(id)) {
                return new Issue(number, "ID", "请使用不重复的标准场景编号");
            }
        } catch (IllegalArgumentException e) {
            return new Issue(number, "ID", "场景编号必须为 UUID");
        }
        for (String key : List.of("prompt", "payoff", "items", "hint", "clueA", "clueB")) {
            String value = node.get(key).textValue();
            if (value.codePointCount(0, value.length()) > 4096) {
                return new Issue(number, "LENGTH", "单个文本字段不能超过 4096 个字符");
            }
            // A validated receipt is private structured data, never displayed as player text.
            if ("clueA".equals(key) && isClip(node)) {
                if (clipRef(node) == null) return new Issue(number, "CLIP", "请重新选择本人已审音视频");
                continue;
            }
            if (unsafe(value, receipts)) return new Issue(number, "TEXT", "请移除音视频引用或回执、链接、脚本和私人联系方式");
        }
        if (trim(node.get("prompt").textValue()).isEmpty() || trim(node.get("payoff").textValue()).isEmpty()) {
            return new Issue(number, "PASSAGE", "请填写剧情和完成后的回应");
        }
        if (!ROUTES.contains(node.get("route").textValue())) return new Issue(number, "ROUTE", "路线无效");
        String game = node.get("game").textValue();
        String items = node.get("items").textValue();
        String a = trim(node.get("clueA").textValue()), b = trim(node.get("clueB").textValue());
        int reserve = "kit".equals(game) ? switch (items) {
            case "branch", "profile" -> 301;
            case "coinFlip", "diceRoll", "random" -> 81;
            default -> 0;
        } : 0;
        if (node.has("echo")) {
            var echo = node.get("echo");
            if (!echo.isObject() || echo.size() != 3 || !"both".equals(node.get("route").textValue())
                    || "fork".equals(game) || echoSource(scenes, number - 1) < 0)
                return new Issue(number, "ECHO_SOURCE", "共同场景只能回应前面已经出现的分支选择");
            String first = echo.path("first").textValue(), second = echo.path("second").textValue();
            if (!validEchoLine(first, receipts) || !validEchoLine(second, receipts) || Normalizer.normalize(trim(first), Normalizer.Form.NFC)
                    .equals(Normalizer.normalize(trim(second), Normalizer.Form.NFC)))
                return new Issue(number, "ECHO_TEXT", "请写两段不同的单行回应，每段最多 300 字，移除音视频引用或回执、链接和私人联系方式");
            reserve += 1 + Math.max(first.codePointCount(0, first.length()), second.codePointCount(0, second.length()));
        }
        String payoff = node.get("payoff").textValue();
        if (payoff.codePointCount(0, payoff.length()) + reserve > 4096)
            return new Issue(number, "LENGTH", "请为选择带来的后果预留回应字数");
        return switch (game) {
            case "shake" -> null;
            case "kit" -> {
                String issue = StudioKitRules.issue(items, node.path("clueA").asText(), node.path("clueB").asText());
                if (issue != null) yield new Issue(number, "KIT", issue);
                yield null;
            }
            case "scratch" -> trim(items).isEmpty() ? new Issue(number, "SCRATCH", "请填写刮开的内容") : null;
            case "field" -> {
                if (!StudioCapability.supports("field." + items)) yield new Issue(number, "FIELD", "不支持此场景互动");
                if ("clip".equals(items)) {
                    String prompt = publicPrompt(node);
                    if (b.isEmpty() || prompt.codePointCount(0, prompt.length()) > 4096 || unsafe(prompt))
                        yield new Issue(number, "CLIP", "请写出可独立完成的文字线索，连同剧情不超过 4096 字");
                }
                if ("director".equals(items) && (a.isEmpty() || b.isEmpty())) {
                    yield new Issue(number, "DIRECTOR", "请填写人物线和物证线提示");
                }
                if ("site".equals(items) && !site(a, b)) {
                    yield new Issue(number, "SITE", "请填单行地标、闭场档案和末行答案");
                }
                yield null;
            }
            case "quiz", "find", "order", "fork", "partners" -> {
                if ("partners".equals(game) && (a.isEmpty() || b.isEmpty())) {
                    yield new Issue(number, "PARTNERS", "两位玩家各需要一份线索");
                }
                List<String> choices = lines(items);
                int max = "fork".equals(game) ? 2 : 8;
                if (choices.size() < 2 || choices.size() > max || new HashSet<>(choices).size() != choices.size()) {
                    yield new Issue(number, "CHOICES", "fork".equals(game) ? "请写两个不同选项" : "请写 2 至 8 个不同选项");
                }
                yield null;
            }
            default -> new Issue(number, "GAME", "不支持此互动类型");
        };
    }

    private static boolean site(String place, String archive) {
        if (place.isEmpty() || place.split("\\R").length != 1) return false;
        List<String> lines = lines(archive);
        if (lines.size() < 2 || lines.subList(0, lines.size() - 1).stream().anyMatch(s -> s.startsWith("答案"))) {
            return false;
        }
        String[] key = lines.getLast().split("[:：]", 2);
        return key.length == 2 && "答案".equals(trim(key[0]))
                && Arrays.stream(key[1].split("[|｜]", -1)).noneMatch(s -> trim(s).isEmpty());
    }

    static List<String> lines(String text) {
        return Arrays.stream(text.split("\\R")).map(StudioPreviewService::trim).filter(s -> !s.isEmpty())
                .map(s -> Normalizer.normalize(s, Normalizer.Form.NFC)).toList();
    }

    static String trim(String text) {
        return text.replace('\u00A0', ' ').replace('\u2007', ' ').replace('\u202F', ' ').replace('\u0085', '\n').strip();
    }

    static boolean unsafe(String text) {
        return unsafe(text, Set.of());
    }

    static boolean unsafe(String text, Set<String> receipts) {
        if (text.codePoints().anyMatch(c -> c == 0 || Character.getType(c) == Character.SURROGATE)) return true;
        String normalized = Normalizer.normalize(text, Normalizer.Form.NFKC);
        return ACTIVE.matcher(normalized).find() || PRIVATE.matcher(normalized).find()
                || containsClip(normalized, receipts) || !normalized.equals(text) && containsClip(text, receipts);
    }

    private static boolean containsClip(String text, Set<String> receipts) {
        if (text.length() < 64) return false;
        if (CLIP_REFERENCE.matcher(text).find()) return true;
        if (receipts.isEmpty()) return false;
        String lower = text.toLowerCase(java.util.Locale.ROOT);
        return receipts.stream().anyMatch(lower::contains);
    }

    private static Report invalid(String code, String message) {
        return new Report(false, List.of(new Issue(0, code, message)), List.of(), List.of(), null);
    }
}
