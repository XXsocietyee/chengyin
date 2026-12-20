package com.chengyinhub.business.collectible;

/**
 * 一条 app_media_asset 的审核态刚被改写(人工审核通过 / 驳回、机审判定风险)。
 * 由 {@code AppMediaAssetService} 在审核事务里发布;收藏品在事务提交后据此把「审核中」推进到「已上线 / 未通过」,
 * 或把已上线但媒体被撤回的收藏品下线。监听方失败不影响审核本身(另有读时兜底对账)。
 */
public final class MediaAssetReviewedEvent {
    private final Long assetId;
    private final String reviewState;

    public MediaAssetReviewedEvent(Long assetId, String reviewState) {
        this.assetId = assetId;
        this.reviewState = reviewState;
    }

    public Long getAssetId() { return assetId; }

    public String getReviewState() { return reviewState; }
}
