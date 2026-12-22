package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.service.AccountMediaStorage;
import com.chengyinhub.common.utils.file.FileOssUploadUtils;
import org.springframework.stereotype.Component;

import java.util.Optional;

/** 生产实现:只转给 FileOssUploadUtils,删除走它既有的本桶、upload/ 前缀与恢复模式护栏。 */
@Component
public class OssAccountMediaStorage implements AccountMediaStorage {

    @Override
    public Owner ownerOf(String objectKey) {
        Optional<String> owner = FileOssUploadUtils.uploadedObjectOwner(objectKey);
        return owner.map(memberId -> new Owner(true, memberId)).orElseGet(Owner::missing);
    }

    @Override
    public void delete(String objectKey) {
        if (!FileOssUploadUtils.deleteOwnedObjectIfPresent(objectKey)) {
            throw new IllegalStateException("对象存储拒绝删除");
        }
    }
}
