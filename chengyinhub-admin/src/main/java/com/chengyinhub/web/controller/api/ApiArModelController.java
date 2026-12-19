package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.armodel.ArModelImportService;
import com.chengyinhub.business.service.support.armodel.ArModelInspector;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.io.InputStream;
import java.util.function.Supplier;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * AR 模型导入(业主 2026-12-19 #16 / #51)。支持 USDZ / GLB / glTF / Reality / OBJ / FBX / STL,
 * 服务端校验(50 MB、30 万面)后为 iOS 准备 USDZ、为小程序准备 ≤10 MB 的 GLB。
 *
 * <p>大文件走 PUT 原始字节(application/octet-stream,≤50 MB),不受全局 multipart 10 MB 限制;
 * 小程序 wx.uploadFile 走 POST multipart(≤10 MB,正好覆盖小程序 GLB 上限)。
 */
@Tag(name = "AR 模型导入")
@RestController
@RequestMapping("/api/ar-model")
public class ApiArModelController extends BaseController {
    private final ArModelImportService service;

    public ApiArModelController(ArModelImportService service) { this.service = service; }

    @Operation(summary = "支持的格式与限制")
    @GetMapping("/formats")
    public AjaxResult formats() {
        return success(ArModelImportService.formats());
    }

    @Operation(summary = "导入模型(原始字节 ≤50MB;query: requestId, fileName)")
    @PutMapping(value = "/imports", consumes = MediaType.APPLICATION_OCTET_STREAM_VALUE)
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult importRaw(@RequestParam("requestId") String requestId, @RequestParam("fileName") String fileName,
                                HttpServletRequest request) {
        return call(() -> service.importModel(principal(), requestId, fileName, readBody(request)));
    }

    @Operation(summary = "导入模型(multipart: requestId, file ≤10MB,小程序 wx.uploadFile 用)")
    @PostMapping("/imports")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult importMultipart(@RequestParam("requestId") String requestId, @RequestParam("file") MultipartFile file) {
        return call(() -> {
            if (file == null || file.isEmpty()) throw new ServiceException("模型文件为空", 400);
            try {
                return service.importModel(principal(), requestId, file.getOriginalFilename(), file.getBytes());
            } catch (IOException e) {
                throw new ServiceException("模型文件读取失败", 400);
            }
        });
    }

    @Operation(summary = "我的导入(分页: cursor, limit)")
    @GetMapping("/imports/mine")
    public AjaxResult mine(@RequestParam(value = "cursor", required = false) String cursor,
                           @RequestParam(value = "limit", required = false) Integer limit) {
        return call(() -> success(service.mine(principal(), cursor, limit)));
    }

    @Operation(summary = "导入详情(本人):各端版本状态")
    @GetMapping("/imports/{id}")
    public AjaxResult detail(@PathVariable("id") Long id) {
        return call(() -> success(service.detail(principal(), id)));
    }

    @Operation(summary = "取某端 READY 版本的短时地址(本人;target=IOS|MINI_PROGRAM)")
    @GetMapping("/imports/{id}/variants/{target}")
    public AjaxResult variant(@PathVariable("id") Long id, @PathVariable("target") String target) {
        return call(() -> success(service.variantUrl(principal(), id, target)));
    }

    static byte[] readBody(HttpServletRequest request) {
        long declared = request.getContentLengthLong();
        if (declared > ArModelInspector.APP_MAX_BYTES) throw new ServiceException("模型文件超过 50 MB", 413);
        try (InputStream in = request.getInputStream()) {
            byte[] bytes = in.readNBytes((int) ArModelInspector.APP_MAX_BYTES + 1);
            if (bytes.length > ArModelInspector.APP_MAX_BYTES) throw new ServiceException("模型文件超过 50 MB", 413);
            if (bytes.length == 0) throw new ServiceException("模型文件为空", 400);
            return bytes;
        } catch (IOException e) {
            throw new ServiceException("模型文件读取失败", 400);
        }
    }

    private Long principal() {
        Long id;
        try { id = getAppUserId(); } catch (Exception e) { id = null; }
        if (id == null || id <= 0) throw new ServiceException("请先登录", 401);
        return id;
    }

    private static AjaxResult call(Supplier<AjaxResult> action) {
        try {
            return action.get();
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
