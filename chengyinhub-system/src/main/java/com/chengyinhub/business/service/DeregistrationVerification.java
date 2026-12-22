package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.UmsMember;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * 账号注销的本人确认方式。precheck 回报的 verificationMethod / availableMethods 与 apply 实际要求的证明必须出自同一处,
 * 否则客户端按 precheck 准备的证明会被 apply 拒绝,或者 apply 接受了 precheck 没承诺的方式。
 *
 * <p>{@link #availableMethods}:账号能用的全部方式。绑定手机号时只有 SMS(别的证明永远不能代替手机号确认);
 * 没有手机号时按固定顺序 WECHAT(wx_open_id)→ WECHAT_APP(app_open_id)→ APPLE(apple_id)列出账号真实具备的每一种;
 * 都没有时为空。
 *
 * <p>{@link #methodOf}:老字段 verificationMethod,取 availableMethods 第一个,为空则 UNAVAILABLE(与此前完全一致)。
 * 老版本小程序只认识 SMS / WECHAT / UNAVAILABLE,其余值按 UNAVAILABLE 处理。
 *
 * <p>{@link #resolve}:apply 用。不带 method 时用 methodOf(旧行为);带 method 时必须在 availableMethods 里,否则返回 null(拒绝)。
 */
public final class DeregistrationVerification {

    public static final String SMS = "SMS";
    public static final String WECHAT = "WECHAT";
    public static final String WECHAT_APP = "WECHAT_APP";
    public static final String APPLE = "APPLE";
    public static final String UNAVAILABLE = "UNAVAILABLE";

    /** apply 带了账号不能用的 method 时的稳定错误码。 */
    public static final String METHOD_NOT_AVAILABLE_CODE = "DEREGISTER_METHOD_NOT_AVAILABLE";
    public static final String METHOD_NOT_AVAILABLE_MSG = "该确认方式不适用于当前账号，请重新进入注销页";

    private DeregistrationVerification() { }

    public static List<String> availableMethods(UmsMember member) {
        if (member == null) {
            return Collections.emptyList();
        }
        if (present(member.getPhone())) {
            return Collections.singletonList(SMS);
        }
        List<String> methods = new ArrayList<>(3);
        if (present(member.getWxOpenId())) {
            methods.add(WECHAT);
        }
        if (present(member.getAppOpenId())) {
            methods.add(WECHAT_APP);
        }
        if (present(member.getAppleId())) {
            methods.add(APPLE);
        }
        return Collections.unmodifiableList(methods);
    }

    public static String methodOf(UmsMember member) {
        List<String> methods = availableMethods(member);
        return methods.isEmpty() ? UNAVAILABLE : methods.get(0);
    }

    /**
     * apply 实际校验的方式。requested 为空(null / 空白)→ {@link #methodOf}(旧行为,含 UNAVAILABLE);
     * 否则(忽略首尾空白与大小写)必须属于 {@link #availableMethods},不属于返回 null,调用方须拒绝且不做任何改动。
     */
    public static String resolve(UmsMember member, String requested) {
        if (!present(requested)) {
            return methodOf(member);
        }
        String normalized = requested.trim().toUpperCase(Locale.ROOT);
        return availableMethods(member).contains(normalized) ? normalized : null;
    }

    private static boolean present(String value) {
        return value != null && !value.trim().isEmpty();
    }
}
