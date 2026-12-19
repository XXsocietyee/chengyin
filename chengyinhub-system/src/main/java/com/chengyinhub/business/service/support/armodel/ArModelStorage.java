package com.chengyinhub.business.service.support.armodel;

/** AR 模型文件的私有存储(生产为 OSS 私有对象，见 admin 的 OssArModelStorage)。 */
public interface ArModelStorage {
    /** 写入私有对象;失败抛异常，调用方整笔回滚。 */
    void put(String objectKey, byte[] bytes, String contentType);

    /** 读回原文件(转换用);不存在抛异常。 */
    byte[] get(String objectKey);

    /** 给持有者/玩家用的短时签名地址。 */
    String signedUrl(String objectKey, int seconds);
}
