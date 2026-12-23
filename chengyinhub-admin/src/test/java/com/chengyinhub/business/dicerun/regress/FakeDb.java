package com.chengyinhub.business.dicerun.regress;

import com.fasterxml.jackson.databind.node.ArrayNode;
import java.io.IOException;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import javax.sql.DataSource;
import org.h2.jdbcx.JdbcDataSource;

/**
 * 假数据库:内存 H2,表照仓库里的建表和改表脚本建。产品的 Mapper、XML、MyBatis、事务都是真的,
 * 这里只在 JDBC 那一层记下每一条真的发出去的语句和参数 —— 所以事务里被会话缓存挡掉的那一次不算。
 */
final class FakeDb {

    private static final Pattern CREATE = Pattern.compile("CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?`?(\\w+)`?\\s*\\(", Pattern.CASE_INSENSITIVE);
    private static final Pattern ALTER = Pattern.compile("ALTER\\s+TABLE\\s+`?(\\w+)`?\\s", Pattern.CASE_INSENSITIVE);
    private static final Pattern COLUMN = Pattern.compile("^`?(\\w+)`?\\s+(bigint|int|integer|tinyint|smallint|mediumint|decimal|numeric|double|float|datetime|timestamp|date|time|year|varchar|char|text|tinytext|mediumtext|longtext|json|blob|longblob|mediumblob|varbinary|binary|enum|bit|boolean)\\b(?:\\s*\\(([^)]*)\\))?(.*)$",
            Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    private static final Pattern DEFAULT = Pattern.compile("DEFAULT\\s+('(?:[^']|'')*'|-?[0-9][0-9.]*)", Pattern.CASE_INSENSITIVE);
    private static final Pattern VIEW = Pattern.compile("VIEW `(\\w+)` AS (select .*?) \\*/;", Pattern.DOTALL);
    private static final Pattern DAY = Pattern.compile("20\\d{6}");
    private static final Pattern NOW = Pattern.compile("\\b(?:now|sysdate|current_timestamp)\\s*\\(\\s*\\d?\\s*\\)|\\bcurrent_timestamp\\b", Pattern.CASE_INSENSITIVE);

    private final DataSource raw;
    private final List<String> calls = new ArrayList<>();
    /** 这一句是哪个 Mapper 方法发的,由 {@link Stage} 里的拦截器填。 */
    static final ThreadLocal<String> FROM = new ThreadLocal<>();
    private boolean counting;
    private DataSource open;
    final List<String> views = new ArrayList<>();
    private final List<String> tables;

    private static FakeDb only;

    /** 建几百张表要一会儿:一个进程只建一次,每次用之前清空。 */
    static synchronized FakeDb empty(Path repo) throws Exception {
        if (only == null) only = new FakeDb("regress", repo);
        only.counting(false);
        only.clear();
        return only;
    }

    private FakeDb(String name, Path repo) throws Exception {
        JdbcDataSource h2 = new JdbcDataSource();
        h2.setURL("jdbc:h2:mem:" + name + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;CASE_INSENSITIVE_IDENTIFIERS=TRUE;DB_CLOSE_DELAY=-1;TIME ZONE=Asia/Shanghai"
                + ";NON_KEYWORDS=VALUE,USER,KEY,DAY,YEAR,MONTH,HOUR,MINUTE,SECOND,INTERVAL,END,ROW,LEFT,RIGHT,CHECK");
        raw = h2;
        Map<String, Map<String, String>> schema = schema(repo);
        try (Connection c = raw.getConnection(); Statement st = c.createStatement()) {
            for (Map.Entry<String, Map<String, String>> t : schema.entrySet()) {
                st.execute("CREATE TABLE `" + t.getKey() + "` (" + String.join(",", t.getValue().values()) + ")");
            }
            H2Functions.register(st);
            // 底稿里的视图照建;H2 建不出来的跳过,真查到它时会当场报「假库不认这一句」。
            Matcher view = VIEW.matcher(new String(Files.readAllBytes(repo.resolve("sql/base_schema_20260818.sql")), StandardCharsets.UTF_8));
            while (view.find()) {
                try { st.execute("CREATE VIEW `" + view.group(1) + "` AS " + dialect(view.group(2))); } catch (SQLException skipped) { views.add(view.group(1) + ":" + skipped.getMessage()); }
            }
        }
        tables = new ArrayList<>(schema.keySet());
    }

    /** 走 JDBC 代理的数据源。 */
    synchronized DataSource open() { return open == null ? open = wrap(DataSource.class, raw, null) : open; }

    void clear() throws SQLException {
        try (Connection c = raw.getConnection(); Statement st = c.createStatement()) {
            for (String t : tables) st.addBatch("TRUNCATE TABLE `" + t + "` RESTART IDENTITY");
            st.executeBatch();
        }
        calls.clear();
    }

    void run(String sql, Object... args) throws SQLException {
        try (Connection c = raw.getConnection(); PreparedStatement p = c.prepareStatement(sql)) {
            for (int i = 0; i < args.length; i++) p.setObject(i + 1, args[i]);
            p.execute();
        }
    }

    List<Map<String, Object>> rows(String sql, Object... args) throws SQLException {
        try (Connection c = raw.getConnection(); PreparedStatement p = c.prepareStatement(sql)) {
            for (int i = 0; i < args.length; i++) p.setObject(i + 1, args[i]);
            List<Map<String, Object>> out = new ArrayList<>();
            try (ResultSet r = p.executeQuery()) {
                while (r.next()) {
                    Map<String, Object> row = new LinkedHashMap<>();
                    for (int i = 1; i <= r.getMetaData().getColumnCount(); i++) row.put(r.getMetaData().getColumnLabel(i), r.getString(i));
                    out.add(row);
                }
            }
            return out;
        }
    }

    void insert(String table, Map<String, ?> values) throws SQLException {
        run("INSERT INTO `" + table + "` (`" + String.join("`,`", values.keySet()) + "`) VALUES ("
                + String.join(",", values.keySet().stream().map(k -> "?").toList()) + ")", values.values().toArray());
    }

    void counting(boolean yes) { counting = yes; }

    List<String> take() { List<String> all = new ArrayList<>(calls); calls.clear(); return all; }

    // ---------- JDBC 代理 ----------
    @SuppressWarnings("unchecked")
    private <T> T wrap(Class<T> face, Object target, String sql) {
        Map<Integer, Object> args = new TreeMap<>();
        return (T) Proxy.newProxyInstance(FakeDb.class.getClassLoader(), new Class<?>[]{face}, (proxy, m, a) -> {
            String name = m.getName();
            try {
                if (name.startsWith("execute") && target instanceof Statement && counting) {
                    String text = sql != null ? sql : String.valueOf(a[0]);
                    String from = FROM.get();
                    ArrayNode line = OldTheme.JSON.createArrayNode().add(from == null ? text.replaceAll("\\s+", " ").trim() : from);
                    for (Object arg : args.values()) line.add(String.valueOf(arg));
                    calls.add(line.toString());
                }
                if (name.startsWith("set") && a != null && a.length >= 2 && a[0] instanceof Integer && target instanceof PreparedStatement) {
                    args.put((Integer) a[0], "setNull".equals(name) ? "null" : text(a[1]));
                }
                if (name.startsWith("prepare") && a != null && a[0] instanceof String s) {
                    String mine = dialect(s);
                    a[0] = mine;
                    return wrap(PreparedStatement.class, m.invoke(target, a), s);
                }
                Object back = m.invoke(target, a);
                if (back instanceof Connection) return wrap(Connection.class, back, null);
                if ("createStatement".equals(name)) return wrap(Statement.class, back, null);
                return back;
            } catch (InvocationTargetException e) {
                Throwable cause = e.getCause();
                if (cause instanceof SQLException && name.startsWith("prepare")) {
                    throw new SQLException("假库不认这一句:" + dialect(String.valueOf(a[0])).replaceAll("\\s+", " ") + " :: " + cause.getMessage(), cause);
                }
                throw cause;
            }
        });
    }

    private static Object text(Object value) {
        if (value instanceof java.util.Date d) return new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS").format(d);
        if (value instanceof byte[] b) return "bytes:" + b.length;
        return value;
    }

    /** 数据库自己的「现在」也定住;MySQL 有而 H2 没有的写法换成同义的。 */
    static String dialect(String sql) {
        String at = "TIMESTAMP '" + new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss").format(new java.util.Date(FixedWorld.at())) + "'";
        String out = NOW.matcher(sql).replaceAll(Matcher.quoteReplacement(at));
        out = out.replaceAll("(?i)\\bcurdate\\s*\\(\\s*\\)", "CAST(" + at + " AS DATE)");
        out = out.replaceAll("(?i)\\block\\s+in\\s+share\\s+mode\\b|\\bfor\\s+(?:share|update)\\b(?:\\s+(?:nowait|skip\\s+locked))?", "");
        out = out.replaceAll("(?i)\\b(?:force|use|ignore)\\s+index\\s*\\([^)]*\\)", "");
        out = out.replaceAll("(?i)\\b(utf8mb4_\\w+)\\b", "").replaceAll("(?i)\\bcollate\\b", "");
        return H2Functions.rewrite(out);
    }

    // ---------- 从仓库脚本里认表 ----------
    private static Map<String, Map<String, String>> schema(Path repo) throws IOException {
        List<Path> files = new ArrayList<>();
        try (Stream<Path> all = Stream.concat(Files.list(repo.resolve("sql")), Files.list(repo.resolve("chengyinhub-admin/sql")))) {
            all.filter(p -> p.toString().endsWith(".sql")).filter(p -> {
                String n = p.getFileName().toString();
                return n.startsWith("migration") || n.startsWith("base_schema") || n.startsWith("ry_");
            }).forEach(files::add);
        }
        files.sort(Comparator.comparing(FakeDb::day).thenComparing(p -> p.getFileName().toString()));
        Map<String, Map<String, String>> schema = new TreeMap<>();
        List<String> texts = new ArrayList<>();
        for (Path file : files) texts.add(new String(Files.readAllBytes(file), StandardCharsets.UTF_8).replaceAll("(?m)^\\s*(--|#).*$", "").replaceAll("''(\\w+)''", "'$1'"));
        // 有的脚本名字里没有日期,排不准先后:先建完全部的表,再改。
        for (String sql : texts) create(sql, schema);
        for (String sql : texts) alter(sql, schema);
        schema.keySet().removeIf(t -> t.startsWith("_"));
        for (Map<String, String> t : schema.values()) {
            if (t.containsKey("pk:")) t.replaceAll((k, v) -> k.equals("pk:") ? v : v.replace(" PRIMARY KEY", ""));
        }
        return schema;
    }

    private static String day(Path p) {
        String n = p.getFileName().toString();
        if (n.startsWith("ry_")) return "0";
        Matcher m = DAY.matcher(n);
        return m.find() ? m.group() : "20260101";
    }

    private static void create(String sql, Map<String, Map<String, String>> schema) {
        Matcher create = CREATE.matcher(sql);
        while (create.find()) {
            String table = create.group(1).toLowerCase();
            Map<String, String> columns = schema.computeIfAbsent(table, k -> new LinkedHashMap<>());
            for (String part : split(sql, create.end())) part(part.trim(), columns);
        }
    }

    private static void alter(String sql, Map<String, Map<String, String>> schema) {
        Matcher alter = ALTER.matcher(sql);
        while (alter.find()) {
            Map<String, String> columns = schema.get(alter.group(1).toLowerCase());
            if (columns == null) continue;
            for (String part : split(sql, alter.end())) {
                String p = part.trim().replaceFirst("(?i)^(?:add|modify)\\s+(?:column\\s+)?(?:if\\s+not\\s+exists\\s+)?|^change\\s+(?:column\\s+)?`?\\w+`?\\s+", "");
                if (p.startsWith("(")) for (String inner : split(p, 1)) part(inner.trim(), columns);
                else if (!p.equals(part.trim())) part(p, columns);
                Matcher drop = Pattern.compile("(?i)^drop\\s+(?:index|key|column)\\s+`?(\\w+)`?").matcher(part.trim());
                if (drop.find()) { columns.remove("uk:" + drop.group(1).toLowerCase()); }
            }
        }
    }

    private static void part(String part, Map<String, String> columns) {
        Matcher unique = Pattern.compile("(?is)^(?:constraint\\s+`?\\w+`?\\s+)?unique\\s+(?:key|index)?\\s*`?(\\w+)`?\\s*\\((.*)\\)").matcher(part);
        if (unique.find()) {
            String cols = unique.group(2);
            int end = cols.indexOf(')');
            cols = (end > 0 && !cols.contains("(") ? cols.substring(0, end) : cols).replaceAll("\\(\\d+\\)|(?i)\\basc\\b|\\bdesc\\b", "");
            boolean known = Stream.of(cols.split(",")).allMatch(c -> columns.containsKey(c.replace("`", "").trim().toLowerCase()));
            if (known) columns.put("uk:" + unique.group(1).toLowerCase(), "UNIQUE(" + cols + ")");
            return;
        }
        Matcher pk = Pattern.compile("(?is)^primary\\s+key\\s*(?:using\\s+\\w+\\s*)?\\(([^)]*)\\)").matcher(part);
        if (pk.find()) { columns.put("pk:", "PRIMARY KEY(" + pk.group(1) + ")"); return; }
        Matcher m = COLUMN.matcher(part);
        if (!m.find()) return;
        String name = m.group(1).toLowerCase(), type = m.group(2).toLowerCase(), size = m.group(3), rest = m.group(4);
        if (List.of("key", "index", "constraint", "fulltext", "foreign").contains(name)) return;
        String h2 = switch (type) {
            case "bigint" -> "BIGINT";
            case "int", "integer", "tinyint", "smallint", "mediumint", "bit", "boolean", "year" -> "INT";
            case "decimal", "numeric" -> "DECIMAL(" + (size == null ? "10,0" : size) + ")";
            case "double", "float" -> "DOUBLE";
            case "datetime", "timestamp" -> "TIMESTAMP(" + (size == null || size.isBlank() ? "0" : size) + ")";
            case "date" -> "DATE";
            case "time" -> "TIME";
            case "blob", "longblob", "mediumblob", "varbinary", "binary" -> "VARBINARY(1000000)";
            default -> "VARCHAR(1000000)";
        };
        String bare = rest.replaceAll("(?i)comment\\s+'(?:[^']|'')*'", "");
        if (bare.toLowerCase().contains("generated always") || bare.matches("(?is)^\\s*as\\s*\\(.*")) {
            columns.put(name, "`" + name + "` " + h2);
            return;
        }
        StringBuilder out = new StringBuilder("`" + name + "` " + h2);
        if (name.equals("id") && bare.toLowerCase().contains("auto_increment")) out.append(" AUTO_INCREMENT");
        else {
            Matcher d = DEFAULT.matcher(bare);
            if (d.find() && !d.group(1).equalsIgnoreCase("null") && !d.group(1).toLowerCase().startsWith("current")
                    && !d.group(1).equalsIgnoreCase("b")) out.append(" DEFAULT ").append(d.group(1));
        }
        if (bare.toLowerCase().contains("primary key")) out.append(" PRIMARY KEY");
        columns.put(name, out.toString());
    }

    /** 从括号里面开始,按最外层逗号切,到右括号或分号为止。 */
    private static List<String> split(String sql, int from) {
        List<String> out = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        int depth = 0;
        boolean quote = false;
        for (int i = from; i < sql.length(); i++) {
            char c = sql.charAt(i);
            if (c == '\'') quote = !quote;
            if (!quote) {
                if (c == '(') depth++;
                if (c == ')' && depth-- == 0) break;
                if (c == ';') break;
                if (c == ',' && depth == 0) { out.add(cur.toString()); cur.setLength(0); continue; }
            }
            cur.append(c);
        }
        out.add(cur.toString());
        return out;
    }
}
