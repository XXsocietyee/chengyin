package com.chengyinhub.business.armodel;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** 测试用最小合法模型。 */
final class ArModelFixtures {
    private ArModelFixtures() { }

    static String gltfJson(long indexCount, String bufferUri) {
        String buffer = bufferUri == null ? "{\"byteLength\":4}" : "{\"byteLength\":4,\"uri\":\"" + bufferUri + "\"}";
        return "{\"asset\":{\"version\":\"2.0\"},\"buffers\":[" + buffer + "],"
                + "\"accessors\":[{\"count\":" + indexCount + "},{\"count\":3}],"
                + "\"meshes\":[{\"primitives\":[{\"indices\":0,\"attributes\":{\"POSITION\":1}}]}]}";
    }

    /** GLB:12 字节头 + JSON 块(4 字节对齐)+ 4 字节 BIN 块。 */
    static byte[] glb(long indexCount, int padTo) {
        byte[] json = gltfJson(indexCount, null).getBytes(StandardCharsets.UTF_8);
        int jsonLen = (json.length + 3) & ~3;
        int binLen = 4;
        int total = 12 + 8 + jsonLen + 8 + binLen;
        int extra = Math.max(0, padTo - total);
        binLen += (extra + 3) & ~3;
        total = 12 + 8 + jsonLen + 8 + binLen;
        ByteBuffer buf = ByteBuffer.allocate(total).order(ByteOrder.LITTLE_ENDIAN);
        buf.putInt(0x46546C67).putInt(2).putInt(total);
        buf.putInt(jsonLen).putInt(0x4E4F534A).put(json);
        for (int i = json.length; i < jsonLen; i++) buf.put((byte) ' ');
        buf.putInt(binLen).putInt(0x004E4942);
        return buf.array();
    }

    static byte[] usdz(String rootName, String rootText, boolean stored) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            byte[] data = rootText.getBytes(StandardCharsets.UTF_8);
            ZipEntry entry = new ZipEntry(rootName);
            if (stored) {
                entry.setMethod(ZipEntry.STORED);
                entry.setSize(data.length);
                entry.setCompressedSize(data.length);
                CRC32 crc = new CRC32();
                crc.update(data);
                entry.setCrc(crc.getValue());
            }
            zip.putNextEntry(entry);
            zip.write(data);
            zip.closeEntry();
        }
        return out.toByteArray();
    }

    static byte[] binaryStl(int triangles) {
        ByteBuffer buf = ByteBuffer.allocate(84 + 50 * triangles).order(ByteOrder.LITTLE_ENDIAN);
        buf.position(80);
        buf.putInt(triangles);
        return buf.array();
    }
}
