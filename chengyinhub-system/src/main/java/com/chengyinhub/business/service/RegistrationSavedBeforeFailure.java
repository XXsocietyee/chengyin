package com.chengyinhub.business.service;

/**
 * QA-533:报名单已提交落库之后,收尾步骤(零元确认、支付就绪、重放资料复核、发起支付等)失败时,
 * 以 suppressed 的形式挂在原异常上的标记。原异常的类型、code 与文案都不变,既有 catch 照旧生效;
 * 报名控制器据此在答复里补 registrationId,让客户端知道单已在,用同一 requestId 再发即可续上。
 */
public final class RegistrationSavedBeforeFailure extends RuntimeException {
    private static final long serialVersionUID = 1L;

    private final Long registrationId;

    private RegistrationSavedBeforeFailure(Long registrationId) {
        super("报名已落库 registrationId=" + registrationId, null, false, false);
        this.registrationId = registrationId;
    }

    /** 给原异常挂上已落库的单号并原样返回;单号为空或已挂过则不动。 */
    public static <T extends RuntimeException> T attach(T failure, Long registrationId) {
        if (failure != null && registrationId != null && registrationIdOf(failure) == null) {
            failure.addSuppressed(new RegistrationSavedBeforeFailure(registrationId));
        }
        return failure;
    }

    /** 失败发生前已落库的报名单号;落库前的失败返回 null。 */
    public static Long registrationIdOf(Throwable failure) {
        if (failure == null) {
            return null;
        }
        for (Throwable suppressed : failure.getSuppressed()) {
            if (suppressed instanceof RegistrationSavedBeforeFailure) {
                return ((RegistrationSavedBeforeFailure) suppressed).registrationId;
            }
        }
        return null;
    }
}
