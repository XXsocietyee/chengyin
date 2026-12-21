package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.aliyun.oss.OSSClient;
import com.aliyun.oss.model.GetObjectRequest;
import com.aliyun.oss.model.OSSObject;
import com.aliyun.oss.model.ObjectMetadata;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.service.support.StudioClipSource.Ref;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.file.FileOssUploadUtils;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.test.util.ReflectionTestUtils;

/** In-memory SDK boundary only: never construct an OSS client or load credentials. */
class StudioClipSourceTest {
    private static final String KEY = "upload/" + "a".repeat(32) + ".mp4";
    private static final int BLOCK = 256 * 1024;
    private final AppMediaAssetMapper mapper = mock(AppMediaAssetMapper.class);
    private final OSSClient sdk = mock(OSSClient.class);
    private final Map<String,Object> row = new HashMap<>();
    private final StudioClipSource source = new StudioClipSource(mapper, (owner, key, offset) ->
            ReflectionTestUtils.invokeMethod(FileOssUploadUtils.class, "readStudioClipRange",
                    sdk, "offline", owner, key, offset));
    private String etag = "b".repeat(32);
    private String mime = "video/mp4";
    private byte[] body = Arrays.copyOf("0000ftypisom".getBytes(StandardCharsets.US_ASCII), BLOCK + 7);

    @BeforeEach void setup() {
        row.putAll(Map.of("id", 11L, "version", 0, "memberId", 7L, "ownerType", "APP", "storageType", "OSS",
                "reviewState", "APPROVED", "safetyRejected", 0, "objectKey", KEY, "mediaType", "VIDEO"));
        row.putAll(Map.of("sourceType", "original", "licenseNote", "private statement", "attribution", "演练工作室"));
        when(mapper.selectStudioClips(eq(7L), nullable(Long.class))).thenReturn(List.of(row));
        when(sdk.getObjectMetadata(eq("offline"), anyString())).thenAnswer(i -> metadata(body.length));
        when(sdk.getObject(any(GetObjectRequest.class))).thenAnswer(i -> part(i.getArgument(0)));
    }

    private ObjectMetadata metadata(int count) {
        ObjectMetadata meta = new ObjectMetadata();
        meta.setHeader("x-oss-object-type", "Normal");
        meta.addUserMetadata("member-id", "7");
        meta.setHeader("ETag", etag);
        meta.setContentType(mime);
        meta.setContentLength(count);
        return meta;
    }

