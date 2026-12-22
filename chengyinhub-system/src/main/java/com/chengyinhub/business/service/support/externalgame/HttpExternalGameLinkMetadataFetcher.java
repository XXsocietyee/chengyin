package com.chengyinhub.business.service.support.externalgame;

import java.io.IOException;
import java.io.InputStream;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * 链接游戏元数据抓取(防 SSRF):
 * <ul>
 *   <li>只抓已过 {@link ExternalGameLinkPolicy} 的 https 白名单主机;</li>
 *   <li>解析 DNS,任一地址落在回环/内网/链路本地/组播/CGNAT/ULA 即拒;</li>
 *   <li>不自动跟随跳转，手动最多 3 跳，每跳重新过白名单与 DNS 检查;</li>
 *   <li>连接 + 读取共 5 秒，正文最多读 512 KB,只解析 text/html;</li>
 *   <li>不带 Cookie / 凭据，User-Agent 为通用客户端名。</li>
 * </ul>
 * 任何失败返回 UNAVAILABLE 并写原因，不影响投稿(人工审核兜底)。
 */
@Component
public class HttpExternalGameLinkMetadataFetcher implements ExternalGameLinkMetadataFetcher {
    static final int MAX_BODY_BYTES = 512 * 1024;
    static final int MAX_REDIRECTS = 3;
    static final Duration TIMEOUT = Duration.ofSeconds(5);

    private final ExternalGameLinkPolicy policy;
    private final HttpClient client;

    @org.springframework.beans.factory.annotation.Autowired
    public HttpExternalGameLinkMetadataFetcher(
            @org.springframework.beans.factory.annotation.Value("${chengyin.external-game.link.allowed-hosts:}") String allowedHosts) {
        this(ExternalGameLinkPolicy.fromConfig(allowedHosts));
    }

