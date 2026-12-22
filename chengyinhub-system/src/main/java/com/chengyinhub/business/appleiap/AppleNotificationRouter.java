package com.chengyinhub.business.appleiap;

import com.chengyinhub.business.platformpass.ApplePassService;
import com.chengyinhub.business.platformpass.PlatformPassException;
import org.springframework.stereotype.Service;
import java.util.Map;
import java.util.Set;

/**
 * Apple allows one notification address per app and environment. Passes are handled here by product;
 * everything else goes to creator goods, whose own verification and settings stay unchanged.
 */
@Service
public class AppleNotificationRouter {
    private static final Set<String> USED = Set.of("ONE_TIME_CHARGE", "REFUND", "REVOKE", "REFUND_REVERSED");
    private final ApplePassService passes;
    private final WorkshopAppleIapService workshop;

    public AppleNotificationRouter(ApplePassService passes, WorkshopAppleIapService workshop) {
        this.passes = passes; this.workshop = workshop;
    }

    public Map<String, Object> route(String raw) {
        ApplePassService.Message message = null;
        if (passes.isConfigured()) {
            try { message = passes.open(raw); }
            catch (PlatformPassException e) {
                if (e.getHttpStatus() == 503) throw failure(e);
                // Not verifiable with the pass settings: creator goods decides with its own, as before.
            }
        }
        if (message == null) return workshop.notification(raw);
        if (message.type() == null || !USED.contains(message.type())) return Map.of("state", "IGNORED");
        try { if (passes.owns(message)) return Map.of("state", passes.apply(message)); }
        catch (PlatformPassException e) { throw failure(e); }
        return workshop.notification(raw);
    }

    /** Non-2xx, so Apple sends the message again. */
    private static RuntimeException failure(PlatformPassException e) {
        return AppleSignedData.error(e.getReasonCode(), 503);
    }
}
