package com.chengyinhub.business.service.album;

import com.chengyinhub.common.utils.file.FileOssUploadUtils;
import org.springframework.stereotype.Component;

/** 生产实现:私有 OSS 对象,链接 10 分钟过期;删除复用现有的 FileOssUploadUtils.deleteOwnedObjectIfPresent。 */
@Component
public class OssMeetupAlbumFiles implements MeetupAlbumFiles {
    static final String PREVIEW_PROCESS = "image/resize,l_" + PREVIEW_LONG_SIDE + ",m_lfit/quality,q_80";

    @Override
    public String previewUrl(String objectKey) {
        return FileOssUploadUtils.generateShortLivedProcessedImageUrl(objectKey, URL_TTL_SECONDS, PREVIEW_PROCESS);
    }

    @Override
    public String originalUrl(String objectKey) {
        return FileOssUploadUtils.generateShortLivedPresignedUrl(objectKey, URL_TTL_SECONDS);
    }

    @Override
    public void delete(String objectKey) {
        if (!FileOssUploadUtils.deleteOwnedObjectIfPresent(objectKey)) {
            throw new IllegalStateException("相册对象键不是本服务生成的上传对象");
        }
    }
}
