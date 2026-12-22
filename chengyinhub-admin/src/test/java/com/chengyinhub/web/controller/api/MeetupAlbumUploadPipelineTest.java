package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.album.MeetupAlbumException;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.CRC32;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 相册上传图片处理:测试图在测试里生成,写入带 GPS 的 EXIF / XMP / PNG 文本块,断言落盘字节里一个都不剩。 */
class MeetupAlbumUploadPipelineTest {

    /** 记录真正交给存储的字节;不碰任何真实存储。 */
    static final class CapturingStore implements MeetupAlbumUploadPipeline.ObjectStore {
        final List<byte[]> stored = new ArrayList<>();
        final List<String> names = new ArrayList<>();
        @Override public String put(MultipartFile cleaned, Long memberId) throws java.io.IOException {
            stored.add(cleaned.getBytes());
            names.add(cleaned.getOriginalFilename());
            return "upload/0123456789abcdef0123456789abcdef.jpg";
        }
    }

    private final CapturingStore store = new CapturingStore();
    private final List<byte[]> checked = new ArrayList<>();
    private final MeetupAlbumUploadPipeline pipeline = new MeetupAlbumUploadPipeline(store, file -> {
        try { checked.add(file.getBytes()); } catch (java.io.IOException e) { throw new IllegalStateException(e); }
    });

    static BufferedImage picture(int w, int h) {
        BufferedImage image = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = image.createGraphics();
        g.setColor(new Color(40, 120, 200));
        g.fillRect(0, 0, w, h);
        g.setColor(Color.ORANGE);
        g.fillOval(w / 4, h / 4, w / 2, h / 2);
        g.dispose();
        return image;
    }

