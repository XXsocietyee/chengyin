package com.chengyinhub.common.utils.file;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.aliyun.oss.ClientConfiguration;
import org.junit.jupiter.api.Test;

class FileOssUploadTimeoutTest {
    @Test
    void sdkDefaultsAreBoundedSoAnOssOutageCannotPinRequestThreads() {
        ClientConfiguration configuration = FileOssUploadUtils.boundTimeouts(new ClientConfiguration());
        assertEquals(5_000, configuration.getConnectionTimeout());
        assertEquals(30_000, configuration.getSocketTimeout());
        assertEquals(5_000, configuration.getConnectionRequestTimeout());
        assertEquals(3, configuration.getMaxErrorRetry());
    }

    @Test
    void stricterCallerSettingsAreKept() {
        ClientConfiguration configuration = new ClientConfiguration();
        configuration.setConnectionTimeout(1_000);
        configuration.setSocketTimeout(2_000);
        configuration.setMaxErrorRetry(1);
        FileOssUploadUtils.boundTimeouts(configuration);
        assertEquals(1_000, configuration.getConnectionTimeout());
        assertEquals(2_000, configuration.getSocketTimeout());
        assertEquals(1, configuration.getMaxErrorRetry());
    }
}
