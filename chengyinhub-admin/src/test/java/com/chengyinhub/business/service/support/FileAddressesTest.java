package com.chengyinhub.business.service.support;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class FileAddressesTest {
    private static final String KEY = "upload/0123456789abcdef0123456789abcdef.jpg";

    @Test
    void allFormsOfOneFileAreTheSameFile() {
        for (String form : List.of(KEY, "/" + KEY, "https://bucket.oss.example.com/" + KEY,
                "http://bucket.oss.example.com/" + KEY + "?Expires=1&OSSAccessKeyId=x&Signature=a%2Fb%3D",
                "https://bucket.oss.example.com/" + KEY + "?x-oss-process=image/resize,w_160,m_lfit/quality,q_80",
                KEY + "_160x160.jpg", KEY + "!thumb", KEY + ".webp", "https:\\/\\/bucket.oss.example.com\\/upload\\/" + KEY.substring(7),
                "https://x.example.com/img?key=upload%2F" + KEY.substring(7), "{\"a\":[{\"pic\":\"" + KEY + "\"}]}")) {
            assertEquals(Set.of(KEY), FileAddresses.objectKeys(form), form);
        }
    }

    @Test
    void separatedListsLocalPathsAndRegisteredReferences() {
        String second = KEY.replace('0', '9');
        assertEquals(List.of(KEY, second), List.copyOf(FileAddresses.objectKeys(KEY + ";" + second + "," + KEY)));
        assertEquals(Set.of("/profile/upload/2026/12/22/a_1.png"),
                FileAddresses.objectKeys("https://api.example.com/prod-api/profile/upload/2026/12/22/a_1.png?x=1"));
        assertEquals(Set.of(12L, 123L), FileAddresses.assetIds("[\"media-asset:12\",\"media-asset:123\"]"));
        assertEquals(Set.of(), FileAddresses.assetIds("media-asset:0"));
    }

    @Test
    void externalImagesAreNotOurFiles() {
        for (String external : new String[] {null, "", "https://thirdwx.qlogo.cn/mmopen/vi_32/abc/132", "https://example.com/a.jpg", "upload/"}) {
            assertEquals(Set.of(), FileAddresses.objectKeys(external));
        }
    }

    @Test
    void onlyServerNamedUploadsMayEverBeErased() {
        assertTrue(FileAddresses.isErasable(KEY));
        for (String other : new String[] {null, "/profile/" + KEY, "upload/tmp_1.jpg", "upload/../" + KEY.substring(7),
                "upload/merchant-aftercare-evidence/" + KEY.substring(7), KEY + "/x", KEY.toUpperCase(), "cast_voice/a.mp3"}) {
            assertFalse(FileAddresses.isErasable(other), other);
        }
        assertEquals("0123456789abcdef0123456789abcdef", FileAddresses.fingerprint(KEY));
    }
}
