package com.chengyinhub.business.dicerun.regress;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** MySQL 有、H2 没有的几个函数。只补老主题走得到的。 */
public final class H2Functions {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern STEP = Pattern.compile("\\.\"([^\"]+)\"|\\.([\\w-]+)|\\[(\\d+)]");

    private H2Functions() { }

    static void register(Statement st) throws SQLException {
        String me = H2Functions.class.getName();
        for (String f : new String[]{"JSON_EXTRACT:extract", "JSON_UNQUOTE:unquote", "JSON_VALID:valid", "FIND_IN_SET:findInSet",
                "JSON_LENGTH:length", "DATE_FORMAT:dateFormat", "SHA2:sha2"}) {
            String[] p = f.split(":");
            st.execute("CREATE ALIAS IF NOT EXISTS " + p[0] + " DETERMINISTIC FOR \"" + me + "." + p[1] + "\"");
        }
    }

    private static final Pattern SHIFT = Pattern.compile("(?i)\\bdate_(add|sub)\\s*\\(\\s*((?:[^,()]|\\([^()]*\\))+),\\s*interval\\s+((?:[^()]|\\([^()]*\\))+?)\\s+(second|minute|hour|day|month|year)\\s*\\)");

    private static final Pattern JOIN = Pattern.compile("(?is)^\\s*update\\s+(\\w+)\\s+(\\w+)\\s+(?:inner\\s+)?join\\s+(\\w+)\\s+(\\w+)\\s+on\\s+(.+?)\\s+set\\s+(.+?)\\s+where\\s+(.+)$");

    static String rewrite(String sql) {
        Matcher m = SHIFT.matcher(sql);
        sql = m.replaceAll(r -> Matcher.quoteReplacement("DATEADD(" + r.group(4) + "," + (r.group(1).equalsIgnoreCase("sub") ? "-" : "") + "(" + r.group(3) + ")," + r.group(2) + ")"));
        sql = JOIN.matcher(sql).replaceAll(r -> Matcher.quoteReplacement("update " + r.group(1) + " " + r.group(2) + " set " + r.group(6).replaceAll("(^|,)(\\s*)" + r.group(2) + "\\.", "$1$2")
                + " where " + r.group(7) + " and exists (select 1 from " + r.group(3) + " " + r.group(4) + " where " + r.group(5) + ")"));
        sql = sql.replaceAll("(\\w+) \\| \\?", "BITOR($1, CAST(? AS INT))").replaceAll("(\\w+) & \\?", "BITAND($1, CAST(? AS INT))");
        sql = sql.replaceAll("(?i)\\bif\\s*\\(", "CASEWHEN(");
        sql = sql.replace("<=>", " IS NOT DISTINCT FROM ");
        return sql.replaceAll("(?i)IFNULL\\(MAX\\(update_time\\), ''\\)", "IFNULL(CAST(MAX(update_time) AS VARCHAR), '')");
    }

    public static String extract(String json, String path) {
        if (json == null) return null;
        try {
            JsonNode at = JSON.readTree(json);
            Matcher m = STEP.matcher(path.substring(1));
            while (m.find()) {
                at = m.group(3) != null ? at.path(Integer.parseInt(m.group(3))) : at.path(m.group(1) != null ? m.group(1) : m.group(2));
            }
            return at.isMissingNode() ? null : at.toString();
        } catch (Exception bad) { return null; }
    }

    public static String unquote(String json) {
        if (json == null || !json.startsWith("\"")) return json;
        try { return JSON.readTree(json).asText(); } catch (Exception bad) { return json; }
    }

    public static Integer valid(String json) {
        if (json == null) return null;
        try { JSON.readTree(json); return 1; } catch (Exception bad) { return 0; }
    }

    public static Integer length(String json) {
        if (json == null) return null;
        try { return JSON.readTree(json).size(); } catch (Exception bad) { return null; }
    }

    public static String dateFormat(java.sql.Timestamp at, String format) {
        if (at == null) return null;
        String java = format.replace("%Y", "yyyy").replace("%m", "MM").replace("%d", "dd").replace("%H", "HH").replace("%i", "mm")
                .replace("%s", "ss").replace("%S", "ss").replace("%T", "HH:mm:ss");
        if (java.contains("%")) throw new IllegalArgumentException("还没认的日期格式:" + format);
        return new java.text.SimpleDateFormat(java).format(at);
    }

    public static String sha2(String text, Integer bits) throws Exception {
        return text == null ? null : java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-" + bits).digest(text.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }

    public static Integer findInSet(String one, String all) {
        if (one == null || all == null) return null;
        String[] list = all.split(",");
        for (int i = 0; i < list.length; i++) if (list[i].equals(one)) return i + 1;
        return 0;
    }
}
