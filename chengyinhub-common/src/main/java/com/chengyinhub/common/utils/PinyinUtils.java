package com.chengyinhub.common.utils;

import java.util.LinkedHashMap;
import java.util.Map;

import net.sourceforge.pinyin4j.PinyinHelper;
import net.sourceforge.pinyin4j.format.HanyuPinyinCaseType;
import net.sourceforge.pinyin4j.format.HanyuPinyinOutputFormat;
import net.sourceforge.pinyin4j.format.HanyuPinyinToneType;
import net.sourceforge.pinyin4j.format.HanyuPinyinVCharType;

/**
 * 汉字转拼音 —— 地图上敲字母搜地址;QA-223 起也给主题/城市列表的拉丁字母搜索用(见文件后半)。
 *
 * 两个输出:
 *   全拼   xuhuibinjiang
 *   首字母 xhbj
 * 都是小写、只留 a-z0-9,标点空格一律丢掉 —— 用户不会连标点一起敲。
 *
 * 【多音字取第一个读音】「重庆」会出 zhongqing 而不是 chongqing。
 * 这是有意的:地名多音字要判对得有词库,而搜索只需要「敲得出来」,不需要念得对。
 * 首字母那一路不受影响(zh 和 ch 首字母都不是同一个… 实际上会,所以全拼那一路才是兜底)——
 * 两路同时匹配,一路错另一路还在。
 *
 * 【为什么在后端做】前端做要把一整本字典塞进小程序主包,而主包资源棘轮只准降。
 */
public class PinyinUtils {

    /** 有界缓存:地名在一次次 nearby 请求里高度重复,算一次就够。超出按插入序淘汰最老的。 */
    private static final int CACHE_MAX = 2000;

