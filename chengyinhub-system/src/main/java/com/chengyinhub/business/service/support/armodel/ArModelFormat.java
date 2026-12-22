package com.chengyinhub.business.service.support.armodel;

import java.util.Locale;

/**
 * 业主 2026-12-19 #51(Q15):AR 模型导入尽量多收格式，服务端校验后转成两端可用的版本:
 * iOS(AR Quick Look / RealityKit)用 USDZ(.reality 原生可放),小程序(xr-frame)用 GLB。
 *
 * <p>{@code iosNative}:原文件即可直接给 iOS;{@code miniProgramNative}:原文件即可直接给小程序(仍受 10 MB 限制)。
 * {@code convertibleToGlb}/{@code convertibleToUsdz}:配置了转换器时能否转出另一端格式。
 * .reality 是 Apple 私有格式，没有可用的开放转换器 ⇒ 只给 iOS,小程序端标 UNSUPPORTED。
 */
public enum ArModelFormat {
    USDZ("usdz", "model/vnd.usdz+zip", true, false, false, true),
    GLB("glb", "model/gltf-binary", false, true, true, false),
    GLTF("gltf", "model/gltf+json", false, false, true, true),
    REALITY("reality", "application/octet-stream", true, false, false, false),
    OBJ("obj", "model/obj", false, false, true, true),
    FBX("fbx", "application/octet-stream", false, false, true, true),
    STL("stl", "model/stl", false, false, true, true);

    private final String extension;
    private final String contentType;
    private final boolean iosNative;
    private final boolean miniProgramNative;
    private final boolean convertibleToUsdz;
    private final boolean convertibleToGlb;

    ArModelFormat(String extension, String contentType, boolean iosNative, boolean miniProgramNative,
                  boolean convertibleToUsdz, boolean convertibleToGlb) {
        this.extension = extension;
        this.contentType = contentType;
        this.iosNative = iosNative;
        this.miniProgramNative = miniProgramNative;
        this.convertibleToUsdz = convertibleToUsdz;
        this.convertibleToGlb = convertibleToGlb;
    }

    public String extension() { return extension; }
    public String contentType() { return contentType; }
    public boolean iosNative() { return iosNative; }
    public boolean miniProgramNative() { return miniProgramNative; }
    public boolean convertibleToUsdz() { return convertibleToUsdz; }
    public boolean convertibleToGlb() { return convertibleToGlb; }

    /** 按文件扩展名找格式;未知返回 null。 */
    public static ArModelFormat fromFileName(String fileName) {
        if (fileName == null) return null;
        String name = fileName.trim().toLowerCase(Locale.ROOT);
        int dot = name.lastIndexOf('.');
        if (dot < 0 || dot == name.length() - 1) return null;
        String ext = name.substring(dot + 1);
        for (ArModelFormat format : values()) {
            if (format.extension.equals(ext)) return format;
        }
        return null;
    }
}
