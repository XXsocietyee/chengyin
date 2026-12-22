package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.externalgame.ExternalGameService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.io.IOException;
import java.util.function.Supplier;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * 外部小游戏(H5 / Cocos Web 构建)作者投稿与玩家目录。合同见 App {@code Core/ExternalGameReviewClient.swift}。
 * 只收免费游戏;服务端重做全部包校验({@code ExternalGamePackageValidator}),客户端校验不作数。
 */
@Tag(name = "外部小游戏投稿与目录")
@RestController
@RequestMapping("/api/external-game")
public class ApiExternalGameController extends BaseController {
    private final ExternalGameService service;

    public ApiExternalGameController(ExternalGameService service) { this.service = service; }

    public record CancelRequest(String requestId) { }
    public record TemplateLinkRequest(Long templateId) { }
    public record ReportRequest(String requestId, String gameId, String version, String sha256, String reasonCode,
                                String detail, Boolean blocked) { }
    /** 业主 12-19 #50:链接外部游戏(url)或把已导入的 AR 模型发成 AR 场景(arModelId),二选一。 */
    public record LinkRequest(String requestId, String url, String gameKind, String gameId, String name,
                              String summary, String contentRating, String arModelId) {
        ExternalGameService.LinkSubmission toSubmission() {
            Long model;
            if (arModelId == null || arModelId.isBlank()) model = null;
            else if (arModelId.matches("[1-9][0-9]{0,18}")) model = Long.valueOf(arModelId);
            else throw new ServiceException("AR 模型参数无效", 400);
            return new ExternalGameService.LinkSubmission(url, gameKind, gameId, name, summary, contentRating, model);
        }
    }

    @Operation(summary = "游戏种类、来源、沙箱与链接白名单(业主 12-19 #50)")
    @GetMapping("/kinds")
    public AjaxResult kinds() {
        return call(() -> { principal(); return success(service.kinds()); });
    }

    @Operation(summary = "链接外部游戏 / AR 模型场景投稿(JSON: requestId, url|arModelId, gameKind, gameId?, name?, summary?, contentRating?)")
    @PostMapping("/submissions/link")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult submitLink(@RequestBody(required = false) LinkRequest request) {
        if (request == null) return new AjaxResult(400, "缺少投稿参数");
        return call(() -> service.submitLink(principal(), request.requestId(), request.toSubmission()));
    }

    @Operation(summary = "链接/AR 模型投稿被拒或撤回后重新提交")
    @PostMapping("/submissions/{id}/resubmit-link")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult resubmitLink(@PathVariable("id") Long id, @RequestBody(required = false) LinkRequest request) {
        if (request == null) return new AjaxResult(400, "缺少投稿参数");
        return call(() -> service.resubmitLink(principal(), id, request.requestId(), request.toSubmission()));
    }

    @Operation(summary = "已发布 AR 模型场景:按端取模型短时地址(target=IOS|MINI_PROGRAM)")
    @GetMapping("/catalog/{gameId}/ar-model")
    public AjaxResult catalogArModel(@PathVariable("gameId") String gameId, @RequestParam("target") String target) {
        return call(() -> { principal(); return success(service.catalogArModel(gameId, target)); });
    }

    @Operation(summary = "投稿游戏包(multipart: requestId, monetization=NONE, archive=游戏 JSON 包 ≤10MB, gameKind=HTML_PACKAGE|STORY_GAME)")
    @PostMapping("/submissions")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult submit(@RequestParam("requestId") String requestId,
                             @RequestParam(value = "monetization", required = false) String monetization,
                             @RequestParam("archive") MultipartFile archive,
                             @RequestParam(value = "gameKind", required = false) String gameKind) {
        return call(() -> service.submit(principal(), requestId, monetization, bytes(archive), gameKind));
    }

    /** 源码兼容(旧三参调用者/测试)。 */
    public AjaxResult submit(String requestId, String monetization, MultipartFile archive) {
        return submit(requestId, monetization, archive, null);
    }

    @Operation(summary = "我的投稿(分页：limit, cursor)")
    @GetMapping("/submissions/mine")
    public AjaxResult mine(@RequestParam(value = "cursor", required = false) String cursor,
                           @RequestParam(value = "limit", required = false) Integer limit) {
        return call(() -> success(service.mine(principal(), cursor, limit)));
    }

