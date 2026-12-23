package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.DeregistrationVerification;
import com.chengyinhub.business.service.IPersonalDataCopyService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.compliance.ComplianceFeatureSwitches;
import com.chengyinhub.business.service.privacy.PersonalDataCopyCatalog;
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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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
 * 「下载我的数据副本」：申请（与账号注销同一套本人新鲜确认：MemberFreshProofService）、查状态、
 * 下载（7 天内、只限本人、只限做确认的那个登录会话、次数有限）。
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
    static final String PROOF_WECHAT_APP_FAILED = "DATA_COPY_PROOF_WECHAT_APP_FAILED";
    static final String METHOD_NOT_AVAILABLE = "DATA_COPY_METHOD_NOT_AVAILABLE";
    /** Apple 失败码 = 注销的 DEREGISTER_APPLE_* 换前缀，例如 DATA_COPY_APPLE_NONCE_USED。 */
    static final String APPLE_PREFIX = "DATA_COPY_";
    static final String INTERRUPTED = "DATA_COPY_INTERRUPTED";
    static final String CONTINUE_INVALID = "DATA_COPY_CONTINUE_INVALID";
    private static final Logger log = LoggerFactory.getLogger(ApiPersonalDataCopyController.class);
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

    /**
     * body：requestId，method（可选，须在 /status 的 availableMethods 里），以及该方式的证明：
     * smscode / wxcode（小程序 wx.login 或 iPhone App 微信授权）/ identityToken + rawNonce（Apple）。
     */
    @Operation(summary = "申请一份我的数据副本（需重新确认本人：短信 / 微信 / Apple）")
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
        String sessionKey = currentSessionKey();
        if (sessionKey == null) return coded("请先登录", LOGIN_REQUIRED);
        IPersonalDataCopyService.Status replay = copyService.findReplay(memberId, requestId, sessionKey);
        if (replay != null) return success(view(replay));
        UmsMember member = memberService.selectUmsMemberById(memberId);
        if (member == null) return coded("请先登录", LOGIN_REQUIRED);
        if (DeregistrationVerification.availableMethods(member).isEmpty()) {
            return coded("当前账号没有可用的本人确认方式", METHOD_NOT_AVAILABLE);
        }
        MemberFreshProofService.Outcome proof = freshProofService.verify(memberId, member,
                new MemberFreshProofService.Proof(text(body, "method"), text(body, "smscode"), text(body, "wxcode"),
                        text(body, "identityToken"), text(body, "rawNonce")),
                TrustedProxyIpResolver.resolve(http));
        AjaxResult refused = refusal(proof);
        if (refused != null) return refused;
        try {
            return success(view(copyService.request(memberId, requestId, sessionKey, proof.method())));
        } catch (PersonalDataCopyException e) {
            return coded(e.getMessage(), e.getErrorCode());
        }
    }

    /**
     * data：最近一次申请或 null（不变）。另在顶层回 verificationMethod / availableMethods（与注销 precheck 同名同义）：
     * availableMethods 为空时这个账号无法确认本人，App 应隐藏入口。
     */
    @Operation(summary = "我最近一次数据副本申请的状态，以及本账号能用的本人确认方式")
    @PostMapping("/status")
    public AjaxResult status() {
        if (!switches.personalDataCopyOn()) return coded("数据副本暂未开放", FEATURE_OFF);
        Long memberId = currentMemberId();
        if (memberId == null) return coded("请先登录", LOGIN_REQUIRED);
        IPersonalDataCopyService.Status status = copyService.status(memberId, currentSessionKey());
        UmsMember member = memberService.selectUmsMemberById(memberId);
        AjaxResult result = success(status == null ? null : view(status));
        result.put("verificationMethod", DeregistrationVerification.methodOf(member));
        result.put("availableMethods", DeregistrationVerification.availableMethods(member));
        return result;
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
        // 续下:上一份文件里的 continueFrom 原样带回来。先校验再占次数,写错不消耗下载。
        String fromSection = null;
        long fromId = 0L;
        Object continueFrom = body == null ? null : body.get("continueFrom");
        if (continueFrom != null) {
            Object section = continueFrom instanceof Map<?, ?> map ? map.get("section") : null;
            Object afterId = continueFrom instanceof Map<?, ?> map ? map.get("afterId") : null;
            if (!(section instanceof String key) || !PersonalDataCopyCatalog.isContinuableSection(key)
                    || !(afterId instanceof Number n) || n.longValue() < 0 || n.doubleValue() != n.longValue()) {
                writeResult(response, coded("续下的位置不对，请重新下载", CONTINUE_INVALID));
                return;
            }
            fromSection = key;
            fromId = n.longValue();
        }
        long requestId;
        try {
            requestId = copyService.openDownload(memberId, text(body, "requestNo"), currentSessionKey());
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
        try {
            copyService.writeCopy(memberId, response.getOutputStream(), fromSection, fromId);
            response.flushBuffer();
        } catch (IOException | RuntimeException interrupted) {
            // 连接断开或读库失败：文件没写完，退回这一次下载，会员可以再下。日志只记会员与异常类型，
            // 不记异常消息（可能带 SQL）、不记任何副本内容。异常不再往上抛，免得全局处理器把它连同堆栈写进错误日志。
            boolean refunded = refund(memberId, requestId);
            log.warn("data copy download interrupted member={} type={} refunded={}", memberId,
                    interrupted.getClass().getSimpleName(), refunded);
            if (!response.isCommitted()) {
                try {
                    response.reset();
                    writeResult(response, coded("下载中断，请重试", INTERRUPTED));
                } catch (IOException | RuntimeException clientGone) {
                    // 客户端已断开，没有人收这个回答。
                }
            }
        }
    }

    private boolean refund(Long memberId, long requestId) {
        try {
            copyService.refundDownload(memberId, requestId);
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** 本人确认失败时的回答；通过返回 null。错误码与注销一一对应，只换成 DATA_COPY_ 前缀。 */
    private AjaxResult refusal(MemberFreshProofService.Outcome proof) {
        switch (proof.result()) {
            case OK:
                return null;
            case METHOD_NOT_AVAILABLE:
                return coded(DeregistrationVerification.METHOD_NOT_AVAILABLE_MSG.replace("注销页", "数据副本页"),
                        METHOD_NOT_AVAILABLE);
            case SMS_FAILED:
                return coded("验证码输入有误", PROOF_SMS_FAILED);
            case WECHAT_APP_FAILED:
                return coded("微信身份确认失败，请重新确认本人", PROOF_WECHAT_APP_FAILED);
            case APPLE_FAILED:
                return coded(proof.apple().getMessage(),
                        APPLE_PREFIX + proof.apple().getErrorCode().substring("DEREGISTER_".length()));
            default:
                return coded("微信身份确认失败，请重新确认本人", PROOF_WECHAT_FAILED);
        }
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
        data.put("downloadableHere", status.downloadableHere());
        // 下载页提示语:App 与小程序显示同一句。
        data.put("notice", PersonalDataCopyCatalog.SAFETY_NOTICE);
        return data;
    }

    private static void writeResult(HttpServletResponse response, AjaxResult result) throws IOException {
        response.setStatus(200);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        // 用字节流而不是 getWriter():下载中断后改写错误回答时,getOutputStream() 已经被取过。
        response.getOutputStream().write(JSON.writeValueAsBytes(result));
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

    /** 当前登录会话的令牌标识（同一次登录内不变，续期也不变；重新登录 / 重装后是新的）。 */
    private String currentSessionKey() {
        try {
            String token = getLoginAppUser().getToken();
            return token == null || token.isBlank() ? null : token;
        } catch (Exception e) {
            return null;
        }
    }

    private static String text(Map<String, Object> body, String key) {
        Object value = body == null ? null : body.get(key);
        return value == null ? null : String.valueOf(value).trim();
    }
}
