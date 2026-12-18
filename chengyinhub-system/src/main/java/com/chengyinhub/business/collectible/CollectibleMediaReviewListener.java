package com.chengyinhub.business.collectible;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * 媒体审核事务提交后,把引用该媒体的收藏品推进状态。放在提交之后、另开事务:
 * 收藏品这边任何失败都不回滚审核决定;漏掉的由商家列表读时对账兜底。
 */
@Component
public class CollectibleMediaReviewListener {
    private static final Logger log = LoggerFactory.getLogger(CollectibleMediaReviewListener.class);

    private final CollectibleMerchantService merchantService;

    public CollectibleMediaReviewListener(CollectibleMerchantService merchantService) {
        this.merchantService = merchantService;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onMediaReviewed(MediaAssetReviewedEvent event) {
        if (event == null || event.getAssetId() == null) return;
        try {
            merchantService.reconcileByAsset(event.getAssetId());
        } catch (RuntimeException e) {
            log.warn("收藏品审核对账失败,等读时兜底 assetId={}", event.getAssetId(), e);
        }
    }
}
