package com.chengyinhub.business.service.support.externalgame;

import java.util.EnumSet;
import java.util.Locale;
import java.util.Set;

/**
 * 外部游戏种类(业主 2026-12-19 #16 / #50 / #51):既能链接外部游戏，也能上传游戏包，尽量多收种类。
 *
 * <ul>
 *   <li>{@link #HTML5_LINK}   —— 普通 H5 网页游戏链接(itch.io 等)</li>
 *   <li>{@link #WEBGL_LINK}   —— WebGL 构建链接(Unity WebGL / Cocos / Three.js / PlayCanvas / Godot Web)</li>
 *   <li>{@link #HTML_PACKAGE} —— 上传的 H5 游戏包(原有 JSON 包流程)</li>
 *   <li>{@link #STORY_GAME}   —— 互动故事(Twine / Ink / Ren'Py Web 导出),包或链接都收</li>
 *   <li>{@link #AR_SCENE}     —— AR 场景:WebXR 页面链接，或引用一份已导入的 AR 模型({@code /api/ar-model})</li>
 * </ul>
 * runtime 告诉客户端用什么容器打开;来源不在 {@link #sources()} 里的组合一律拒绝。
 */
public enum ExternalGameKind {
    HTML5_LINK(Runtime.WEBVIEW, EnumSet.of(Source.LINK)),
    WEBGL_LINK(Runtime.WEBVIEW, EnumSet.of(Source.LINK)),
    HTML_PACKAGE(Runtime.WEBVIEW_OFFLINE, EnumSet.of(Source.PACKAGE)),
    STORY_GAME(Runtime.WEBVIEW_OFFLINE, EnumSet.of(Source.PACKAGE, Source.LINK)),
    AR_SCENE(Runtime.AR, EnumSet.of(Source.LINK, Source.AR_MODEL));

    /** 游戏从哪来:上传包 / 外部链接 / 已导入的 AR 模型。 */
    public enum Source { PACKAGE, LINK, AR_MODEL }

    /** 客户端容器:在线 WebView / 离线包 WebView / 原生 AR(iOS AR Quick Look·RealityKit,小程序 xr-frame)。 */
    public enum Runtime { WEBVIEW, WEBVIEW_OFFLINE, AR }

    private final Runtime runtime;
    private final Set<Source> sources;

    ExternalGameKind(Runtime runtime, Set<Source> sources) {
        this.runtime = runtime;
        this.sources = sources;
    }

    public Runtime runtime() { return runtime; }
    public Set<Source> sources() { return sources; }
    public boolean accepts(Source source) { return sources.contains(source); }

    /** 空值按来源取默认种类;未知值返回 null(由调用方报 400)。 */
    public static ExternalGameKind parse(String value, Source source) {
        if (value == null || value.isBlank()) {
            return switch (source) {
                case PACKAGE -> HTML_PACKAGE;
                case LINK -> HTML5_LINK;
                case AR_MODEL -> AR_SCENE;
            };
        }
        try {
            return valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
