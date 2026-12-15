package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.NativeBlacklistService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/native/blacklist")
public class ApiNativeBlacklistController extends BaseController {
    private final NativeBlacklistService service;

    public ApiNativeBlacklistController(NativeBlacklistService service) {
        this.service = service;
    }

    @GetMapping("/list")
    public AjaxResult list(@RequestParam long cursor) {
        return success(service.list(getAppUserId(), cursor));
    }

    @GetMapping("/current")
    public AjaxResult current(@RequestParam("peer_id") long peer) {
        return success(service.current(getAppUserId(), peer));
    }

    @GetMapping("/receipt")
    public AjaxResult receipt(@RequestParam("peer_id") long peer, @RequestParam("expected_block_id") long expected,
                              @RequestParam("request_id") String requestId) {
        return success(service.receipt(getAppUserId(), peer, expected, requestId));
    }

    @PostMapping(value = "/unblock", consumes = "application/json")
    public AjaxResult unblock(@RequestBody Map<String, Object> command,
                              @RequestHeader("X-Audit-Log-Reason") String reason) {
        return service.resolve(getAppUserId(), command, reason, false);
    }

    @PostMapping(value = "/settle", consumes = "application/json")
    public AjaxResult settle(@RequestBody Map<String, Object> command,
                             @RequestHeader("X-Audit-Log-Reason") String reason) {
        return service.resolve(getAppUserId(), command, reason, true);
    }
}
