package com.chengyinhub.business.creator.domain;

import java.util.Date;

/**
 * 迷你模板血缘行(creator_template_lineage)。一主题一行,内容仍在 cms_topic / 章节 / 节点 / 修订表。
 *
 * <p>origin:BUILDER=搭建器、WALK=以走代编、FORK=复刻。原创行 root_topic_id = topic_id、depth = 0。
 */
public class CreatorTemplateLineage {

    public static final String ORIGIN_BUILDER = "BUILDER";
    public static final String ORIGIN_WALK = "WALK";
    public static final String ORIGIN_FORK = "FORK";

    private Long topicId;
    private Long memberId;
    private String origin;
    private Integer allowFork;
    private String difficulty;
    private Long forkedFromTopicId;
    private Long forkedFromRevisionId;
    private Long rootTopicId;
    private Integer depth;
    private Long trackDraftId;
    private String requestId;
    private Date createTime;
    private Date updateTime;

    public boolean allowsFork() {
        return !Integer.valueOf(0).equals(allowFork);
    }

    public Long getTopicId() { return topicId; }
    public void setTopicId(Long topicId) { this.topicId = topicId; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public String getOrigin() { return origin; }
    public void setOrigin(String origin) { this.origin = origin; }
    public Integer getAllowFork() { return allowFork; }
    public void setAllowFork(Integer allowFork) { this.allowFork = allowFork; }
    public String getDifficulty() { return difficulty; }
    public void setDifficulty(String difficulty) { this.difficulty = difficulty; }
    public Long getForkedFromTopicId() { return forkedFromTopicId; }
    public void setForkedFromTopicId(Long forkedFromTopicId) { this.forkedFromTopicId = forkedFromTopicId; }
    public Long getForkedFromRevisionId() { return forkedFromRevisionId; }
    public void setForkedFromRevisionId(Long forkedFromRevisionId) { this.forkedFromRevisionId = forkedFromRevisionId; }
    public Long getRootTopicId() { return rootTopicId; }
    public void setRootTopicId(Long rootTopicId) { this.rootTopicId = rootTopicId; }
    public Integer getDepth() { return depth; }
    public void setDepth(Integer depth) { this.depth = depth; }
    public Long getTrackDraftId() { return trackDraftId; }
    public void setTrackDraftId(Long trackDraftId) { this.trackDraftId = trackDraftId; }
    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date updateTime) { this.updateTime = updateTime; }
}
