package com.chengyinhub.business.creator;

import java.io.Serializable;
import java.util.List;

/**
 * 迷你模板搭建器的紧凑作者载荷(docs/api/mini-template.md §1)。
 *
 * <p>它不是新内容类型:由 {@link MiniTemplateCompiler} 编译成既有的节点玩法草稿请求与 V2 主题请求,
 * 再走原发布 / 审核 / 修订链。
 */
public class MiniTemplateRequest implements Serializable {
    private static final long serialVersionUID = 1L;

    private String requestId;
    /** DRAFT / SUBMIT */
    private String mode;
    /** 编辑/重提时为已有主题 id */
    private Long topicId;
    /** 编辑时沿用的章节 id */
    private Long chapterId;
    private String title;
    private String description;
    private String coverUrl;
    /** EASY / NORMAL / HARD */
    private String difficulty;
    private String cityCode;
    private Boolean allowForks;
    /** WGS84 / GCJ02 / BD09 */
    private String coordSystem;
    private Long trackDraftId;
    private List<Stop> stops;

    public static class Stop implements Serializable {
        private static final long serialVersionUID = 1L;
        private String name;
        private Double lng;
        private Double lat;
        private String address;
        /** 编辑时沿用的节点玩法 id(本人草稿) */
        private Long templateId;
        /** 编辑时沿用的节点 id */
        private Long nodeId;
        private Task task;

        public String getName() { return name; }
        public void setName(String name) { this.name = name; }
        public Double getLng() { return lng; }
        public void setLng(Double lng) { this.lng = lng; }
        public Double getLat() { return lat; }
        public void setLat(Double lat) { this.lat = lat; }
        public String getAddress() { return address; }
        public void setAddress(String address) { this.address = address; }
        public Long getTemplateId() { return templateId; }
        public void setTemplateId(Long templateId) { this.templateId = templateId; }
        public Long getNodeId() { return nodeId; }
        public void setNodeId(Long nodeId) { this.nodeId = nodeId; }
        public Task getTask() { return task; }
        public void setTask(Task task) { this.task = task; }
    }

    public static class Task implements Serializable {
        private static final long serialVersionUID = 1L;
        /** QUESTION / PHOTO / SCAN */
        private String type;
        private String prompt;
        private String answer;
        private List<String> options;
        /** A–D */
        private String correctOption;

        public String getType() { return type; }
        public void setType(String type) { this.type = type; }
        public String getPrompt() { return prompt; }
        public void setPrompt(String prompt) { this.prompt = prompt; }
        public String getAnswer() { return answer; }
        public void setAnswer(String answer) { this.answer = answer; }
        public List<String> getOptions() { return options; }
        public void setOptions(List<String> options) { this.options = options; }
        public String getCorrectOption() { return correctOption; }
        public void setCorrectOption(String correctOption) { this.correctOption = correctOption; }
    }

    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
    public String getMode() { return mode; }
    public void setMode(String mode) { this.mode = mode; }
    public Long getTopicId() { return topicId; }
    public void setTopicId(Long topicId) { this.topicId = topicId; }
    public Long getChapterId() { return chapterId; }
    public void setChapterId(Long chapterId) { this.chapterId = chapterId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getCoverUrl() { return coverUrl; }
    public void setCoverUrl(String coverUrl) { this.coverUrl = coverUrl; }
    public String getDifficulty() { return difficulty; }
    public void setDifficulty(String difficulty) { this.difficulty = difficulty; }
    public String getCityCode() { return cityCode; }
    public void setCityCode(String cityCode) { this.cityCode = cityCode; }
    public Boolean getAllowForks() { return allowForks; }
    public void setAllowForks(Boolean allowForks) { this.allowForks = allowForks; }
    public String getCoordSystem() { return coordSystem; }
    public void setCoordSystem(String coordSystem) { this.coordSystem = coordSystem; }
    public Long getTrackDraftId() { return trackDraftId; }
    public void setTrackDraftId(Long trackDraftId) { this.trackDraftId = trackDraftId; }
    public List<Stop> getStops() { return stops; }
    public void setStops(List<Stop> stops) { this.stops = stops; }
}
