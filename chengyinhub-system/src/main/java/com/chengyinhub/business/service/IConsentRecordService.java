package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.ConsentRecord;

public interface IConsentRecordService {
    int record(Long memberId, String docType, String docVersion, String scene,
               String eventType, String requestId, String ipAddress);

    int record(Long memberId, String docType, String docVersion, String scene,
               String scopeType, Long scopeId, String eventType, String requestId, String ipAddress);

    ConsentRecord byRequestId(Long memberId, String requestId);

    /** routes-v11 usage-records 开关 feature.flag.usageRecords(默认关)。 */
    boolean usageRecordsEnabled();

    /** 本人 app_launch 协议同意记录页(iOS UsageConsentEvidencePage)。契约:docs/api/usage-records.md */
    java.util.Map<String, Object> usageRecordPage(Long memberId, long beforeId);

    /** 本人一条同意记录及当时文档原文(iOS UsageConsentOriginalEvidence);不是本人或不存在为 null。 */
    java.util.Map<String, Object> usageRecordOriginal(Long memberId, String requestId);

    ConsentRecord latest(Long memberId, String docType, String scene);

    ConsentRecord latest(Long memberId, String docType, String scene, String scopeType, Long scopeId);

    /**
     * 按客户端展示的版本读最新态(仅无 scope 场景):最新行是 REVOKE 或已是该版本时返回最新行;
     * 否则返回最新撤回之后该版本的最新 AGREE;没有则仍返回最新行,让客户端看到别的版本后重新询问。
     */
    ConsentRecord latestForVersion(Long memberId, String docType, String scene, String docVersion);

    /** 最新事件必须是当前版本 AGREE；缺记录、旧版本或已撤回一律 false。 */
    boolean hasCurrentAgreement(Long memberId, String docType, String scene, String currentVersion);

    boolean hasCurrentAgreement(Long memberId, String docType, String scene,
                                String scopeType, Long scopeId, String currentVersion);
}