    private OSSObject part(GetObjectRequest request) {
        assertEquals(row.get("objectKey"), request.getKey());
        assertEquals(List.of("\"" + etag + "\""), request.getMatchingETagConstraints());
        int start = Math.toIntExact(request.getRange()[0]), end = Math.toIntExact(request.getRange()[1]);
        assertTrue(start >= 0 && end >= start && end < body.length && end - start < BLOCK);
        ObjectMetadata meta = metadata(end - start + 1);
        meta.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + body.length);
        OSSObject object = new OSSObject();
        object.setObjectMetadata(meta);
        object.setObjectContent(new ByteArrayInputStream(body, start, end - start + 1));
        return object;
    }

    private Ref owned() { return source.owned(7L).get(0); }

    private static void denied(Executable action) {
        ServiceException error = assertThrows(ServiceException.class, action);
        assertEquals(404, error.getCode());
        assertEquals("音视频素材不可用", error.getMessage());
        assertNull(error.getCause());
    }

    @Test void onlyEligibleOwnedAssetsAndNoObjectReadsDuringSelectionOrPublication() {
        Ref ref = owned();
        assertEquals(new Ref("VIDEO", 11, 0, ref.receipt()), ref);
        assertTrue(ref.receipt().matches("[a-f0-9]{64}"));
        source.require(7L, ref);
        assertEquals(401, assertThrows(ServiceException.class, () -> source.owned(null)).getCode());
        denied(() -> source.require(8L, ref));
        denied(() -> source.require(7L, new Ref("AUDIO", 11, 0, ref.receipt())));
        denied(() -> source.require(7L, new Ref("VIDEO", 11, 1, ref.receipt())));
        denied(() -> source.require(7L, new Ref("VIDEO", 11, 0, null)));
        for (var invalid : Map.<String,Object>of("ownerType", "SYSTEM", "memberId", 9L, "reviewState", "HOLD",
                "safetyRejected", true, "storageType", "LOCAL", "sourceType", "unknown", "licenseNote", " ",
                "mediaType", "IMAGE", "version", -1, "objectKey", KEY + ".m3u8").entrySet()) {
            Object original = row.put(invalid.getKey(), invalid.getValue());
            assertTrue(source.owned(7L).isEmpty());
            denied(() -> source.read(7L, ref, 0));
            row.put(invalid.getKey(), original);
        }
        for (String credit : List.of("name\nother", "source.example", "https://example.invalid", "甲\u202e乙",
                "1 234 5678", "字".repeat(256))) {
            row.put("attribution", credit);
            assertTrue(source.owned(7L).isEmpty());
        }
        verifyNoInteractions(sdk);
    }

    @Test void everyDeclarationChangeInvalidatesAnOldReceiptWithoutAnAssetVersionBump() {
        Ref old = owned();
        for (String field : List.of("licenseNote", "aiModel", "attribution", "sourceCreatedAt", "sourceType", "objectKey")) {
            Object original = row.put(field, switch (field) {
                case "objectKey" -> "upload/" + "c".repeat(32) + ".mp4";
                case "sourceType" -> "licensed";
                case "sourceCreatedAt" -> "2026-12-01 01:02:03";
                default -> "updated";
            });
            assertNotEquals(old.receipt(), owned().receipt());
            denied(() -> source.require(7L, old));
            if (original == null) row.remove(field);
            else row.put(field, original);
            assertEquals(old, owned());
        }
        verifyNoInteractions(sdk);
    }

    @Test void boundedPlaybackAndETagFingerprintAcrossChunks() {
        Ref ref = owned();
        var first = source.read(7L, ref, 0);
        var last = source.read(7L, ref, BLOCK);
        assertEquals("VIDEO", first.mediaType());
        assertEquals("mp4", first.extension());
        assertEquals("演练工作室", first.attribution());
        assertEquals(body.length, first.total());
        assertEquals(BLOCK, last.offset());
        assertArrayEquals(Arrays.copyOf(body, BLOCK), Base64.getDecoder().decode(first.data()));
        assertArrayEquals(Arrays.copyOfRange(body, BLOCK, body.length), Base64.getDecoder().decode(last.data()));
        assertTrue(first.fingerprint().matches("[0-9a-f]{64}"));
        assertEquals(first.fingerprint(), last.fingerprint());
        etag = "c".repeat(32);
        assertNotEquals(first.fingerprint(), source.read(7L, ref, BLOCK).fingerprint());
        denied(() -> source.read(7L, ref, -1));
        denied(() -> source.read(7L, ref, body.length));
        denied(() -> source.read(7L, ref, Long.MAX_VALUE));
    }

    @Test void uploadedAudioKindsUseTheirActualSdkMimeAndHeader() {
        row.put("mediaType", "AUDIO");
        row.remove("attribution");
        for (String ext : List.of("m4a", "mp3", "wav", "aac")) {
            row.put("objectKey", KEY.replace("mp4", ext));
            mime = Map.of("m4a", "audio/mp4a-latm", "mp3", "audio/mpeg",
                    "wav", "audio/x-wav", "aac", "application/octet-stream").get(ext);
            byte[] header = switch (ext) {
                case "aac" -> new byte[] {(byte) 0xff, (byte) 0xf1};
                case "mp3" -> "ID3".getBytes(StandardCharsets.US_ASCII);
                case "wav" -> "RIFF0000WAVE".getBytes(StandardCharsets.US_ASCII);
                default -> "0000ftypM4A ".getBytes(StandardCharsets.US_ASCII);
            };
            body = Arrays.copyOf(header, 128);
            var clip = source.read(7L, owned(), 0);
            assertEquals(ext, clip.extension());
            assertEquals("AUDIO", clip.mediaType());
            assertEquals("", clip.attribution());
            body = Arrays.copyOf("#EXTM3U".getBytes(StandardCharsets.US_ASCII), 128);
            denied(() -> source.read(7L, owned(), 24));
        }
    }

    @Test void incorrectOwnerSizeAndMimeNeverFetchContent() {
        Ref ref = owned();
        ObjectMetadata head = metadata(body.length);
        doReturn(head).when(sdk).getObjectMetadata("offline", KEY);
        head.addUserMetadata("member-id", "9");
        denied(() -> source.read(7L, ref, 0));
        head.addUserMetadata("member-id", "7");
        head.setContentLength(10 * 1024 * 1024L + 1);
        denied(() -> source.read(7L, ref, 0));
        head.setContentLength(body.length);
        head.setContentType("application/vnd.apple.mpegurl");
        denied(() -> source.read(7L, ref, 0));
        verify(sdk, never()).getObject(any(GetObjectRequest.class));
    }

    @Test void mismatchedOrTruncatedRangesAndRevocationInFlightAreNeverReturned() {
        Ref ref = owned();
        for (String mutation : List.of("etag", "range", "short", "extra", "revoke")) {
            doAnswer(call -> {
                OSSObject object = part(call.getArgument(0));
                switch (mutation) {
                    case "etag" -> object.getObjectMetadata().setHeader("ETag", "d".repeat(32));
                    case "range" -> object.getObjectMetadata().setHeader("Content-Range", "bytes 1-7/8");
                    case "short" -> object.setObjectContent(new ByteArrayInputStream(body, 0, BLOCK - 1));
                    case "extra" -> object.setObjectContent(new ByteArrayInputStream(body));
                    case "revoke" -> row.put("reviewState", "REJECTED");
                }
                return object;
            }).when(sdk).getObject(any(GetObjectRequest.class));
            denied(() -> source.read(7L, ref, 0));
        }
        row.put("reviewState", "APPROVED");
        var offline = new StudioClipSource(mapper, (owner, key, offset) -> { throw new IOException(key); });
        denied(() -> offline.read(7L, ref, 0));
    }
}
