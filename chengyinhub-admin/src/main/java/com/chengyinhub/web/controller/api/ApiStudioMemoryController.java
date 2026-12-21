package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioFinishCardService;
import com.chengyinhub.business.service.support.StudioMemoryService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.MapperFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.function.BiFunction;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/studio/memory")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioMemoryController extends BaseController {
    private static final ObjectMapper JSON = new ObjectMapper()
            .enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
            .disable(MapperFeature.ALLOW_COERCION_OF_SCALARS);
    private final StudioMemoryService service;

    private final StudioFinishCardService cards;

    public ApiStudioMemoryController(StudioMemoryService service, StudioFinishCardService cards) {
        this.service = service;
        this.cards = cards;
    }

    @PostMapping(path = "/read", consumes = "application/json")
    @RateLimiter(time = 60, count = 45, limitType = LimitType.MEMBER)
    public AjaxResult read(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioMemoryService.Read.class, service::read);
    }

    @PostMapping(path = "/remember", consumes = "application/json")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult remember(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioMemoryService.Save.class, service::remember);
    }

    @PostMapping(path = "/clear", consumes = "application/json")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult clear(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioMemoryService.Clear.class, service::clear);
    }

    @PostMapping(path = "/save-card", consumes = "application/json")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult saveCard(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioFinishCardService.Save.class, cards::save);
    }

    @PostMapping(path = "/cards", consumes = "application/json")
    @RateLimiter(time = 60, count = 45, limitType = LimitType.MEMBER)
    public AjaxResult cards(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioFinishCardService.Read.class, cards::read);
    }

    @PostMapping(path = "/remove-card", consumes = "application/json")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult removeCard(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioFinishCardService.Remove.class, cards::remove);
    }

    @PostMapping(path = "/share-card", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult shareCard(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioFinishCardService.Change.class, cards::share);
    }

    @PostMapping(path = "/revoke-card", consumes = "application/json")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult revokeCard(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioFinishCardService.Change.class, cards::revoke);
    }

    // Fragment stays out of URLs in proxy logs. The browser sends it only to this same GET in a header.
    @GetMapping("/preview")
    @RateLimiter(time = 60, count = 90, limitType = LimitType.IP)
    public void preview(HttpServletRequest request, HttpServletResponse response) throws IOException {
        response.setHeader("Cache-Control", "private, no-store");
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
        String token = request.getHeader("X-Studio-Preview");
        if (request.getQueryString() != null ||
                java.util.Collections.list(request.getHeaders("X-Studio-Preview")).size() > 1) {
            response.setStatus(404);
            return;
        }
        if (token != null) {
            var counts = cards.preview(token);
            if (counts == null) {
                response.setStatus(404);
                return;
            }
            response.setContentType("application/json");
            JSON.writeValue(response.getOutputStream(), success(counts));
            return;
        }
        String nonce = java.util.UUID.randomUUID().toString();
        response.setContentType("text/html;charset=UTF-8");
        response.setHeader("Content-Security-Policy", "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; "
                + "form-action 'none'; connect-src 'self'; script-src 'nonce-" + nonce + "'");
        response.getWriter().write("""
                <!doctype html><html lang="zh-CN"><meta charset="utf-8">
                <meta name="viewport" content="width=device-width,initial-scale=1">
                <meta name="referrer" content="no-referrer"><title>通关凭证</title>
                <main><h1>通关凭证</h1><p role="status" id="counts">请通过完整分享链接打开。</p>
                <button id="refresh" hidden>重新核对</button>
                <small>仅展示队伍完成记录 · 功能测试 · 待 UI 设计</small></main>
                <script nonce="%s">
                (() => {
                    const node = document.getElementById("counts");
                    const refresh = document.getElementById("refresh");
                    let key, active, timer;
                    function openLink() {
                        const next = location.hash.slice(1);
                        key = /^[A-Za-z0-9_-]{43}$/.test(next) ? next : null;
                        clear();
                        history.replaceState(null, "", location.pathname);
                        verify();
                    }
                    function clear(message = "请重新核对凭证。") {
                        active?.abort();
                        active = null;
                        clearTimeout(timer);
                        node.textContent = key ? message : "请通过完整分享链接打开。";
                        refresh.hidden = !key;
                    }
                    async function verify() {
                        if (!key || document.hidden || active) return;
                        const check = active = new AbortController();
                        refresh.hidden = true;
                        node.textContent = "正在核对凭证…";
                        timer = setTimeout(() => clear("核对超时，请重试。"), 10000);
                        try {
                            const response = await fetch(location.pathname, {headers: {"X-Studio-Preview": key},
                                credentials: "omit", redirect: "error", mode: "same-origin", cache: "no-store",
                                referrerPolicy: "no-referrer", signal: check.signal});
                            const result = response.ok ? await response.json() : null;
                            if (active !== check) return;
                            const data = result?.data;
                            if (result?.code !== 200 || !data || Object.keys(data).length !== 3 ||
                                ![data.stages, data.partners, data.decisions].every(n => Number.isInteger(n) && n >= 0 && n <= 128)
                                || !data.stages || data.partners + data.decisions > data.stages) {
                                return clear("链接无效、已过期或已撤回。");
                            }
                            clearTimeout(timer);
                            node.textContent = "完成 " + data.stages + " 场，合作 " + data.partners
                                + " 次，经历 " + data.decisions + " 次分支。";
                            timer = setTimeout(() => clear(), 60000);
                        } catch {
                            if (active === check) clear("未能核对凭证，请重试。");
                        }
                    }
                    refresh.addEventListener("click", verify);
                    addEventListener("hashchange", openLink);
                    addEventListener("pagehide", () => clear());
                    addEventListener("pageshow", event => { if (event.persisted) verify(); });
                    document.addEventListener("visibilitychange", () => document.hidden ? clear() : verify());
                    openLink();
                })();
                </script></html>
                """.formatted(nonce));
    }

    private <T> AjaxResult invoke(HttpServletRequest request, HttpServletResponse response, Class<T> type,
                                  BiFunction<Long, T, ?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
            byte[] body = request.getInputStream().readNBytes(1025);
            if (body.length > 1024) return new AjaxResult(413, "工作室请求过长");
            T input = JSON.readValue(body, type);
            if (input == null) return new AjaxResult(400, "工作室请求无效");
            return success(action.apply(member, input));
        } catch (IOException ignored) {
            return new AjaxResult(400, "工作室请求无效");
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
