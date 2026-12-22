package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.IPersonalDataCopyService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.compliance.ComplianceFeatureSwitches;
import com.chengyinhub.business.service.privacy.PersonalDataCopyException;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.utils.ip.TrustedProxyIpResolver;
import com.chengyinhub.framework.web.service.MemberFreshProofService;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 「下载我的数据副本」：申请（需要像账号注销一样的本人新鲜确认）、查状态、下载（7 天内、只限本人、次数有限）。
 * 开关 feature.flag.personalDataCopy 缺省关闭。合同与完整表清单：docs/api/personal-data-copy.md。
 */
@RestController
@Tag(name = "隐私-数据副本")
@RequestMapping("/api/privacy/data-copy")
public class ApiPersonalDataCopyController extends BaseController {
    static final String FEATURE_OFF = "DATA_COPY_FEATURE_OFF";
    static final String LOGIN_REQUIRED = "DATA_COPY_LOGIN_REQUIRED";
    static final String REQUEST_ID_INVALID = "DATA_COPY_REQUEST_ID_INVALID";
    static final String PROOF_SMS_FAILED = "DATA_COPY_PROOF_SMS_FAILED";
    static final String PROOF_WECHAT_FAILED = "DATA_COPY_PROOF_WECHAT_FAILED";
    private static final Pattern CLIENT_REQUEST_ID = Pattern.compile("[A-Za-z0-9_-]{8,64}");
    private static final ObjectMapper JSON = new ObjectMapper();

    private final IPersonalDataCopyService copyService;
    private final IUmsMemberService memberService;
    private final MemberFreshProofService freshProofService;
    private final ComplianceFeatureSwitches switches;

    public ApiPersonalDataCopyController(IPersonalDataCopyService copyService, IUmsMemberService memberService,
                                         MemberFreshProofService freshProofService,
                                         ComplianceFeatureSwitches switches) {
        this.copyService = copyService;
        this.memberService = memberService;
        this.freshProofService = freshProofService;
        this.switches = switches;
    }

    @Operation(summary = "申请一份我的数据副本（需短信或微信重新确认本人）")
    @PostMapping("/request")
    @RateLimiter(time = 60, count = 5, limitType = LimitType.MEMBER)
    public AjaxResult request(@RequestBody(required = false) Map<String, Object> body, HttpServletRequest http) {
        if (!switches.personalDataCopyOn()) return coded("数据副本暂未开放", FEATURE_OFF);
        Long memberId = currentMemberId();
        if (memberId == null) return coded("请先登录", LOGIN_REQUIRED);
        String requestId = text(body, "requestId");
        if (requestId == null || !CLIENT_REQUEST_ID.matcher(requestId).matches()) {
            return coded("请求标识不合法", REQUEST_ID_INVALID);
        }
        // 首次提交已生效但回包丢失：验证码已被消费，重试回放同一申请，不再要求确认、不产生新写入。
        IPersonalDataCopyService.Status replay = copyService.findReplay(memberId, requestId);
        if (replay != null) return success(view(replay));
        UmsMember member = memberService.selectUmsMemberById(memberId);
        if (member == null) return coded("请先登录", LOGIN_REQUIRED);
        MemberFreshProofService.Result proof = freshProofService.verify(memberId, member,
                text(body, "smscode"), text(body, "wxcode"), TrustedProxyIpResolver.resolve(http));
        if (proof == MemberFreshProofService.Result.SMS_FAILED) return coded("验证码输入有误", PROOF_SMS_FAILED);
        if (proof != MemberFreshProofService.Result.OK) {
            return coded("微信身份确认失败，请重新确认本人", PROOF_WECHAT_FAILED);
        }
        try {
            return success(view(copyService.request(memberId, requestId)));
        } catch (PersonalDataCopyException e) {
            return coded(e.getMessage(), e.getErrorCode());
        }
    }

    @Operation(summary = "我最近一次数据副本申请的状态")
    @PostMapping("/status")
    public AjaxResult status() {
        if (!switches.personalDataCopyOn()) return coded("数据副本暂未开放", FEATURE_OFF);
        Long memberId = currentMemberId();
        if (memberId == null) return coded("请先登录", LOGIN_REQUIRED);
        IPersonalDataCopyService.Status status = copyService.status(memberId);
        return success(status == null ? null : view(status));
    }

    /** 成功时直接写出 JSON 文件（Content-Disposition: attachment）；失败时写普通 AjaxResult（带 errorCode）。 */
    @Operation(summary = "下载我的数据副本（一个 JSON 文件）")
    @PostMapping("/download")
    @RateLimiter(time = 60, count = 5, limitType = LimitType.MEMBER)
    public void download(@RequestBody(required = false) Map<String, Object> body, HttpServletResponse response)
            throws IOException {
        if (!switches.personalDataCopyOn()) {
            writeResult(response, coded("数据副本暂未开放", FEATURE_OFF));
            return;
        }
        Long memberId = currentMemberId();
        if (memberId == null) {
            writeResult(response, coded("请先登录", LOGIN_REQUIRED));
            return;
        }
        try {
            copyService.openDownload(memberId, text(body, "requestNo"));
        } catch (PersonalDataCopyException e) {
            writeResult(response, coded(e.getMessage(), e.getErrorCode()));
            return;
        }
        response.setStatus(200);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("Content-Disposition", "attachment; filename=\"chengyin-my-data-"
                + LocalDate.now(ZoneId.of("Asia/Shanghai")) + ".json\"");
        copyService.writeCopy(memberId, response.getOutputStream());
        response.flushBuffer();
    }

    private static Map<String, Object> view(IPersonalDataCopyService.Status status) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("requestNo", status.requestNo());
        data.put("state", status.state());
        data.put("requestedAt", status.requestedAt());
        data.put("expiresAt", status.expiresAt());
        data.put("maxDownloads", status.maxDownloads());
        data.put("downloadCount", status.downloadCount());
        data.put("downloadsLeft", status.downloadsLeft());
        return data;
    }

    private static void writeResult(HttpServletResponse response, AjaxResult result) throws IOException {
        response.setStatus(200);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write(JSON.writeValueAsString(result));
    }

    private AjaxResult coded(String message, String errorCode) {
        AjaxResult result = error(message);
        result.put("errorCode", errorCode);
        return result;
    }

    private Long currentMemberId() {
        try {
            Long memberId = getAppUserId();
            return memberId != null && memberId > 0 ? memberId : null;
        } catch (Exception e) {
            return null;
        }
    }

    private static String text(Map<String, Object> body, String key) {
        Object value = body == null ? null : body.get(key);
        return value == null ? null : String.valueOf(value).trim();
    }
}
