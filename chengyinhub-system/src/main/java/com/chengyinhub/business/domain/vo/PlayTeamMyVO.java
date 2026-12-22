package com.chengyinhub.business.domain.vo;

import com.chengyinhub.business.domain.PlayTeam;
import com.fasterxml.jackson.annotation.JsonIgnore;

/**
 * 「我的队伍」一行(POST /api/team/my):原 PlayTeam 字段名与顺序不变,后面追加路线信息与队长昵称。
 * 主题详情页的队伍卡按 topicId 找本人的队伍;封面取法与 /api/team/info 的 topic.cover 同一处(PlayTeamServiceImpl.topicCover)。
 */
public class PlayTeamMyVO extends PlayTeam {
    private static final long serialVersionUID = 1L;

    private Long topicId;
    private String topicName;
    private String topicCover;
    private String leaderName;
    /** 只用来算 topicCover,不下发 */
    @JsonIgnore
    private String topicImgUrl;
    @JsonIgnore
    private String topicImgArr;

    public Long getTopicId() { return topicId; }
    public void setTopicId(Long topicId) { this.topicId = topicId; }
    public String getTopicName() { return topicName; }
    public void setTopicName(String topicName) { this.topicName = topicName; }
    public String getTopicCover() { return topicCover; }
    public void setTopicCover(String topicCover) { this.topicCover = topicCover; }
    public String getLeaderName() { return leaderName; }
    public void setLeaderName(String leaderName) { this.leaderName = leaderName; }
    @JsonIgnore
    public String getTopicImgUrl() { return topicImgUrl; }
    public void setTopicImgUrl(String topicImgUrl) { this.topicImgUrl = topicImgUrl; }
    @JsonIgnore
    public String getTopicImgArr() { return topicImgArr; }
    public void setTopicImgArr(String topicImgArr) { this.topicImgArr = topicImgArr; }
}
