package com.chengyinhub.business.service.support.externalgame;

import java.net.IDN;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * 外部游戏链接的准入规则(服务端判，客户端不可信):
 * <ul>
 *   <li>只收 https;不收 http / javascript / data / file / 自定义 scheme;</li>
 *   <li>不收账号密码段(user@host)、IP 字面量、localhost、非 443 端口;</li>
 *   <li>主机必须命中白名单:精确主机，或 {@code *.suffix} 通配(只匹配子域，不匹配 suffix 本身);</li>
 *   <li>总长 ≤ 2048,路径不得含 {@code ..} 段。</li>
 * </ul>
 * 白名单来自配置 {@code chengyin.external-game.link.allowed-hosts}(逗号分隔),空则用 {@link #DEFAULT_ALLOWED_HOSTS}。
 */
public final class ExternalGameLinkPolicy {
    public static final int MAX_URL_LENGTH = 2048;
    /** 常见 H5 / WebGL / 互动故事托管平台。上线前由业主/运维按需要增删(配置项覆盖)。 */
    public static final List<String> DEFAULT_ALLOWED_HOSTS = List.of(
            "itch.io", "*.itch.io", "*.itch.zone", "*.github.io", "*.gitee.io", "*.netlify.app", "*.vercel.app",
            "*.pages.dev", "*.glitch.me", "*.playcanvas.com", "playcanv.as", "*.newgrounds.com",
            "*.gamejolt.net", "html5.gamedistribution.com", "*.chengyinhub.com");

    private final Set<String> exactHosts;
    private final List<String> suffixes;

    public ExternalGameLinkPolicy(List<String> allowedHosts) {
        Set<String> exact = new LinkedHashSet<>();
        List<String> wild = new ArrayList<>();
        for (String raw : allowedHosts == null || allowedHosts.isEmpty() ? DEFAULT_ALLOWED_HOSTS : allowedHosts) {
            if (raw == null) continue;
            String host = raw.trim().toLowerCase(Locale.ROOT);
            if (host.isEmpty()) continue;
            if (host.startsWith("*.")) wild.add(host.substring(1)); // ".itch.io"
            else exact.add(host);
        }
        this.exactHosts = Collections.unmodifiableSet(exact);
        this.suffixes = Collections.unmodifiableList(wild);
    }

    public static ExternalGameLinkPolicy defaults() { return new ExternalGameLinkPolicy(null); }

    /** 由配置串构建(逗号/空白分隔)。 */
    public static ExternalGameLinkPolicy fromConfig(String csv) {
        if (csv == null || csv.isBlank()) return defaults();
        List<String> hosts = new ArrayList<>();
        for (String part : csv.split("[,\\s]+")) if (!part.isBlank()) hosts.add(part);
        return new ExternalGameLinkPolicy(hosts);
    }

    public record Accepted(URI uri, String host) {
        public String url() { return uri.toASCIIString(); }
    }

    public static final class Rejected extends RuntimeException {
        private final String code;
        public Rejected(String code, String message) { super(message); this.code = code; }
        public String getCode() { return code; }
    }

    public Accepted check(String url) {
        if (url == null || url.isBlank()) throw new Rejected("LINK_MISSING", "请填写游戏链接");
        String trimmed = url.trim();
        if (trimmed.length() > MAX_URL_LENGTH) throw new Rejected("LINK_TOO_LONG", "链接过长");
        if (trimmed.chars().anyMatch(c -> c <= 0x20 || c == 0x7f)) throw new Rejected("LINK_INVALID", "链接含空白或控制字符");
        URI uri;
        try {
            uri = new URI(trimmed);
        } catch (URISyntaxException e) {
            throw new Rejected("LINK_INVALID", "链接格式无效");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"https".equals(scheme)) throw new Rejected("LINK_SCHEME", "只接受 https 链接");
        if (uri.getRawUserInfo() != null) throw new Rejected("LINK_USERINFO", "链接不能包含账号信息");
        String rawHost = uri.getHost();
        if (rawHost == null || rawHost.isEmpty()) throw new Rejected("LINK_INVALID", "链接缺少主机名");
        if (uri.getPort() != -1 && uri.getPort() != 443) throw new Rejected("LINK_PORT", "链接不能指定非标准端口");
        if (rawHost.startsWith("[") || rawHost.contains(":")) throw new Rejected("LINK_HOST", "不接受 IP 地址或本机地址");
        String host;
        try {
            host = IDN.toASCII(rawHost.endsWith(".") ? rawHost.substring(0, rawHost.length() - 1) : rawHost,
                    IDN.USE_STD3_ASCII_RULES).toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException e) {
            throw new Rejected("LINK_INVALID", "主机名无效");
        }
        if (isIpLiteral(host) || "localhost".equals(host) || host.endsWith(".localhost") || !host.contains(".")) {
            throw new Rejected("LINK_HOST", "不接受 IP 地址或本机地址");
        }
        String path = uri.getRawPath() == null ? "" : uri.getRawPath();
        for (String segment : path.split("/")) {
            if ("..".equals(segment) || "%2e%2e".equalsIgnoreCase(segment)) throw new Rejected("LINK_INVALID", "链接路径非法");
        }
        if (!allowed(host)) throw new Rejected("LINK_HOST_NOT_ALLOWED", "该网站不在可链接的游戏平台白名单内:" + host);
        return new Accepted(uri, host);
    }

    public boolean allowed(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(Locale.ROOT);
        if (exactHosts.contains(h)) return true;
        for (String suffix : suffixes) {
            if (h.endsWith(suffix) && h.length() > suffix.length()) return true;
        }
        return false;
    }

    public List<String> describe() {
        List<String> out = new ArrayList<>(exactHosts);
        for (String s : suffixes) out.add("*" + s);
        return out;
    }

    static boolean isIpLiteral(String host) {
        if (host.startsWith("[") || host.contains(":")) return true;          // IPv6
        return host.matches("[0-9.]+") || host.matches("0x[0-9a-f.x]+");      // IPv4 / 十六进制写法
    }
}
