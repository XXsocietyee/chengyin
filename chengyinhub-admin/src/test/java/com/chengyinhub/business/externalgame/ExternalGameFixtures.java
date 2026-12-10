package com.chengyinhub.business.externalgame;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.service.support.externalgame.ExternalGamePackageValidator;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** 按 App ExternalGamePackageArchive 的 JSON 形状造包(files 为 base64)。 */
final class ExternalGameFixtures {
    private ExternalGameFixtures() { }

    static Map<String, byte[]> files(String html) {
        Map<String, byte[]> files = new TreeMap<>();
        files.put("index.html", html.getBytes(StandardCharsets.UTF_8));
        files.put("js/game.js", "console.log('ok')".getBytes(StandardCharsets.UTF_8));
        return files;
    }

    static Map<String, Object> manifest(String id, String version, Map<String, byte[]> files) {
        Map<String, Object> manifest = new LinkedHashMap<>();
        manifest.put("id", id);
        manifest.put("name", "测试小游戏");
        manifest.put("version", version);
        manifest.put("entry", "index.html");
        manifest.put("permissions", List.of("storage"));
        manifest.put("contentRating", "4+");
        manifest.put("allowedDomains", List.of("cdn.example.com"));
        manifest.put("sha256", ExternalGamePackageValidator.packageSha256(files));
        manifest.put("signature", "");
        manifest.put("author", "作者");
        return manifest;
    }

    static byte[] archive(Map<String, Object> manifest, Map<String, byte[]> files) {
        Map<String, String> encoded = new LinkedHashMap<>();
        files.forEach((path, data) -> encoded.put(path, Base64.getEncoder().encodeToString(data)));
        Map<String, Object> root = new LinkedHashMap<>();
        root.put("manifest", manifest);
        root.put("files", encoded);
        return JSON.toJSONString(root).getBytes(StandardCharsets.UTF_8);
    }

    static byte[] archive(String id, String version) {
        Map<String, byte[]> files = files("<html><body>hi</body></html>");
        return archive(manifest(id, version, files), files);
    }
}
