package com.chengyinhub.business.collectible;

/**
 * 扫码收藏品业务异常:带 HTTP 语义码与稳定 errorCode,控制器原样转成
 * {@code AjaxResult(code, msg).put("errorCode", errorCode)}。errorCode 是 App 分支的依据,文案只给人看。
 */
public class CollectibleException extends RuntimeException {
    private static final long serialVersionUID = 1L;

    public static final String DISABLED = "COLLECTIBLE_DISABLED";
    public static final String BAD_REQUEST = "COLLECTIBLE_BAD_REQUEST";
    public static final String NOT_FOUND = "COLLECTIBLE_NOT_FOUND";
    public static final String MEDIA_INVALID = "COLLECTIBLE_MEDIA_INVALID";
    public static final String THUMBNAIL_NOT_PNG = "COLLECTIBLE_THUMBNAIL_NOT_PNG";
    public static final String TEXT_REJECTED = "COLLECTIBLE_TEXT_REJECTED";
    public static final String LIMIT_REACHED = "COLLECTIBLE_LIMIT_REACHED";
    public static final String STATE_CONFLICT = "COLLECTIBLE_STATE_CONFLICT";
    public static final String VERSION_CONFLICT = "COLLECTIBLE_VERSION_CONFLICT";
    public static final String NOT_AVAILABLE = "COLLECTIBLE_NOT_AVAILABLE";
    public static final String NOT_AT_SHOP = "COLLECTIBLE_NOT_AT_SHOP";
    public static final String LOCATION_UNKNOWN = "COLLECTIBLE_LOCATION_UNKNOWN";

    private final int httpCode;
    private final String errorCode;
    private java.util.Map<String, Object> data;

    public CollectibleException(int httpCode, String errorCode, String message) {
        super(message);
        this.httpCode = httpCode;
        this.errorCode = errorCode;
    }

    public static CollectibleException badRequest(String message) {
        return new CollectibleException(400, BAD_REQUEST, message);
    }

    public static CollectibleException notFound(String message) {
        return new CollectibleException(404, NOT_FOUND, message);
    }

    public static CollectibleException conflict(String errorCode, String message) {
        return new CollectibleException(409, errorCode, message);
    }

    /** 附带给客户端的结构化信息(例如不可找到时的 availability),控制器放进响应的 data。 */
    public CollectibleException withData(java.util.Map<String, Object> data) {
        this.data = data;
        return this;
    }

    public java.util.Map<String, Object> getData() { return data; }

    public int getHttpCode() { return httpCode; }

    public String getErrorCode() { return errorCode; }
}
