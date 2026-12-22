package com.chengyinhub.web.controller.api;

/**
 * 读文件结构判断图片里还有没有拍摄元数据(只读、不解码像素)。
 * JPEG:APP1(EXIF / XMP,GPS 在 EXIF 里)、APP13(IPTC / Photoshop)、COM 注释段;
 * PNG:eXIf、tEXt、zTXt、iTXt、tIME 块。结构读不懂也按「有」处理(fail-closed)。
 */
final class AlbumImageMetadata {
    private AlbumImageMetadata() { }

    static boolean hasMetadata(byte[] bytes, String format) {
        return "png".equals(format) ? pngHasMetadata(bytes) : jpegHasMetadata(bytes);
    }

    static boolean jpegHasMetadata(byte[] b) {
        if (b.length < 4 || (b[0] & 0xFF) != 0xFF || (b[1] & 0xFF) != 0xD8) return true;
        int i = 2;
        while (i + 4 <= b.length) {
            if ((b[i] & 0xFF) != 0xFF) return true;
            int marker = b[i + 1] & 0xFF;
            if (marker == 0xFF) { i++; continue; }
            if (marker == 0xDA || marker == 0xD9) return false; // 扫描数据开始:之后没有元数据段
            if (marker >= 0xD0 && marker <= 0xD7) { i += 2; continue; }
            int length = ((b[i + 2] & 0xFF) << 8) | (b[i + 3] & 0xFF);
            if (length < 2) return true;
            if (marker == 0xE1 || marker == 0xED || marker == 0xFE) return true;
            i += 2 + length;
        }
        return true;
    }

    static boolean pngHasMetadata(byte[] b) {
        byte[] signature = { (byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n' };
        if (b.length < 8) return true;
        for (int k = 0; k < 8; k++) if (b[k] != signature[k]) return true;
        int i = 8;
        while (i + 8 <= b.length) {
            long length = ((long) (b[i] & 0xFF) << 24) | ((b[i + 1] & 0xFF) << 16) | ((b[i + 2] & 0xFF) << 8) | (b[i + 3] & 0xFF);
            String type = new String(b, i + 4, 4, java.nio.charset.StandardCharsets.US_ASCII);
            if ("eXIf".equals(type) || "tEXt".equals(type) || "zTXt".equals(type)
                    || "iTXt".equals(type) || "tIME".equals(type)) return true;
            if ("IEND".equals(type)) return false;
            long next = i + 12L + length;
            if (length < 0 || next > b.length) return true;
            i = (int) next;
        }
        return true;
    }
}