    private static final Map<String, String[]> CACHE =
            new LinkedHashMap<String, String[]>(256, 0.75f, true) {
                private static final long serialVersionUID = 1L;
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, String[]> eldest) {
                    return size() > CACHE_MAX;
                }
            };

    private static final HanyuPinyinOutputFormat FORMAT = new HanyuPinyinOutputFormat();

    static {
        FORMAT.setCaseType(HanyuPinyinCaseType.LOWERCASE);
        FORMAT.setToneType(HanyuPinyinToneType.WITHOUT_TONE);
        // WITH_V:「绿」出 lv 而不是 lu:。冒号会被下面的过滤丢掉,那样 lu 和「路」撞车。
        FORMAT.setVCharType(HanyuPinyinVCharType.WITH_V);
    }

    private PinyinUtils() {
    }

    /** 全拼,如「徐汇滨江」→ xuhuibinjiang。取不到读音的字直接跳过。 */
    public static String toPinyin(String text) {
        return convert(text)[0];
    }

    /** 首字母,如「徐汇滨江」→ xhbj。 */
    public static String toInitials(String text) {
        return convert(text)[1];
    }

    /** 一次算两路并缓存 —— 调用方总是两个都要,分两次算等于把字典查两遍。 */
    private static String[] convert(String text) {
        if (text == null) {
            return new String[] { "", "" };
        }
        String key = text.trim();
        if (key.isEmpty()) {
            return new String[] { "", "" };
        }
        synchronized (CACHE) {
            String[] hit = CACHE.get(key);
            if (hit != null) {
                return hit;
            }
        }
        StringBuilder full = new StringBuilder(key.length() * 4);
        StringBuilder initials = new StringBuilder(key.length());
        for (int i = 0; i < key.length(); i++) {
            char c = key.charAt(i);
            String[] readings = null;
            try {
                readings = PinyinHelper.toHanyuPinyinStringArray(c, FORMAT);
            } catch (Exception e) {
                // 只有格式非法才会抛,这里格式是常量;真抛了也不该让整个地址搜不出来
                readings = null;
            }
            if (readings != null && readings.length > 0 && readings[0] != null && !readings[0].isEmpty()) {
                String py = keepAlnum(readings[0]);
                if (!py.isEmpty()) {
                    full.append(py);
                    initials.append(py.charAt(0));
                }
            } else if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) {
                // 已经是拉丁字母/数字的原样留下:「B1 出口」这种搜得到
                full.append(c);
                initials.append(c);
            } else if (c >= 'A' && c <= 'Z') {
                char lower = Character.toLowerCase(c);
                full.append(lower);
                initials.append(lower);
            }
            // 其余(标点、空格、生僻符号)整个丢掉:用户不会连标点一起敲
        }
        String[] result = new String[] { full.toString(), initials.toString() };
        synchronized (CACHE) {
            CACHE.put(key, result);
        }
        return result;
    }

    // ---------------------------------------------------------------------
    // QA-223 拉丁字母搜中文名:「shanghai」「sh」「Shanghai」都要找得到「上海」。
    // 地图那两路(toPinyin / toInitials)保持原样;下面这组只给搜索用。
    // ---------------------------------------------------------------------

    /** 拉丁关键词最长字符数,与列表接口 keyword / city_keyword 的 50 一致。 */
    public static final int MAX_LATIN_QUERY = 50;

    /**
     * 多音字地名的正确读音。pinyin4j 取第一个读音会出 zhongqing / zhangsha / shamen / chengdou,
     * 用户敲 chongqing / changsha / xiamen / chengdu 就搜不到。只收实测读错的城市名;
     * 词出现在更长的名字里(「重庆夜游」)同样按这里读。
     */
    private static final Map<String, String[]> SEARCH_PHRASE_READINGS = Map.of(
            "重庆", new String[] { "chong qing", "cq" },
            "长沙", new String[] { "chang sha", "cs" },
            "长春", new String[] { "chang chun", "cc" },
            "厦门", new String[] { "xia men", "xm" },
            "成都", new String[] { "cheng du", "cd" });

    /**
     * 用户输入是不是「拉丁字母关键词」;是就返回规范化后的查询串(小写、只留 a-z0-9),否则 null。
     *
     * <p>只接受 ASCII 字母、数字、空格、撇号(' ’)和连字符,且至少一个字母、不超过 {@link #MAX_LATIN_QUERY}。
     * 「xi'an」「xi an」「Xi-An」都规范成 xian。含汉字、%、_、\ 或别的符号 ⇒ null,调用方只走原来的中文匹配,
     * 所以中文关键词的行为一点不变;用户输入也从不拿去拼正则。
     */
    public static String latinQuery(String raw) {
        if (raw == null) {
            return null;
        }
        String s = raw.trim();
        if (s.isEmpty() || s.length() > MAX_LATIN_QUERY) {
            return null;
        }
        StringBuilder sb = new StringBuilder(s.length());
        boolean letter = false;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c >= 'a' && c <= 'z') {
                sb.append(c);
                letter = true;
            } else if (c >= 'A' && c <= 'Z') {
                sb.append(Character.toLowerCase(c));
                letter = true;
            } else if (c >= '0' && c <= '9') {
                sb.append(c);
            } else if (c != ' ' && c != '\'' && c != (char) 0x2019 && c != '-') {
                return null;
            }
        }
        return letter ? sb.toString() : null;
    }

    /**
     * 搜索用的两路键:{按音节空格分隔的全拼, 首字母},如「上海外滩」→ {"shang hai wai tan", "shwt"}。
     * 与 toPinyin/toInitials 的区别:保留音节边界(给 {@link #matchesLatin} 用),
     * {@link #SEARCH_PHRASE_READINGS} 里的多音字地名按正确读音出,且不走地图那份缓存。
     * 名字里本来就有的拉丁字母/数字串(「B1」)算一个音节。
     */
    public static String[] toSearchKeys(String text) {
        StringBuilder spaced = new StringBuilder();
        StringBuilder initials = new StringBuilder();
        if (text == null) {
            return new String[] { "", "" };
        }
        StringBuilder run = new StringBuilder();
        int i = 0;
        while (i < text.length()) {
            String phrase = null;
            for (String candidate : SEARCH_PHRASE_READINGS.keySet()) {
                if (text.startsWith(candidate, i)) {
                    phrase = candidate;
                    break;
                }
            }
            if (phrase != null) {
                flushRun(run, spaced, initials);
                for (String syllable : SEARCH_PHRASE_READINGS.get(phrase)[0].split(" ")) {
                    appendSyllable(syllable, spaced, initials);
                }
                i += phrase.length();
                continue;
            }
            char c = text.charAt(i++);
            if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')) {
                run.append(Character.toLowerCase(c));
                continue;
            }
            flushRun(run, spaced, initials);
            String[] readings = null;
            try {
                readings = PinyinHelper.toHanyuPinyinStringArray(c, FORMAT);
            } catch (Exception e) {
                readings = null;
            }
            if (readings != null && readings.length > 0 && readings[0] != null) {
                appendSyllable(keepAlnum(readings[0]), spaced, initials);
            }
        }
        flushRun(run, spaced, initials);
        return new String[] { spaced.toString(), initials.toString() };
    }

    private static void flushRun(StringBuilder run, StringBuilder spaced, StringBuilder initials) {
        if (run.length() > 0) {
            appendSyllable(run.toString(), spaced, initials);
            run.setLength(0);
        }
    }

    private static void appendSyllable(String syllable, StringBuilder spaced, StringBuilder initials) {
        if (syllable.isEmpty()) {
            return;
        }
        if (spaced.length() > 0) {
            spaced.append(' ');
        }
        spaced.append(syllable);
        initials.append(syllable.charAt(0));
    }

    /** 英文名的比较键:小写、按词空格分隔、只留 a-z0-9(「Night Walk, Bund」→ "night walk bund")。 */
    public static String latinWords(String text) {
        if (text == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder(text.length());
        boolean gap = false;
        for (int i = 0; i < text.length(); i++) {
            char c = Character.toLowerCase(text.charAt(i));
            if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) {
                if (gap && sb.length() > 0) {
                    sb.append(' ');
                }
                sb.append(c);
                gap = false;
            } else {
                gap = true;
            }
        }
        return sb.toString();
    }

    /**
     * 一个规范化后的拉丁查询({@link #latinQuery})是否命中某个名字。
     *
     * <ul>
     *   <li>一个字母:只看首字母串的开头(「s」命中「上海 sh」,不命中「重庆 cq」里的 q)。</li>
     *   <li>两个及以上:首字母串以它开头;或全拼从名字开头匹配(边打边搜,「shang」命中上海);
     *       或从名字中间某个音节开头匹配且至少盖住这个完整音节(「waitan」「wai」命中上海外滩,「sh」「wa」不命中
     *       重庆山城、上海外滩 —— 否则两个字母会扫出所有带「山/沙/市」的名字);
     *       或英文名从任意一个词开头匹配(「bund」「night walk」)。查询里没有空格,跨音节/跨词连着比。</li>
     * </ul>
     *
     * @param query    {@link #latinQuery} 的结果
     * @param pinyin   {@link #toSearchKeys} 的第 0 项(空格分隔的音节)
     * @param initials {@link #toSearchKeys} 的第 1 项
     * @param english  英文名的 {@link #latinWords},没有就传 null / ""
     */
    public static boolean matchesLatin(String query, String pinyin, String initials, String english) {
        if (query == null || query.isEmpty()) {
            return false;
        }
        if (initials != null && initials.startsWith(query)) {
            return true;
        }
        if (query.length() == 1) {
            return false;
        }
        return matchesFromSegmentStart(query, pinyin, true) || matchesFromSegmentStart(query, english, false);
    }

    /**
     * query 能否从 spaced 某个段(音节/词)的开头起、跳过段间空格连续比上。
     * wholeSegmentInside=true 时,除第一段外的起点要求至少盖住起点那一整段。
     */
    private static boolean matchesFromSegmentStart(String query, String spaced, boolean wholeSegmentInside) {
        if (spaced == null || spaced.isEmpty()) {
            return false;
        }
        for (int start = 0; start < spaced.length(); start++) {
            if (start > 0 && spaced.charAt(start - 1) != ' ') {
                continue;
            }
            int i = start;
            int k = 0;
            boolean leftFirstSegment = false;
            while (k < query.length() && i < spaced.length()) {
                char c = spaced.charAt(i);
                if (c == ' ') {
                    leftFirstSegment = true;
                    i++;
                    continue;
                }
                if (c != query.charAt(k)) {
                    break;
                }
                i++;
                k++;
            }
            if (k < query.length()) {
                continue;
            }
            if (start == 0 || !wholeSegmentInside || leftFirstSegment
                    || i == spaced.length() || spaced.charAt(i) == ' ') {
                return true;
            }
        }
        return false;
    }

    /**
     * LIKE 通配符转义,配合 SQL 里的 {@code escape '\\'}:用户输入的 %、_、\ 按字面匹配。
     * 供 Mapper XML 用 {@code <bind>} 调用;null 原样返回。
     */
    public static String escapeLike(String value) {
        if (value == null) {
            return null;
        }
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    /** pinyin4j 在 WITH_V 下仍可能带出别的符号,统一只留 a-z0-9。 */
    private static String keepAlnum(String raw) {
        StringBuilder sb = new StringBuilder(raw.length());
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) {
                sb.append(c);
            }
        }
        return sb.toString();
    }
}
