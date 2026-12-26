package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.vo.LoginResponseVO;
import com.chengyinhub.common.constant.Constants;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.utils.ip.TrustedProxyIpResolver;
import com.chengyinhub.framework.web.service.PasswordSignInError;
import com.chengyinhub.framework.web.service.PasswordSignInException;
import com.chengyinhub.framework.web.service.PasswordSignInService;
import com.chengyinhub.framework.web.service.session.AppSessionDeviceLabels;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** 手机号 + 密码登录，契约见 docs/api/password-sign-in.md。 */
@RestController
@Tag(name = "密码登录")
@RequestMapping("/api")
public class ApiPasswordSignInController extends BaseController {
    private static final String SIGN_IN = "/login/password";

    private final PasswordSignInService service;

    public ApiPasswordSignInController(PasswordSignInService service) {
        this.service = service;
    }

    /** 不用 record、不写 toString：Spring 调试日志会打印请求体对象。 */
    public static class SignInBody {
        private String phone;
        private String password;
        /** 可选，登录设备列表用；建会话时清洗、限长，见 docs/api/session-devices.md。 */
        private String deviceName;
        private String systemVersion;

        public void setDeviceName(String deviceName) {
            this.deviceName = deviceName;
        }

        public void setSystemVersion(String systemVersion) {
            this.systemVersion = systemVersion;
        }

        public void setPhone(String phone) {
            this.phone = phone;
        }

        public void setPassword(String password) {
            this.password = password;
        }
    }

    /** 同 {@link SignInBody}，不可打印。 */
    public static class SetBody {
        private String code;
        private String password;

        public void setCode(String code) {
            this.code = code;
        }

        public void setPassword(String password) {
            this.password = password;
        }
    }

    @PostMapping(SIGN_IN)
    @Operation(summary = "手机号 + 密码登录")
    public AjaxResult signIn(@RequestBody SignInBody body, HttpServletRequest request) {
        request.setAttribute(AppSessionDeviceLabels.ATTR_DEVICE_NAME, body.deviceName);
        request.setAttribute(AppSessionDeviceLabels.ATTR_SYSTEM_VERSION, body.systemVersion);
        PasswordSignInService.SignedIn signedIn = service.signIn(body.phone, body.password,
                TrustedProxyIpResolver.resolve(request));
        return AjaxResult.success().put(Constants.TOKEN, signedIn.token())
                .put("data", LoginResponseVO.from(signedIn.member()));
    }

    @PostMapping("/user/login-password/status")
    @Operation(summary = "本人登录密码状态")
    public AjaxResult status() {
        return success(service.status(getAppUserId()));
    }

    @PostMapping("/user/login-password/send-code")
    @Operation(summary = "向本人已绑定手机号发送验证码")
    public AjaxResult sendCode(HttpServletRequest request) {
        return success(service.sendCode(getAppUserId(), TrustedProxyIpResolver.resolve(request)));
    }

    @PostMapping("/user/login-password/set")
    @Operation(summary = "设置或修改本人登录密码")
    public AjaxResult set(@RequestBody SetBody body, HttpServletRequest request) {
        return success(service.set(getLoginAppUser(), body.code, body.password,
                TrustedProxyIpResolver.resolve(request)));
    }

    @ExceptionHandler(PasswordSignInException.class)
    public AjaxResult failed(PasswordSignInException failure) {
        AjaxResult result = AjaxResult.error(failure.getMessage()).put("errorCode", failure.getErrorCode());
        return failure.getRetryAfterSeconds() > 0
                ? result.put("data", Map.of("retryAfterSeconds", failure.getRetryAfterSeconds())) : result;
    }

    /** 解析异常的消息会引用请求体片段，不能走会记日志的全局处理。 */
    @ExceptionHandler({HttpMessageNotReadableException.class, HttpMediaTypeNotSupportedException.class})
    public AjaxResult unreadable(HttpServletRequest request) {
        PasswordSignInError error = request.getRequestURI().endsWith(SIGN_IN)
                ? PasswordSignInError.PASSWORD_INCORRECT : PasswordSignInError.PASSWORD_INVALID;
        return failure(error, error.getMessage());
    }

    private static AjaxResult failure(PasswordSignInError error, String message) {
        return AjaxResult.error(message).put("errorCode", error.name());
    }
}
