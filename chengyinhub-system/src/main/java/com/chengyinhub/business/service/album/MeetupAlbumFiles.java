package com.chengyinhub.business.service.album;

/** 相册存储对象的读写缝:生产走 OSS 私有对象 + 短期签名;测试注入替身,不碰真实存储。 */
public interface MeetupAlbumFiles {
    /** 链接有效期(秒)。 */
    int URL_TTL_SECONDS = 600;
    /** 缩小版长边上限(像素)。 */
    int PREVIEW_LONG_SIDE = 1080;

    /** 缩小版(长边 ≤ 1080)的短期签名链接;签名覆盖处理参数,拿它换不到原文件。 */
    String previewUrl(String objectKey);

    /** 原文件(已去元数据)的短期签名链接;只发给拍摄者本人和客服。 */
    String originalUrl(String objectKey);

    /** 删除对象;不存在也算成功。失败抛异常,由删除队列重试。 */
    void delete(String objectKey);
}
