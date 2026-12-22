package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.InputStream;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * 玩法 kit 单一清单 {@code classpath:gameplay/kits.json} 的只读入口(L13,g5 #1)。
 *
 * <p>本轮只做「一张表 + 漂移测试」:{@link GameplaySupportMatrix} / {@code MAIN_GAMEPLAYS}、小程序 KIT_TYPES /
 * kit-kind.js、iOS PlayKitActionCatalog 都由测试对齐到这份清单,任何一处单独加减 kit 都会让测试变红。
 * 判定、能力表的发布策略仍在原 owner 里,不从这里读(不改运行期行为)。
 */
public final class KitManifest {
    public static final String RESOURCE = "gameplay/kits.json";
    private static final ObjectMapper JSON = new ObjectMapper();
    private static volatile JsonNode cached;

    private KitManifest() {}

    public static JsonNode root() {
        JsonNode local = cached;
        if (local == null) {
            try (InputStream in = KitManifest.class.getClassLoader().getResourceAsStream(RESOURCE)) {
                if (in == null) throw new IllegalStateException("缺少 " + RESOURCE);
                local = JSON.readTree(in);
            } catch (java.io.IOException e) {
                throw new IllegalStateException(RESOURCE + " 不可读", e);
            }
            cached = local;
        }
        return local;
    }

    public static JsonNode kits() { return root().path("kits"); }

    public static Set<String> keys() {
        Set<String> out = new LinkedHashSet<String>();
        for (JsonNode kit : kits()) out.add(kit.path("key").asText());
        return out;
    }

    public static Set<String> mainGameplays() {
        Set<String> out = new LinkedHashSet<String>();
        for (JsonNode kit : kits()) if (kit.path("mainGameplay").asBoolean()) out.add(kit.path("key").asText());
        return out;
    }

    /** 清单声明的 GameplaySupportMatrix 行 key(types + addons)。 */
    public static Set<String> matrixKeys() {
        Set<String> out = new LinkedHashSet<String>();
        for (JsonNode kit : kits()) for (JsonNode key : kit.path("matrix")) out.add(key.asText());
        return out;
    }
}
