package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.collectible.CollectibleException;
import com.chengyinhub.common.core.domain.AjaxResult;

/** 收藏品端点的统一错误形状:{code, msg, errorCode[, data]}。 */
final class CollectibleResponses {
    private CollectibleResponses() {
    }

    static AjaxResult error(CollectibleException e) {
        AjaxResult result = new AjaxResult(e.getHttpCode(), e.getMessage());
        result.put("errorCode", e.getErrorCode());
        if (e.getData() != null) result.put(AjaxResult.DATA_TAG, e.getData());
        return result;
    }
}
