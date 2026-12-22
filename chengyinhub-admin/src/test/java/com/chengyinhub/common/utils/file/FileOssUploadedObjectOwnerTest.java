package com.chengyinhub.common.utils.file;

import com.aliyun.oss.OSSClient;
import com.aliyun.oss.OSSErrorCode;
import com.aliyun.oss.ServiceException;
import com.aliyun.oss.model.ObjectMetadata;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 上传归属只读元数据;「文件没了」与「存储出错」必须分得开。 */
class FileOssUploadedObjectOwnerTest {
    private static final String KEY = "upload/0123456789abcdef0123456789abcdef.jpg";
    private final OSSClient client = mock(OSSClient.class);

    @Test
    void readsTheOwnerTheServerWroteAtUpload() {
        ObjectMetadata metadata = new ObjectMetadata();
        when(client.getObjectMetadata("fixture", KEY)).thenReturn(metadata);
        assertEquals(Optional.of(""), FileOssUploadUtils.uploadedObjectOwner(KEY, client, "fixture"));
        metadata.addUserMetadata(FileOssUploadUtils.OWNER_MEMBER_METADATA_KEY, "5101");
        assertEquals(Optional.of("5101"), FileOssUploadUtils.uploadedObjectOwner(KEY, client, "fixture"));
        verify(client, times(2)).getObjectMetadata("fixture", KEY);
        verifyNoMoreInteractions(client);
    }

    @Test
    void aMissingObjectIsNotAnErrorButAnythingElseIs() {
        when(client.getObjectMetadata("fixture", KEY)).thenThrow(error(OSSErrorCode.NO_SUCH_KEY));
        assertEquals(Optional.empty(), FileOssUploadUtils.uploadedObjectOwner(KEY, client, "fixture"));
        for (String code : new String[] {OSSErrorCode.NO_SUCH_BUCKET, OSSErrorCode.ACCESS_DENIED}) {
            reset(client);
            when(client.getObjectMetadata("fixture", KEY)).thenThrow(error(code));
            assertThrows(ServiceException.class, () -> FileOssUploadUtils.uploadedObjectOwner(KEY, client, "fixture"));
        }
    }

    private static ServiceException error(String code) {
        return new ServiceException("fixture", code, "fixture-request", "fixture-host");
    }
}
