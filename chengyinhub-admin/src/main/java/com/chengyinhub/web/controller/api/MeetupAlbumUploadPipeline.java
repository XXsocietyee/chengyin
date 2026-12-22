package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.album.MeetupAlbumException;
import com.chengyinhub.common.exception.file.FileNameLengthLimitExceededException;
import com.chengyinhub.common.exception.file.FileSizeLimitExceededException;
import com.chengyinhub.common.exception.file.InvalidExtensionException;
import com.chengyinhub.common.utils.file.FileOssUploadUtils;
import com.chengyinhub.common.utils.file.FileUploadUtils;
import com.alibaba.fastjson2.JSONObject;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.util.Locale;
import javax.imageio.ImageIO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * 活动相册上传的服务端图片处理,复用现有上传链的两段:
 * <ol>
 *   <li>{@link UploadImagePolicy#validate} 认真实字节与真实格式(扩展名与解码器格式必须一致)、像素上限、文件尾;
 *       {@link UploadImagePolicy#sanitizeMetadata} 解码后重编码,丢掉 EXIF / XMP / GPS 等全部元数据;</li>
 *   <li>{@link AppUploadService#verifyImageForPublication} 现有内容检查(已知违规图库 + 微信 img_sec_check),
 *       检查不过或服务不可用都不存。</li>
 * </ol>
 * 之后再对重编码结果做一次元数据段扫描(兜底:编码器若带出任何元数据段就拒),只存这份副本,原始字节从不落盘。
 */
@Component
public class MeetupAlbumUploadPipeline {
    static final long MAX_BYTES = 15L * 1024 * 1024;
    static final String BIZ_TYPE = "MEETUP_ALBUM";
    private static final String[] EXTENSIONS = { "jpg", "jpeg", "png" };

    /** 存储缝:生产写私有 OSS 对象(带上传者归属元数据,不回长期 URL);测试注入替身检查落盘字节。 */
    @FunctionalInterface
    interface ObjectStore {
        String put(MultipartFile cleaned, Long memberId) throws IOException;
    }

    /** 内容检查缝:生产为 AppUploadService 的现有检查。 */
    @FunctionalInterface
    interface ContentCheck {
        void verify(MultipartFile cleaned);
    }

    public record Stored(String objectKey, String contentType, int byteSize, int width, int height) { }

    private ObjectStore store;
    private ContentCheck contentCheck;

    @Autowired
    public MeetupAlbumUploadPipeline(AppUploadService appUploadService) {
        this((cleaned, memberId) -> {
            JSONObject uploaded = FileOssUploadUtils.uploadPendingWithOwner(cleaned, String.valueOf(memberId), BIZ_TYPE);
            String key = uploaded == null ? null : uploaded.getString("fileName");
            if (key == null || !key.matches("upload/[0-9a-f]{32}\\.(jpg|png)")) {
                throw new IOException("对象存储未返回有效对象键");
            }
            return key;
        }, appUploadService::verifyImageForPublication);
    }

    MeetupAlbumUploadPipeline(ObjectStore store, ContentCheck contentCheck) {
        this.store = store;
        this.contentCheck = contentCheck;
    }

    public Stored process(MultipartFile file, Long memberId) {
        if (file == null || file.isEmpty() || file.getSize() > MAX_BYTES) {
            throw invalid("请上传 15MB 以内的 JPG 或 PNG 照片");
        }
        String extension = FileUploadUtils.getExtension(file).toLowerCase(Locale.ROOT);
        if (!"jpg".equals(extension) && !"jpeg".equals(extension) && !"png".equals(extension)) {
            throw invalid("只支持 JPG 或 PNG 照片");
        }
        MultipartFile cleaned;
        try {
            FileUploadUtils.assertAllowedStrict(file, EXTENSIONS);
            UploadImagePolicy.validate(file, "image_free");
            cleaned = UploadImagePolicy.sanitizeMetadata(file, "image_free");
        } catch (InvalidExtensionException | FileSizeLimitExceededException | FileNameLengthLimitExceededException
                 | IllegalArgumentException e) {
            throw invalid("照片无法识别、格式不符或像素过大");
        }
        String format = "png".equals(extension) ? "png" : "jpg";
        byte[] bytes;
        try {
            bytes = cleaned.getBytes();
        } catch (IOException e) {
            throw invalid("照片读取失败");
        }
        if (bytes.length == 0 || bytes.length > MAX_BYTES || AlbumImageMetadata.hasMetadata(bytes, format)) {
            // 重编码后仍带元数据段 = 处理链出错,宁可拒也不存。
            throw invalid("照片处理失败");
        }
        int[] size = dimensions(bytes);
        CleanedImage image = new CleanedImage(bytes, format);
        try {
            contentCheck.verify(image);
        } catch (UploadRejectedException e) {
            throw new MeetupAlbumException(400, "PHOTO_REJECTED", "照片未通过内容检查");
        } catch (UploadSecurityUnavailableException e) {
            throw new MeetupAlbumException(503, "PHOTO_CHECK_UNAVAILABLE", "内容检查暂不可用,请稍后再传");
        }
        String key;
        try {
            key = store.put(image, memberId);
        } catch (IOException | RuntimeException e) {
            throw new MeetupAlbumException(503, "STORAGE_UNAVAILABLE", "照片保存失败,请稍后再试");
        }
        return new Stored(key, "png".equals(format) ? "image/png" : "image/jpeg", bytes.length, size[0], size[1]);
    }

    private static int[] dimensions(byte[] bytes) {
        try {
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(bytes));
            if (image == null) throw invalid("照片处理失败");
            return new int[] { image.getWidth(), image.getHeight() };
        } catch (IOException e) {
            throw invalid("照片处理失败");
        }
    }

    private static MeetupAlbumException invalid(String message) {
        return new MeetupAlbumException(400, "PHOTO_INVALID", message);
    }

    /** 清洗后的副本:文件名与类型由服务端决定,不沿用 App 传来的任何文件名。 */
    static final class CleanedImage implements MultipartFile {
        private final byte[] bytes;
        private final String format;

        CleanedImage(byte[] bytes, String format) {
            this.bytes = bytes;
            this.format = format;
        }

        @Override public String getName() { return "file"; }
        @Override public String getOriginalFilename() { return "album." + format; }
        @Override public String getContentType() { return "png".equals(format) ? "image/png" : "image/jpeg"; }
        @Override public boolean isEmpty() { return bytes.length == 0; }
        @Override public long getSize() { return bytes.length; }
        @Override public byte[] getBytes() { return bytes.clone(); }
        @Override public InputStream getInputStream() { return new ByteArrayInputStream(bytes); }
        @Override public void transferTo(File dest) throws IOException { Files.write(dest.toPath(), bytes); }
    }
}
