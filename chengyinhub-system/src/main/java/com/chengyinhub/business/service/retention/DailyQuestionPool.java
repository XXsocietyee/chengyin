package com.chengyinhub.business.service.retention;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * r17-L16 §4 每日城谜题库：解析 sys_config {@code chengyin.daily.question.pool}（JSON 数组）并选题。纯函数。
 *
 * <p>条目：{@code {date:"yyyy-MM-dd", city:"深圳"|"*", prompt, options:[{id,text}], answerId, teaseTopicId, no?}}。
 * 坏条目（日期/选项/答案不合法）整条丢弃，不让一条坏数据拖垮整个题库。
 * {@code no} 缺省 = 距题库最早日期的天数 + 1。
 */
public final class DailyQuestionPool {

    public static final String ANY_CITY = "*";
    private static final ObjectMapper JSON = new ObjectMapper();

    private final List<Question> questions;
    private final LocalDate firstDate;

    private DailyQuestionPool(List<Question> questions) {
        this.questions = Collections.unmodifiableList(questions);
        LocalDate first = null;
        for (Question q : questions) {
            if (first == null || q.date.isBefore(first)) first = q.date;
        }
        this.firstDate = first;
    }

    public static DailyQuestionPool parse(String json) {
        List<Question> list = new ArrayList<>();
        if (json == null || json.trim().isEmpty()) return new DailyQuestionPool(list);
        JsonNode root;
        try {
            root = JSON.readTree(json);
        } catch (Exception broken) {
            return new DailyQuestionPool(list);
        }
        if (root == null || !root.isArray()) return new DailyQuestionPool(list);
        for (JsonNode item : root) {
            Question q = Question.from(item);
            if (q != null) list.add(q);
        }
        return new DailyQuestionPool(list);
    }

    public boolean isEmpty() {
        return questions.isEmpty();
    }

    /**
     * 取 {@code date} 当天的题：精确城市优先，其次 {@code *}。{@code date} 晚于 {@code today} 一律不给（不下发未来题）。
     */
    public Question pick(LocalDate date, String city, LocalDate today) {
        if (date == null || today == null || date.isAfter(today)) return null;
        String wanted = city == null ? "" : city.trim();
        Question wildcard = null;
        for (Question q : questions) {
            if (!q.date.equals(date)) continue;
            if (!wanted.isEmpty() && wanted.equals(q.city)) return q;
            if (ANY_CITY.equals(q.city) && wildcard == null) wildcard = q;
        }
        return wildcard;
    }

    /** 题号：条目自带 no 优先，否则按题库最早日期起算的第几天（从 1 开始）。 */
    public int numberOf(Question q) {
        if (q == null) return 0;
        if (q.no != null && q.no > 0) return q.no;
        if (firstDate == null) return 1;
        return (int) ChronoUnit.DAYS.between(firstDate, q.date) + 1;
    }

    public static final class Option {
        private final String id;
        private final String text;

        Option(String id, String text) {
            this.id = id;
            this.text = text;
        }

        public String getId() { return id; }
        public String getText() { return text; }
    }

    public static final class Question {
        private final LocalDate date;
        private final String city;
        private final String prompt;
        private final List<Option> options;
        private final String answerId;
        private final Long teaseTopicId;
        private final Integer no;

        private Question(LocalDate date, String city, String prompt, List<Option> options,
                         String answerId, Long teaseTopicId, Integer no) {
            this.date = date;
            this.city = city;
            this.prompt = prompt;
            this.options = Collections.unmodifiableList(options);
            this.answerId = answerId;
            this.teaseTopicId = teaseTopicId;
            this.no = no;
        }

        static Question from(JsonNode item) {
            if (item == null || !item.isObject()) return null;
            LocalDate date;
            try {
                date = LocalDate.parse(item.path("date").asText(""));
            } catch (DateTimeParseException invalid) {
                return null;
            }
            String city = item.path("city").asText("").trim();
            if (city.isEmpty()) city = ANY_CITY;
            String prompt = item.path("prompt").asText("").trim();
            if (prompt.isEmpty()) return null;
            List<Option> options = new ArrayList<>();
            boolean answerPresent = false;
            String answerId = item.path("answerId").asText("").trim();
            for (JsonNode option : item.path("options")) {
                String id = option.path("id").asText("").trim();
                String text = option.path("text").asText("").trim();
                if (id.isEmpty() || text.isEmpty()) return null;
                for (Option existing : options) {
                    if (existing.id.equals(id)) return null;
                }
                options.add(new Option(id, text));
                if (id.equals(answerId)) answerPresent = true;
            }
            if (options.size() < 2 || !answerPresent) return null;
            JsonNode tease = item.get("teaseTopicId");
            Long teaseTopicId = tease != null && tease.canConvertToLong() && tease.asLong() > 0 ? tease.asLong() : null;
            JsonNode noNode = item.get("no");
            Integer no = noNode != null && noNode.canConvertToInt() && noNode.asInt() > 0 ? noNode.asInt() : null;
            return new Question(date, city, prompt, options, answerId, teaseTopicId, no);
        }

        public LocalDate getDate() { return date; }
        public String getCity() { return city; }
        public String getPrompt() { return prompt; }
        public List<Option> getOptions() { return options; }
        public String getAnswerId() { return answerId; }
        public Long getTeaseTopicId() { return teaseTopicId; }

        public boolean hasOption(String optionId) {
            if (optionId == null) return false;
            for (Option option : options) {
                if (option.id.equals(optionId)) return true;
            }
            return false;
        }

        /** 下发给客户端的选项：只有 id/text，永不带答案。 */
        public List<Map<String, Object>> publicOptions() {
            List<Map<String, Object>> list = new ArrayList<>();
            for (Option option : options) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("id", option.id);
                item.put("text", option.text);
                list.add(item);
            }
            return list;
        }
    }
}
