package com.chengyinhub.common.utils;

import java.util.regex.Pattern;

/**
 * 「这句话能不能给用户看」的唯一判据(终审 §12.3-3 P0 错误映射层)。
 *
 * <p>业务方以异常抛出的中文短句保留;技术泄漏标记(类名/包路径/堆栈/文件引用/SQL/请求路径/凭据)
 * 一律换成调用方给的稳定兜底文案。
 *
 * <p><b>为什么抽到 common</b>:原来它只长在 {@code GlobalExceptionHandler} 里(private),
 * 于是自己 try/catch 的控制器要么把消息原样吐出去(泄漏),要么一律压成通用句(不可诊断)——
 * {@code ApiTopicController.createTopic} 选了后者,把四种不同原因压成同一句
 * 「主题发布失败,请稍后重试」,其中两条服务端本来就有明确业务文案。两处共用一份判据,
 * 改口径只改这一处。
 */
public final class UserSafeMessage {

    /** 未预期的系统异常返回给用户的稳定文案。 */
    public static final String GENERIC = "系统繁忙，请稍后重试";

    /** 技术泄漏标记:匹配 Java 类名/包路径/堆栈/文件引用/SQL/请求路径等内部细节,命中即掩码。 */
    private static final Pattern TECHNICAL_LEAK_PATTERN = Pattern.compile(
            "(?i)(java\\.lang\\.|java\\.sql\\.|com\\.chengyinhub\\.|class [a-z]\\w*\\.|"
            + "\\b(?:NullPointerException|ClassCastException|SQLException|SQLSyntaxErrorException|IllegalArgumentException|IllegalStateException|RuntimeException|Exception)\\b|"
            + "bad SQL grammar|nested exception|Error querying database|Cannot get a connection|"
            + "cannot be cast to|\\.java:\\d+|\\bat \\w+\\.\\w+\\b|/api/|Request processing failed|"
            + "(?:authorization\\s*:\\s*)?bearer\\s+[a-z0-9._~+/=-]{8,}|"
            + "(?:token|password|passwd|secret|api[_-]?key|access[_-]?key|private[_-]?key)\\s*[:=]\\s*\\S+|"
            + "(?:openid|unionid|cookie|session(?:id)?|sid)\\s*[:=]\\s*\\S+)");

    /** r17 L23 / c7-P2-2:常见基础设施英文报错(Redis/连接/超时/解析)也算泄漏,原黑名单放过了它们。 */
    private static final Pattern INFRA_LEAK_PATTERN = Pattern.compile(
            "(?i)(\\bredis\\b|\\bmysql\\b|\\bjdbc\\b|unable to connect|connection (?:refused|reset|timed out)|"
            + "timed out|no value present|cannot parse|required request body|broken pipe|"
            + "could not (?:open|acquire|execute)|failed to (?:obtain|connect|execute))");

    private static final Pattern MACHINE_CODE = Pattern.compile("^[A-Z][A-Z0-9_]{2,63}$");

    private UserSafeMessage() {
    }

    /**
     * r17 L23 / c7-P2-2:给玩家看的「未预期异常」口径改成白名单 —— 只放行含中文的句子和全大写机器码
     * (客户端按码分支,如 {@code ORDER_NOT_FOUND});其余英文/混杂文本一律换成兜底文案。
     * 用在全局未知异常处理和玩法写接口;业务 {@code ServiceException} 仍走 {@link #of(String)}。
     */
    public static String forPlayer(String raw) {
        return forPlayer(raw, GENERIC);
    }

    public static String forPlayer(String raw, String fallback) {
        String safe = of(raw, fallback);
        if (safe.equals(fallback)) return fallback;
        if (MACHINE_CODE.matcher(safe).matches()) return safe;
        return hasCjk(safe) ? safe : fallback;
    }

    private static boolean hasCjk(String text) {
        return text.codePoints().anyMatch(cp -> Character.UnicodeScript.of(cp) == Character.UnicodeScript.HAN);
    }

    /** 掩码后仍可展示则返回原句,否则返回 {@link #GENERIC}。 */
    public static String of(String raw) {
        return of(raw, GENERIC);
    }

    /** 同上,但不可展示时用调用方自己的兜底文案(例如「主题发布失败,请稍后重试」)。 */
    public static String of(String raw, String fallback) {
        if (raw == null || raw.trim().isEmpty()) {
            return fallback;
        }
        String msg = raw.trim();
        // 超长消息基本都是堆栈/SQL 片段,直接收敛
        if (msg.length() > 120) {
            return fallback;
        }
        if (TECHNICAL_LEAK_PATTERN.matcher(msg).find() || INFRA_LEAK_PATTERN.matcher(msg).find()) {
            return fallback;
        }
        return msg;
    }
}