    @Operation(summary = "投稿详情(仅作者本人)")
    @GetMapping("/submissions/{id}")
    public AjaxResult detail(@PathVariable("id") Long id) {
        return call(() -> success(service.detail(principal(), id)));
    }

    @Operation(summary = "撤回待审核投稿")
    @PostMapping("/submissions/{id}/cancel")
    public AjaxResult cancel(@PathVariable("id") Long id, @RequestBody(required = false) CancelRequest request) {
        if (request == null) return new AjaxResult(400, "缺少 requestId");
        return call(() -> service.cancel(principal(), id, request.requestId()));
    }

    @Operation(summary = "被拒/已撤回后重新提交新包")
    @PostMapping("/submissions/{id}/resubmit")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult resubmit(@PathVariable("id") Long id, @RequestParam("requestId") String requestId,
                               @RequestParam(value = "monetization", required = false) String monetization,
                               @RequestParam("archive") MultipartFile archive) {
        return call(() -> service.resubmit(principal(), id, requestId, monetization, bytes(archive)));
    }

    @Operation(summary = "发布审核通过的版本到目录(同一游戏旧版本自动下架)")
    @PostMapping("/submissions/{id}/publish")
    public AjaxResult publish(@PathVariable("id") Long id) {
        return call(() -> success(service.publish(principal(), id)));
    }

    @Operation(summary = "关联到本人模板(templateId=null 解除)")
    @PostMapping("/submissions/{id}/template")
    public AjaxResult linkTemplate(@PathVariable("id") Long id, @RequestBody(required = false) TemplateLinkRequest request) {
        return call(() -> success(service.linkTemplate(principal(), id, request == null ? null : request.templateId())));
    }

    @Operation(summary = "已发布目录(分页：limit, cursor)")
    @GetMapping("/catalog")
    public AjaxResult catalog(@RequestParam(value = "cursor", required = false) String cursor,
                              @RequestParam(value = "limit", required = false) Integer limit) {
        return call(() -> success(service.catalog(cursor, limit)));
    }

    @Operation(summary = "目录详情")
    @GetMapping("/catalog/{gameId}")
    public AjaxResult catalogDetail(@PathVariable("gameId") String gameId) {
        return call(() -> success(service.catalogDetail(gameId)));
    }

    @Operation(summary = "下载已发布包(manifest.signature 为服务端 Ed25519 签名)")
    @GetMapping("/catalog/{gameId}/package")
    public ResponseEntity<?> download(@PathVariable("gameId") String gameId,
                                      @RequestParam(value = "v", required = false) Long version) {
        try {
            principal();
            return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(service.packageBytes(gameId, version));
        } catch (ServiceException e) {
            int code = e.getCode() == null ? 500 : e.getCode();
            return ResponseEntity.status(code).body(new AjaxResult(code, e.getMessage()));
        }
    }

    @Operation(summary = "包签名公钥(Ed25519,32 字节 base64)")
    @GetMapping("/signing-key")
    public AjaxResult signingKey() {
        return success(service.signingKey());
    }

    @Operation(summary = "举报外部游戏")
    @PostMapping("/reports")
    public AjaxResult report(@RequestBody(required = false) ReportRequest request) {
        if (request == null) return new AjaxResult(400, "举报参数无效");
        return call(() -> success(service.report(principal(), request.requestId(), request.gameId(), request.version(),
                request.sha256(), request.reasonCode(), request.detail(), Boolean.TRUE.equals(request.blocked()))));
    }

    private Long principal() {
        Long id;
        try { id = getAppUserId(); } catch (Exception e) { id = null; }
        if (id == null || id <= 0) throw new ServiceException("请先登录", 401);
        return id;
    }

    private static byte[] bytes(MultipartFile file) {
        if (file == null || file.isEmpty()) throw new ServiceException("游戏包为空", 400);
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new ServiceException("游戏包读取失败", 400);
        }
    }

    private static AjaxResult call(Supplier<AjaxResult> action) {
        try {
            return action.get();
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