    static byte[] encode(BufferedImage image, String format) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        assertTrue(ImageIO.write(image, format, out));
        return out.toByteArray();
    }

    /** 一段真实结构的 EXIF:IFD0 → GPSInfo 指针 → GPS IFD(纬度 N 31°14'30",经度 E 121°28'12")。 */
    static byte[] exifWithGps() {
        ByteBuffer t = ByteBuffer.allocate(160);
        t.put(new byte[] { 'M', 'M', 0, 42 }).putInt(8);
        t.putShort((short) 1);                                    // IFD0: 1 entry
        t.putShort((short) 0x8825).putShort((short) 4).putInt(1).putInt(26); // GPSInfo → offset 26
        t.putInt(0);
        t.putShort((short) 4);                                    // GPS IFD @26: 4 entries
        t.putShort((short) 1).putShort((short) 2).putInt(2).put(new byte[] { 'N', 0, 0, 0 });
        t.putShort((short) 2).putShort((short) 5).putInt(3).putInt(80);
        t.putShort((short) 3).putShort((short) 2).putInt(2).put(new byte[] { 'E', 0, 0, 0 });
        t.putShort((short) 4).putShort((short) 5).putInt(3).putInt(104);
        t.putInt(0);
        t.position(80);
        t.putInt(31).putInt(1).putInt(14).putInt(1).putInt(30).putInt(1);
        t.putInt(121).putInt(1).putInt(28).putInt(1).putInt(12).putInt(1);
        byte[] tiff = new byte[128];
        System.arraycopy(t.array(), 0, tiff, 0, 128);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.writeBytes("Exif\0\0".getBytes(StandardCharsets.US_ASCII));
        out.writeBytes(tiff);
        return out.toByteArray();
    }

    static byte[] xmpWithGps() {
        return ("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x='adobe:ns:meta/'><rdf:RDF "
                + "xmlns:rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns#'><rdf:Description "
                + "xmlns:exif='http://ns.adobe.com/exif/1.0/' exif:GPSLatitude='31,14.5N' "
                + "exif:GPSLongitude='121,28.2E'/></rdf:RDF></x:xmpmeta>").getBytes(StandardCharsets.UTF_8);
    }

    /** 把 APP1 段插在 JFIF APP0 之后(相机/手机常见布局)。 */
    static byte[] withApp1(byte[] jpeg, byte[]... payloads) {
        int app0End = 2 + 2 + (((jpeg[4] & 0xFF) << 8) | (jpeg[5] & 0xFF));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(jpeg, 0, app0End);
        for (byte[] payload : payloads) {
            int length = payload.length + 2;
            out.write(0xFF); out.write(0xE1); out.write(length >> 8); out.write(length & 0xFF);
            out.writeBytes(payload);
        }
        out.write(jpeg, app0End, jpeg.length - app0End);
        return out.toByteArray();
    }

    static byte[] withPngChunks(byte[] png, String... chunks) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(png, 0, 33); // 签名 + IHDR
        for (String spec : chunks) {
            String type = spec.substring(0, 4);
            byte[] data = spec.substring(4).getBytes(StandardCharsets.ISO_8859_1);
            out.writeBytes(ByteBuffer.allocate(4).putInt(data.length).array());
            byte[] typeAndData = new byte[4 + data.length];
            System.arraycopy(type.getBytes(StandardCharsets.US_ASCII), 0, typeAndData, 0, 4);
            System.arraycopy(data, 0, typeAndData, 4, data.length);
            out.writeBytes(typeAndData);
            CRC32 crc = new CRC32();
            crc.update(typeAndData);
            out.writeBytes(ByteBuffer.allocate(4).putInt((int) crc.getValue()).array());
        }
        out.write(png, 33, png.length - 33);
        return out.toByteArray();
    }

    static boolean contains(byte[] haystack, byte[] needle) {
        outer:
        for (int i = 0; i + needle.length <= haystack.length; i++) {
            for (int j = 0; j < needle.length; j++) if (haystack[i + j] != needle[j]) continue outer;
            return true;
        }
        return false;
    }

    @Test
    void jpegWithGpsExifAndXmpLosesAllOfItInTheStoredBytes() throws Exception {
        byte[] exif = exifWithGps();
        byte[] source = withApp1(encode(picture(320, 240), "jpg"), exif, xmpWithGps());
        assertTrue(AlbumImageMetadata.hasMetadata(source, "jpg"), "测试图确实带了元数据");
        assertNotNull(ImageIO.read(new ByteArrayInputStream(source)), "测试图是能正常解码的 JPEG");

        MeetupAlbumUploadPipeline.Stored stored = pipeline.process(
                new MockMultipartFile("file", "IMG_0001.jpg", "image/jpeg", source), 42L);

        assertEquals(1, store.stored.size());
        byte[] bytes = store.stored.get(0);
        assertFalse(contains(bytes, "Exif".getBytes(StandardCharsets.US_ASCII)), "EXIF 段必须没了");
        assertFalse(contains(bytes, "ns.adobe.com/xap".getBytes(StandardCharsets.US_ASCII)), "XMP 段必须没了");
        assertFalse(contains(bytes, "GPSLatitude".getBytes(StandardCharsets.US_ASCII)));
        byte[] gpsRational = ByteBuffer.allocate(24).putInt(31).putInt(1).putInt(14).putInt(1).putInt(30).putInt(1).array();
        assertFalse(contains(bytes, gpsRational), "GPS 纬度原始数值必须没了");
        assertFalse(contains(bytes, new byte[] { (byte) 0xFF, (byte) 0xE1 }), "存下来的文件没有任何 APP1 段");
        assertFalse(AlbumImageMetadata.hasMetadata(bytes, "jpg"));
        assertFalse(java.util.Arrays.equals(source, bytes), "存的不是原文件");
        assertArrayEquals(bytes, checked.get(0), "内容检查看到的就是要存的那份清洗副本");
        assertEquals("album.jpg", store.names.get(0), "不沿用 App 传来的文件名");
        assertEquals(320, stored.width());
        assertEquals(240, stored.height());
        assertEquals("image/jpeg", stored.contentType());
    }

    @Test
    void pngTextAndExifChunksAreDropped() throws Exception {
        byte[] source = withPngChunks(encode(picture(64, 48), "png"),
                "tEXtGPS\0" + "31.2415,121.4700", "eXIf" + new String(exifWithGps(), 6, 128, StandardCharsets.ISO_8859_1));
        assertTrue(AlbumImageMetadata.hasMetadata(source, "png"));
        pipeline.process(new MockMultipartFile("file", "a.png", "image/png", source), 42L);
        byte[] bytes = store.stored.get(0);
        assertFalse(contains(bytes, "tEXt".getBytes(StandardCharsets.US_ASCII)));
        assertFalse(contains(bytes, "eXIf".getBytes(StandardCharsets.US_ASCII)));
        assertFalse(contains(bytes, "31.2415".getBytes(StandardCharsets.US_ASCII)));
        assertFalse(AlbumImageMetadata.hasMetadata(bytes, "png"));
    }

    @Test
    void realTypeSizeAndPixelLimitsAreCheckedOnTheBytes() throws Exception {
        byte[] png = encode(picture(32, 32), "png");
        assertEquals("PHOTO_INVALID", assertThrows(MeetupAlbumException.class, () -> pipeline.process(
                new MockMultipartFile("file", "fake.jpg", "image/jpeg", png), 1L)).getErr(), "扩展名说 jpg,字节是 png");
        assertEquals("PHOTO_INVALID", assertThrows(MeetupAlbumException.class, () -> pipeline.process(
                new MockMultipartFile("file", "x.gif", "image/gif", encode(picture(8, 8), "gif")), 1L)).getErr());
        assertEquals("PHOTO_INVALID", assertThrows(MeetupAlbumException.class, () -> pipeline.process(
                new MockMultipartFile("file", "x.jpg", "image/jpeg", "not an image".getBytes(StandardCharsets.UTF_8)), 1L)).getErr());
        byte[] huge = new byte[(int) MeetupAlbumUploadPipeline.MAX_BYTES + 1];
        assertEquals("PHOTO_INVALID", assertThrows(MeetupAlbumException.class, () -> pipeline.process(
                new MockMultipartFile("file", "x.jpg", "image/jpeg", huge), 1L)).getErr());
        BufferedImage tooManyPixels = new BufferedImage(8000, 5100, BufferedImage.TYPE_BYTE_BINARY);
        assertEquals("PHOTO_INVALID", assertThrows(MeetupAlbumException.class, () -> pipeline.process(
                new MockMultipartFile("file", "x.png", "image/png", encode(tooManyPixels, "png")), 1L)).getErr(),
                "超过 4000 万像素");
        assertTrue(store.stored.isEmpty(), "被拒的图一张都没存");
    }

    @Test
    void failedOrUnavailableContentCheckStoresNothing() throws Exception {
        byte[] jpeg = encode(picture(64, 64), "jpg");
        MeetupAlbumUploadPipeline rejecting = new MeetupAlbumUploadPipeline(store,
                file -> { throw new UploadRejectedException("图片包含违法违规内容，请重新选择"); });
        assertEquals("PHOTO_REJECTED", assertThrows(MeetupAlbumException.class, () -> rejecting.process(
                new MockMultipartFile("file", "a.jpg", "image/jpeg", jpeg), 1L)).getErr());
        MeetupAlbumUploadPipeline unavailable = new MeetupAlbumUploadPipeline(store,
                file -> { throw new UploadSecurityUnavailableException("安全检查服务暂不可用，请稍后重试"); });
        assertEquals("PHOTO_CHECK_UNAVAILABLE", assertThrows(MeetupAlbumException.class, () -> unavailable.process(
                new MockMultipartFile("file", "a.jpg", "image/jpeg", jpeg), 1L)).getErr());
        assertTrue(store.stored.isEmpty(), "检查没过之前不存,所以别人不可能先看到");
    }

    @Test
    void storageFailureIsReported() throws Exception {
        MeetupAlbumUploadPipeline broken = new MeetupAlbumUploadPipeline(
                (file, member) -> { throw new java.io.IOException("down"); }, file -> { });
        assertEquals("STORAGE_UNAVAILABLE", assertThrows(MeetupAlbumException.class, () -> broken.process(
                new MockMultipartFile("file", "a.jpg", "image/jpeg", encode(picture(16, 16), "jpg")), 1L)).getErr());
    }
}
