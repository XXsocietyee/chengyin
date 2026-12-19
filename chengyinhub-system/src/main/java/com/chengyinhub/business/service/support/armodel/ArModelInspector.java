package com.chengyinhub.business.service.support.armodel;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * AR 模型的服务端校验(不信任客户端)。只用 JDK + 已有的 fastjson2,不引入新依赖。
 *
 * <p>能数面数的格式(GLB / glTF / OBJ / STL / 文本 USDA)在这里就判 30 万面上限;
 * USDC 二进制、FBX、.reality 面数要等转换器产出 GLB 后再数(见 {@link ArModelImportService#processPending})。
 */
public final class ArModelInspector {
    /** App 端上限:源文件 50 MB。 */
    public static final long APP_MAX_BYTES = 50L * 1024 * 1024;
    /** App 端上限:30 万面(三角面)。 */
    public static final long APP_MAX_FACES = 300_000L;
    /** 小程序端 GLB 上限:10 MB。 */
    public static final long MINI_PROGRAM_MAX_GLB_BYTES = 10L * 1024 * 1024;

    private static final int GLB_MAGIC = 0x46546C67; // "glTF" little-endian
    private static final int CHUNK_JSON = 0x4E4F534A;
    private static final byte[] FBX_BINARY_MAGIC = "Kaydara FBX Binary  ".getBytes(StandardCharsets.US_ASCII);

    private ArModelInspector() { }

    /** 校验失败:code 给机读，message 给作者看。 */
    public static final class Rejected extends RuntimeException {
        private final String code;
        public Rejected(String code, String message) { super(message); this.code = code; }
        public String getCode() { return code; }
    }

    /** faces 为 null 表示此格式在导入时数不出面数(待转换器产出后再数)。 */
    public record Inspection(ArModelFormat format, long bytes, Long faces, String note) { }

    public static Inspection inspect(String fileName, byte[] data) {
        ArModelFormat format = ArModelFormat.fromFileName(fileName);
        if (format == null) {
            throw new Rejected("UNSUPPORTED_FORMAT", "不支持的模型格式，可上传 USDZ、GLB、glTF、Reality、OBJ、FBX、STL");
        }
        if (data == null || data.length == 0) throw new Rejected("EMPTY_FILE", "模型文件为空");
        if (data.length > APP_MAX_BYTES) throw new Rejected("FILE_TOO_LARGE", "模型文件超过 50 MB");
        Inspection inspection = switch (format) {
            case GLB -> new Inspection(format, data.length, glbFaces(data), null);
            case GLTF -> new Inspection(format, data.length, gltfFaces(data), null);
            case USDZ -> usdz(data);
            case REALITY -> reality(data);
            case OBJ -> new Inspection(format, data.length, objFaces(data), "OBJ 的材质/贴图外链不会随文件导入");
            case FBX -> fbx(data);
            case STL -> new Inspection(format, data.length, stlFaces(data), null);
        };
        requireFaceLimit(inspection.faces());
        return inspection;
    }

    public static void requireFaceLimit(Long faces) {
        if (faces != null && faces > APP_MAX_FACES) {
            throw new Rejected("TOO_MANY_FACES", "模型面数 " + faces + " 超过 30 万面上限");
        }
    }

    // ------------------------------------------------------------------ glTF / GLB

    static long glbFaces(byte[] data) {
        if (data.length < 20) throw new Rejected("MALFORMED_MODEL", "GLB 文件头不完整");
        ByteBuffer buf = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN);
        if (buf.getInt(0) != GLB_MAGIC) throw new Rejected("MALFORMED_MODEL", "不是有效的 GLB 文件");
        if (buf.getInt(4) != 2) throw new Rejected("UNSUPPORTED_VERSION", "只支持 glTF 2.0 的 GLB");
        long declared = Integer.toUnsignedLong(buf.getInt(8));
        if (declared != data.length) throw new Rejected("MALFORMED_MODEL", "GLB 声明长度与文件不符");
        long chunkLength = Integer.toUnsignedLong(buf.getInt(12));
        if (buf.getInt(16) != CHUNK_JSON || chunkLength > data.length - 20L) {
            throw new Rejected("MALFORMED_MODEL", "GLB 缺少 JSON 块");
        }
        String json = new String(data, 20, (int) chunkLength, StandardCharsets.UTF_8);
        return facesFromGltfJson(parseObject(json), true);
    }

    static long gltfFaces(byte[] data) {
        return facesFromGltfJson(parseObject(new String(data, StandardCharsets.UTF_8)), false);
    }

    private static JSONObject parseObject(String json) {
        try {
            JSONObject root = JSON.parseObject(json);
            if (root == null) throw new Rejected("MALFORMED_MODEL", "glTF 内容为空");
            return root;
        } catch (Rejected r) {
            throw r;
        } catch (RuntimeException e) {
            throw new Rejected("MALFORMED_MODEL", "glTF JSON 无法解析");
        }
    }

    static long facesFromGltfJson(JSONObject root, boolean binaryContainer) {
        JSONObject asset = root.getJSONObject("asset");
        String version = asset == null ? null : asset.getString("version");
        if (version == null || !version.startsWith("2.")) {
            throw new Rejected("UNSUPPORTED_VERSION", "只支持 glTF 2.0");
        }
        JSONArray buffers = root.getJSONArray("buffers");
        if (buffers != null) {
            for (int i = 0; i < buffers.size(); i++) {
                JSONObject buffer = buffers.getJSONObject(i);
                String uri = buffer == null ? null : buffer.getString("uri");
                if (uri == null) {
                    if (!binaryContainer || i != 0) throw new Rejected("EXTERNAL_RESOURCES", "glTF 缓冲区缺少数据");
                } else if (!uri.startsWith("data:")) {
                    throw new Rejected("EXTERNAL_RESOURCES", "模型引用了外部文件，请上传 GLB 或内嵌资源的 glTF");
                }
            }
        }
        JSONArray images = root.getJSONArray("images");
        if (images != null) {
            for (int i = 0; i < images.size(); i++) {
                JSONObject image = images.getJSONObject(i);
                String uri = image == null ? null : image.getString("uri");
                if (uri != null && !uri.startsWith("data:")) {
                    throw new Rejected("EXTERNAL_RESOURCES", "模型贴图引用了外部文件，请上传 GLB 或内嵌资源的 glTF");
                }
            }
        }
        JSONArray accessors = root.getJSONArray("accessors");
        JSONArray meshes = root.getJSONArray("meshes");
        if (meshes == null || meshes.isEmpty()) throw new Rejected("NO_GEOMETRY", "模型里没有网格");
        long faces = 0;
        for (int m = 0; m < meshes.size(); m++) {
            JSONArray primitives = meshes.getJSONObject(m).getJSONArray("primitives");
            if (primitives == null) continue;
            for (int p = 0; p < primitives.size(); p++) {
                JSONObject primitive = primitives.getJSONObject(p);
                int mode = primitive.getIntValue("mode", 4);
                Integer indices = primitive.getInteger("indices");
                JSONObject attributes = primitive.getJSONObject("attributes");
                Integer position = attributes == null ? null : attributes.getInteger("POSITION");
                Integer source = indices != null ? indices : position;
                long count = accessorCount(accessors, source);
                faces += switch (mode) {
                    case 4 -> count / 3;                       // TRIANGLES
                    case 5, 6 -> Math.max(0, count - 2);       // TRIANGLE_STRIP / FAN
                    default -> 0;                              // POINTS / LINES 不算面
                };
                if (faces > Long.MAX_VALUE / 4) throw new Rejected("TOO_MANY_FACES", "模型面数异常");
            }
        }
        return faces;
    }

    private static long accessorCount(JSONArray accessors, Integer index) {
        if (index == null) return 0;
        if (accessors == null || index < 0 || index >= accessors.size()) {
            throw new Rejected("MALFORMED_MODEL", "glTF accessor 引用越界");
        }
        long count = accessors.getJSONObject(index).getLongValue("count", -1L);
        if (count < 0) throw new Rejected("MALFORMED_MODEL", "glTF accessor 缺少 count");
        return count;
    }

    // ------------------------------------------------------------------ USDZ / Reality

    static Inspection usdz(byte[] data) {
        if (!isZip(data)) throw new Rejected("MALFORMED_MODEL", "不是有效的 USDZ 文件");
        String root = null;
        Long faces = null;
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(data))) {
            ZipEntry entry;
            int entries = 0;
            while ((entry = zip.getNextEntry()) != null) {
                entries++;
                String name = entry.getName();
                if (name.startsWith("/") || name.contains("..") || name.contains("\\")) {
                    throw new Rejected("PATH_TRAVERSAL", "USDZ 内含非法路径");
                }
                if (entry.getMethod() != ZipEntry.STORED) {
                    throw new Rejected("MALFORMED_MODEL", "USDZ 内文件必须不压缩存储(USDZ 规范)");
                }
                if (root == null) {
                    String lower = name.toLowerCase();
                    if (!(lower.endsWith(".usda") || lower.endsWith(".usdc") || lower.endsWith(".usd"))) {
                        throw new Rejected("MALFORMED_MODEL", "USDZ 第一个文件必须是 USD 场景");
                    }
                    root = lower;
                    if (lower.endsWith(".usda")) {
                        byte[] text = zip.readNBytes((int) Math.min(APP_MAX_BYTES, Integer.MAX_VALUE - 8));
                        faces = usdaFaces(new String(text, StandardCharsets.UTF_8));
                    }
                }
                if (entries > 10_000) throw new Rejected("MALFORMED_MODEL", "USDZ 内文件过多");
            }
        } catch (IOException e) {
            throw new Rejected("MALFORMED_MODEL", "USDZ 无法读取");
        }
        if (root == null) throw new Rejected("MALFORMED_MODEL", "USDZ 是空包");
        return new Inspection(ArModelFormat.USDZ, data.length, faces,
                faces == null ? "USDC 二进制场景的面数在转换后核对" : null);
    }

    /** 文本 USDA:faceVertexCounts = [3, 4, ...] 每个多边形贡献 n-2 个三角面。 */
    static long usdaFaces(String usda) {
        long faces = 0;
        int from = 0;
        while (true) {
            int at = usda.indexOf("faceVertexCounts", from);
            if (at < 0) break;
            int open = usda.indexOf('[', at);
            int close = open < 0 ? -1 : usda.indexOf(']', open);
            if (open < 0 || close < 0) break;
            for (String token : usda.substring(open + 1, close).split(",")) {
                String t = token.trim();
                if (t.isEmpty()) continue;
                try {
                    faces += Math.max(1, Long.parseLong(t) - 2);
                } catch (NumberFormatException e) {
                    throw new Rejected("MALFORMED_MODEL", "USDA faceVertexCounts 无法解析");
                }
            }
            from = close + 1;
        }
        return faces;
    }

    static Inspection reality(byte[] data) {
        // .reality 没有公开规范;只做体积与非文本的基本校验，面数由 iOS 端 RealityKit 自行承担。
        if (data.length < 16) throw new Rejected("MALFORMED_MODEL", "Reality 文件不完整");
        return new Inspection(ArModelFormat.REALITY, data.length, null, "Reality 只在 iOS 可用，小程序端不支持");
    }

    // ------------------------------------------------------------------ OBJ / FBX / STL

    static long objFaces(byte[] data) {
        String text = new String(data, StandardCharsets.UTF_8);
        long vertices = 0;
        long faces = 0;
        for (String raw : text.split("\n")) {
            String line = raw.trim();
            if (line.startsWith("v ")) vertices++;
            else if (line.startsWith("f ")) {
                int corners = line.substring(2).trim().split("\\s+").length;
                if (corners < 3) throw new Rejected("MALFORMED_MODEL", "OBJ 面少于 3 个顶点");
                faces += corners - 2;
            }
        }
        if (vertices == 0 || faces == 0) throw new Rejected("NO_GEOMETRY", "OBJ 里没有顶点或面");
        return faces;
    }

    static Inspection fbx(byte[] data) {
        boolean binary = startsWith(data, FBX_BINARY_MAGIC);
        boolean ascii = !binary && new String(data, 0, Math.min(data.length, 256), StandardCharsets.US_ASCII)
                .contains("FBX");
        if (!binary && !ascii) throw new Rejected("MALFORMED_MODEL", "不是有效的 FBX 文件");
        return new Inspection(ArModelFormat.FBX, data.length, null, "FBX 面数在转换后核对");
    }

    static long stlFaces(byte[] data) {
        if (data.length >= 84) {
            long count = Integer.toUnsignedLong(ByteBuffer.wrap(data, 80, 4).order(ByteOrder.LITTLE_ENDIAN).getInt());
            if (84 + count * 50 == data.length) return count;
        }
        String text = new String(data, StandardCharsets.US_ASCII);
        if (text.trim().startsWith("solid")) {
            long facets = 0;
            int at = 0;
            while ((at = text.indexOf("facet normal", at)) >= 0) { facets++; at += 12; }
            if (facets > 0) return facets;
        }
        throw new Rejected("MALFORMED_MODEL", "不是有效的 STL 文件");
    }

    private static boolean isZip(byte[] data) {
        return data.length >= 4 && data[0] == 0x50 && data[1] == 0x4b && data[2] == 0x03 && data[3] == 0x04;
    }

    private static boolean startsWith(byte[] data, byte[] prefix) {
        if (data.length < prefix.length) return false;
        for (int i = 0; i < prefix.length; i++) if (data[i] != prefix[i]) return false;
        return true;
    }
}
