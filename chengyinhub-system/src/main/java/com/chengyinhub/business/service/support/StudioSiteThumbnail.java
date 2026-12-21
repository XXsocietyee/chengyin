package com.chengyinhub.business.service.support;

import com.chengyinhub.business.service.impl.AppMediaAssetService;
import com.chengyinhub.common.utils.file.FileOssUploadUtils;
import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import javax.net.ssl.HttpsURLConnection;

/** Server-only bridge to the existing reviewer preview and signed image transformation. */
final class StudioSiteThumbnail {
    static final int MAX_BYTES = 512 * 1024;
    private StudioSiteThumbnail() {}

    static byte[] load(AppMediaAssetService media, long id, String key) throws IOException {
        // No incoming URL. Bind both grants to the same key, do not follow redirects or return either URL.
        URI original = URI.create(media.reviewerPreview(id));
        if (!("/" + key).equals(original.getRawPath())) throw new IOException();
        var params = new HashMap<String, String>();
        for (String pair : original.getRawQuery().split("&")) {
            int equals = pair.indexOf('=');
            if (equals > 0) params.put(pair.substring(0, equals),
                    URLDecoder.decode(pair.substring(equals + 1), StandardCharsets.UTF_8));
        }
        URI rendered = URI.create(FileOssUploadUtils.imageRenditionUrl(key, params.get("Expires"),
                params.get("OSSAccessKeyId"), params.get("Signature"), 640, true));
        if (!"https".equals(rendered.getScheme()) || rendered.getHost() == null
                || !rendered.getHost().endsWith(".aliyuncs.com") || rendered.getUserInfo() != null
                || !rendered.getRawAuthority().equals(original.getRawAuthority())
                || !original.getRawPath().equals(rendered.getRawPath())
                || !rendered.getRawQuery().contains("x-oss-process=")) throw new IOException();
        var connection = (HttpsURLConnection) rendered.toURL().openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setConnectTimeout(2000);
        connection.setReadTimeout(3000);
        try {
            if (connection.getResponseCode() != 200 || !"image/webp".equalsIgnoreCase(connection.getContentType())
                    || connection.getContentLengthLong() > MAX_BYTES) throw new IOException();
            try (var body = connection.getInputStream()) {
                return body.readNBytes(MAX_BYTES + 1);
            }
        } finally {
            connection.disconnect();
        }
    }

    // Only a bounded, single still image. No original JPEG/PNG, animation, location or metadata chunks.
    static boolean valid(byte[] bytes) {
        if (bytes == null || bytes.length < 20 || bytes.length > MAX_BYTES) return false;
        var data = java.nio.ByteBuffer.wrap(bytes).order(java.nio.ByteOrder.LITTLE_ENDIAN);
        if (!"RIFF".equals(tag(bytes, 0)) || data.getInt(4) != bytes.length - 8 || !"WEBP".equals(tag(bytes, 8)))
            return false;
        int offset = 12;
        while (offset <= bytes.length - 8) {
            int size = data.getInt(offset + 4);
            if (size <= 0 || size > bytes.length - offset - 8) return false;
            String tag = tag(bytes, offset);
            offset += 8 + size + (size & 1);
            if ("VP8 ".equals(tag) || "VP8L".equals(tag)) return offset == bytes.length;
            if (!"VP8X".equals(tag) && !"ALPH".equals(tag)) return false;
        }
        return false;
    }

    private static String tag(byte[] bytes, int start) {
        return new String(bytes, start, 4, StandardCharsets.US_ASCII);
    }
}
