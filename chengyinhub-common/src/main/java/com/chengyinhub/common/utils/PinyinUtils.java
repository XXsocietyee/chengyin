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
        return convert(text, true);
    }

    /** useCache=false 给批量建索引用:几千个主题名一次过,不该把地图那份有界缓存冲掉。 */
    private static String[] convert(String text, boolean useCache) {
        if (text == null) {
            return new String[] { "", "" };
        }
        String key = text.trim();
        if (key.isEmpty()) {
            return new String[] { "", "" };
        }
        if (useCache) {
            synchronized (CACHE) {
                String[] hit = CACHE.get(key);
                if (hit != null) {
                    return hit;
                }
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
        if (useCache) {
            synchronized (CACHE) {
                CACHE.put(key, result);
            }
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
            "重庆", new String[] { "chongqing", "cq" },
            "长沙", new String[] { "changsha", "cs" },
            "长春", new String[] { "changchun", "cc" },
            "厦门", new String[] { "xiamen", "xm" },
            "成都", new String[] { "chengdu", "cd" });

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
     * 搜索用的两路键:{全拼, 首字母},都是小写 a-z0-9。与 toPinyin/toInitials 的区别只有一处:
     * {@link #SEARCH_PHRASE_READINGS} 里的多音字地名按正确读音出。不走地图那份缓存。
     */
    public static String[] toSearchKeys(String text) {
        if (text == null || text.isEmpty()) {
            return new String[] { "", "" };
        }
        StringBuilder full = new StringBuilder(text.length() * 4);
        StringBuilder initials = new StringBuilder(text.length());
        int from = 0;
        while (from < text.length()) {
            int at = -1;
            String phrase = null;
            for (String candidate : SEARCH_PHRASE_READINGS.keySet()) {
                int found = text.indexOf(candidate, from);
                if (found >= 0 && (at < 0 || found < at)) {
                    at = found;
                    phrase = candidate;
                }
            }
            String[] plain = convert(at < 0 ? text.substring(from) : text.substring(from, at), false);
            full.append(plain[0]);
            initials.append(plain[1]);
            if (at < 0) {
                break;
            }
            String[] fixed = SEARCH_PHRASE_READINGS.get(phrase);
            full.append(fixed[0]);
            initials.append(fixed[1]);
            from = at + phrase.length();
        }
        return new String[] { full.toString(), initials.toString() };
    }

    /** 英文名的比较键:小写、只留 a-z0-9(「Hong Kong」→ hongkong),与 {@link #latinQuery} 同口径。 */
    public static String latinKey(String text) {
        return text == null ? "" : keepAlnum(text.toLowerCase(java.util.Locale.ROOT));
    }

    /**
     * 一个规范化后的拉丁查询是否命中某个名字。
     *
     * <ul>
     *   <li>一个字母:只看首字母串的开头(「s」命中「上海 sh」,不命中「青岛 qd」里的任何位置)。</li>
     *   <li>两个及以上:首字母串以它开头,或全拼包含它,或英文名(latinKey)包含它。</li>
     * </ul>
     *
     * @param query    {@link #latinQuery} 的结果
     * @param full     全拼
     * @param initials 首字母
     * @param english  英文名的 {@link #latinKey},没有就传 null / ""
     */
    public static boolean matchesLatin(String query, String full, String initials, String english) {
        if (query == null || query.isEmpty()) {
            return false;
        }
        if (initials != null && initials.startsWith(query)) {
            return true;
        }
        if (query.length() == 1) {
            return false;
        }
        return (full != null && full.contains(query))
                || (english != null && !english.isEmpty() && english.contains(query));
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