    HttpExternalGameLinkMetadataFetcher(ExternalGameLinkPolicy policy) {
        this.policy = policy;
        this.client = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER)
                .connectTimeout(TIMEOUT).build();
    }

    @Override
    public ExternalGameLinkMetadata fetch(ExternalGameLinkPolicy.Accepted link) {
        try {
            URI current = link.uri();
            for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
                ExternalGameLinkPolicy.Accepted checked = policy.check(current.toASCIIString());
                if (!publicAddressesOnly(checked.host())) return ExternalGameLinkMetadata.unavailable("PRIVATE_ADDRESS");
                HttpRequest request = HttpRequest.newBuilder(checked.uri()).timeout(TIMEOUT).GET()
                        .header("User-Agent", "Mozilla/5.0 (compatible; GameLinkPreview/1.0)")
                        .header("Accept", "text/html,application/xhtml+xml").build();
                HttpResponse<InputStream> response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
                int status = response.statusCode();
                if (status >= 300 && status < 400) {
                    response.body().close();
                    Optional<String> location = response.headers().firstValue("location");
                    if (location.isEmpty()) return ExternalGameLinkMetadata.unavailable("REDIRECT_WITHOUT_LOCATION");
                    current = checked.uri().resolve(location.get().trim());
                    continue;
                }
                String body;
                try (InputStream in = response.body()) {
                    body = new String(in.readNBytes(MAX_BODY_BYTES), StandardCharsets.UTF_8);
                }
                return parse(status, checked.url(), response.headers().map(), body);
            }
            return ExternalGameLinkMetadata.unavailable("TOO_MANY_REDIRECTS");
        } catch (ExternalGameLinkPolicy.Rejected rejected) {
            return ExternalGameLinkMetadata.unavailable("REDIRECT_" + rejected.getCode());
        } catch (UnknownHostException e) {
            return ExternalGameLinkMetadata.unavailable("DNS_FAILED");
        } catch (IOException e) {
            return ExternalGameLinkMetadata.unavailable("FETCH_FAILED");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return ExternalGameLinkMetadata.unavailable("INTERRUPTED");
        } catch (RuntimeException e) {
            return ExternalGameLinkMetadata.unavailable("FETCH_FAILED");
        }
    }

    static boolean publicAddressesOnly(String host) throws UnknownHostException {
        InetAddress[] addresses = InetAddress.getAllByName(host);
        if (addresses.length == 0) return false;
        for (InetAddress a : addresses) {
            if (!isPublic(a)) return false;
        }
        return true;
    }

    static boolean isPublic(InetAddress a) {
        if (a.isLoopbackAddress() || a.isAnyLocalAddress() || a.isLinkLocalAddress() || a.isSiteLocalAddress()
                || a.isMulticastAddress()) return false;
        byte[] b = a.getAddress();
        if (b.length == 4) {
            int first = b[0] & 0xff, second = b[1] & 0xff;
            if (first == 100 && second >= 64 && second <= 127) return false;   // CGNAT 100.64/10
            if (first == 0 || first >= 224) return false;
            if (first == 169 && second == 254) return false;
        }
        if (a instanceof Inet6Address && (b[0] & 0xfe) == 0xfc) return false;  // ULA fc00::/7
        return true;
    }

    private static final Pattern TITLE = Pattern.compile("<title[^>]*>(.*?)</title>", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    private static final Pattern META = Pattern.compile("<meta\\s+[^>]*>", Pattern.CASE_INSENSITIVE);
    private static final Pattern ATTR = Pattern.compile("([a-zA-Z:-]+)\\s*=\\s*(\"([^\"]*)\"|'([^']*)')");

    static ExternalGameLinkMetadata parse(int status, String finalUrl, Map<String, List<String>> headers, String body) {
        String contentType = header(headers, "content-type");
        boolean embeddable = embeddable(header(headers, "x-frame-options"), header(headers, "content-security-policy"));
        if (status < 200 || status >= 300) {
            return new ExternalGameLinkMetadata("UNAVAILABLE", status, finalUrl, contentType, null, null, null,
                    embeddable, "HTTP_" + status);
        }
        if (contentType != null && !contentType.toLowerCase(Locale.ROOT).contains("html")) {
            return new ExternalGameLinkMetadata("OK", status, finalUrl, contentType, null, null, null, embeddable,
                    "NOT_HTML");
        }
        String title = null, ogTitle = null, description = null, image = null;
        Matcher t = TITLE.matcher(body);
        if (t.find()) title = clean(t.group(1), 160);
        Matcher m = META.matcher(body);
        while (m.find()) {
            String key = null, content = null;
            Matcher a = ATTR.matcher(m.group());
            while (a.find()) {
                String name = a.group(1).toLowerCase(Locale.ROOT);
                String value = a.group(3) != null ? a.group(3) : a.group(4);
                if ("property".equals(name) || "name".equals(name)) key = value.toLowerCase(Locale.ROOT);
                else if ("content".equals(name)) content = value;
            }
            if (key == null || content == null) continue;
            switch (key) {
                case "og:title" -> ogTitle = clean(content, 160);
                case "og:description", "description" -> { if (description == null) description = clean(content, 500); }
                case "og:image" -> { if (image == null && content.trim().startsWith("https://")) image = clean(content, 1024); }
                default -> { }
            }
        }
        return new ExternalGameLinkMetadata("OK", status, finalUrl, contentType, ogTitle != null ? ogTitle : title,
                description, image, embeddable, null);
    }

    static boolean embeddable(String xFrameOptions, String csp) {
        if (xFrameOptions != null) {
            String v = xFrameOptions.trim().toUpperCase(Locale.ROOT);
            if (v.startsWith("DENY") || v.startsWith("SAMEORIGIN")) return false;
        }
        if (csp != null) {
            for (String directive : csp.split(";")) {
                String d = directive.trim().toLowerCase(Locale.ROOT);
                if (d.startsWith("frame-ancestors")) return d.replace("frame-ancestors", "").trim().equals("*");
            }
        }
        return true;
    }

    private static String header(Map<String, List<String>> headers, String name) {
        if (headers == null) return null;
        for (Map.Entry<String, List<String>> e : headers.entrySet()) {
            if (e.getKey() != null && e.getKey().equalsIgnoreCase(name) && e.getValue() != null && !e.getValue().isEmpty()) {
                return e.getValue().get(0);
            }
        }
        return null;
    }

    private static String clean(String raw, int max) {
        if (raw == null) return null;
        String text = raw.replaceAll("<[^>]*>", " ").replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
                .replace("&quot;", "\"").replace("&#39;", "'").replaceAll("\\s+", " ").trim();
        if (text.isEmpty()) return null;
        return text.codePointCount(0, text.length()) > max ? text.substring(0, text.offsetByCodePoints(0, max)) : text;
    }
}
