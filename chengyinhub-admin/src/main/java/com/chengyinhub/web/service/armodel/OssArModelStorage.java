package com.chengyinhub.web.service.armodel;

import com.chengyinhub.business.service.support.armodel.ArModelStorage;
import com.chengyinhub.common.utils.file.FileOssUploadUtils;
import java.io.IOException;
import org.springframework.stereotype.Component;

/** AR 模型私有对象存 OSS(内容寻址 key,见 FileOssUploadUtils.AR_MODEL_OBJECT_KEY_PATTERN)。 */
@Component
public class OssArModelStorage implements ArModelStorage {
    @Override
    public void put(String objectKey, byte[] bytes, String contentType) {
        try {
            FileOssUploadUtils.putPrivateGeneratedObject(objectKey, bytes, contentType);
        } catch (IOException e) {
            throw new IllegalStateException("模型文件存储失败", e);
        }
    }

    @Override
    public byte[] get(String objectKey) {
        try {
            return FileOssUploadUtils.getPrivateGeneratedObject(objectKey);
        } catch (IOException e) {
            throw new IllegalStateException("模型文件读取失败", e);
        }
    }

    @Override
    public String signedUrl(String objectKey, int seconds) {
        return FileOssUploadUtils.generateShortLivedPresignedUrl(objectKey, seconds);
    }
}
