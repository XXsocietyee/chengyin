package com.chengyinhub.business.domain;

import java.util.Date;

/** 外部小游戏(H5 / Cocos Web 构建)投稿。一行 = 一个作者对一个 gameId 的一次待审/已审版本。 */
public class ExternalGameSubmission {
    public static final String PENDING = "PENDING";
    public static final String APPROVED = "APPROVED";
    public static final String REJECTED = "REJECTED";
    public static final String CANCELLED = "CANCELLED";

    private Long id;
    /** 业主 12-19 #50:来源 PACKAGE / LINK / AR_MODEL;存量行为 PACKAGE。 */
    private String sourceKind;
    /** 种类 HTML5_LINK / WEBGL_LINK / HTML_PACKAGE / STORY_GAME / AR_SCENE;存量行为 HTML_PACKAGE。 */
    private String gameKind;
    private String linkUrl;
    private String linkHost;
    private String sandboxJson;
    private String linkMetadataJson;
    private Long arModelId;
    private Long authorMemberId;
    private String gameId;
    private String version;
    private String name;
    private String authorName;
    private String summary;
    private String contentRating;
    private String entry;
    private String permissionsJson;
    private String allowedDomainsJson;
    private String packageSha256;
    private String archiveSha256;
    private Integer packageBytes;
    private Integer fileCount;
    private String status;
    private String rejectReason;
    private String reviewer;
    private Date reviewedAt;
    private Integer published;
    private Date publishedAt;
    private Long templateId;
    private Date reviewDueAt;
    private Date createTime;
    private Date updateTime;
    /** 仅写入/下载时使用,列表查询不取。 */
    private String archive;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getAuthorMemberId() { return authorMemberId; }
    public void setAuthorMemberId(Long authorMemberId) { this.authorMemberId = authorMemberId; }
    public String getGameId() { return gameId; }
    public void setGameId(String gameId) { this.gameId = gameId; }
    public String getVersion() { return version; }
    public void setVersion(String version) { this.version = version; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getAuthorName() { return authorName; }
    public void setAuthorName(String authorName) { this.authorName = authorName; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public String getContentRating() { return contentRating; }
    public void setContentRating(String contentRating) { this.contentRating = contentRating; }
    public String getEntry() { return entry; }
    public void setEntry(String entry) { this.entry = entry; }
    public String getPermissionsJson() { return permissionsJson; }
    public void setPermissionsJson(String permissionsJson) { this.permissionsJson = permissionsJson; }
    public String getAllowedDomainsJson() { return allowedDomainsJson; }
    public void setAllowedDomainsJson(String allowedDomainsJson) { this.allowedDomainsJson = allowedDomainsJson; }
    public String getPackageSha256() { return packageSha256; }
    public void setPackageSha256(String packageSha256) { this.packageSha256 = packageSha256; }
    public String getArchiveSha256() { return archiveSha256; }
    public void setArchiveSha256(String archiveSha256) { this.archiveSha256 = archiveSha256; }
    public Integer getPackageBytes() { return packageBytes; }
    public void setPackageBytes(Integer packageBytes) { this.packageBytes = packageBytes; }
    public Integer getFileCount() { return fileCount; }
    public void setFileCount(Integer fileCount) { this.fileCount = fileCount; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getRejectReason() { return rejectReason; }
    public void setRejectReason(String rejectReason) { this.rejectReason = rejectReason; }
    public String getReviewer() { return reviewer; }
    public void setReviewer(String reviewer) { this.reviewer = reviewer; }
    public Date getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(Date reviewedAt) { this.reviewedAt = reviewedAt; }
    public Integer getPublished() { return published; }
    public void setPublished(Integer published) { this.published = published; }
    public Date getPublishedAt() { return publishedAt; }
    public void setPublishedAt(Date publishedAt) { this.publishedAt = publishedAt; }
    public Long getTemplateId() { return templateId; }
    public void setTemplateId(Long templateId) { this.templateId = templateId; }
    public Date getReviewDueAt() { return reviewDueAt; }
    public void setReviewDueAt(Date reviewDueAt) { this.reviewDueAt = reviewDueAt; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date updateTime) { this.updateTime = updateTime; }
    public String getArchive() { return archive; }
    public void setArchive(String archive) { this.archive = archive; }

    public String getSourceKind() { return sourceKind; }
    public void setSourceKind(String sourceKind) { this.sourceKind = sourceKind; }
    public String getGameKind() { return gameKind; }
    public void setGameKind(String gameKind) { this.gameKind = gameKind; }
    public String getLinkUrl() { return linkUrl; }
    public void setLinkUrl(String linkUrl) { this.linkUrl = linkUrl; }
    public String getLinkHost() { return linkHost; }
    public void setLinkHost(String linkHost) { this.linkHost = linkHost; }
    public String getSandboxJson() { return sandboxJson; }
    public void setSandboxJson(String sandboxJson) { this.sandboxJson = sandboxJson; }
    public String getLinkMetadataJson() { return linkMetadataJson; }
    public void setLinkMetadataJson(String linkMetadataJson) { this.linkMetadataJson = linkMetadataJson; }
    public Long getArModelId() { return arModelId; }
    public void setArModelId(Long arModelId) { this.arModelId = arModelId; }
}
