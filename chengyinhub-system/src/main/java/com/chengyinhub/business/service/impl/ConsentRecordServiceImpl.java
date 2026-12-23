package com.chengyinhub.business.service.impl;

import com.chengyinhub.common.annotation.CriticalPath;
import com.chengyinhub.common.observability.CriticalPathCode;
import com.chengyinhub.business.domain.ConsentRecord;
import com.chengyinhub.business.mapper.ConsentRecordMapper;
import com.chengyinhub.business.domain.AgreementDocument;
import com.chengyinhub.business.service.IAgreementDocumentService;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.system.service.ISysConfigService;
import com.chengyinhub.common.utils.StringUtils;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import org.springframework.transaction.annotation.Transactional;
import java.util.Objects;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class ConsentRecordServiceImpl implements IConsentRecordService {
    public static final String REQUEST_ID_CONFLICT_MESSAGE = "请求标识已用于其他同意事件";

    @Autowired
    private ConsentRecordMapper consentRecordMapper;

    @Autowired
    private IAgreementDocumentService agreementDocumentService;

    @Autowired
    private ISysConfigService configService;

    /** Withdrawing the voice agreement stops the person's voices in the same transaction. */
    @Autowired
    private com.chengyinhub.business.service.ai.NpcVoiceWithdrawalService voiceWithdrawal;

    public static final String USAGE_RECORDS_FLAG_KEY = "feature.flag.usageRecords";
    /** iOS UsageConsentEvidencePage 每页上限。 */
    public static final int USAGE_PAGE = 50;

    @Override
    @CriticalPath(value = CriticalPathCode.CP_CONSENT_WRITE_FAILED, op = "record")
    @Transactional(rollbackFor = Exception.class)
    public int record(Long memberId, String docType, String docVersion, String scene,
                      String eventType, String requestId, String ipAddress) {
        return record(memberId, docType, docVersion, scene, null, null,
                eventType, requestId, ipAddress);
    }

    @Override
    @CriticalPath(value = CriticalPathCode.CP_CONSENT_WRITE_FAILED, op = "record")
    @Transactional(rollbackFor = Exception.class)
    public int record(Long memberId, String docType, String docVersion, String scene,
                      String scopeType, Long scopeId, String eventType, String requestId, String ipAddress) {
        if (memberId == null || memberId <= 0 || StringUtils.isEmpty(docType) || StringUtils.isEmpty(docVersion)
                || StringUtils.isEmpty(scene) || StringUtils.isEmpty(requestId)
                || !("AGREE".equals(eventType) || "REVOKE".equals(eventType))
                || !validScope(scopeType, scopeId)) {
            throw new IllegalArgumentException("同意记录参数不合法");
        }
        if ("privacy_policy".equals(docType) && ("roam_location".equals(scene) || "home_city_location".equals(scene)))
            throw new IllegalArgumentException("定位授权必须校验当前状态");
        Date now = new Date();
        ConsentRecord record = new ConsentRecord();
        record.setMemberId(memberId);
        record.setDocType(docType);
        record.setDocVersion(docVersion);
        record.setScene(scene);
        record.setScopeType(scopeType);
        record.setScopeId(scopeId);
        record.setEventType(eventType);
        record.setRequestId(requestId);
        record.setIpAddress(ipAddress);
        record.setOccurredAt(now);
        record.setCreateTime(now);
        try {
            int inserted = consentRecordMapper.insertConsentRecord(record);
            stopVoicesOnWithdrawal(record);
            return inserted;
        } catch (DuplicateKeyException duplicate) {
            // 事件只追加；共享当前读既避开旧快照，也无需将重复插入的共享锁升级。
            ConsentRecord original = consentRecordMapper.selectByRequestIdForShare(requestId);
            if (original == null || !Objects.equals(original.getMemberId(), record.getMemberId())
                    || !Objects.equals(original.getDocType(), record.getDocType())
                    || !Objects.equals(original.getDocVersion(), record.getDocVersion())
                    || !Objects.equals(original.getScene(), record.getScene())
                    || !Objects.equals(original.getScopeType(), record.getScopeType())
                    || !Objects.equals(original.getScopeId(), record.getScopeId())
                    || !Objects.equals(original.getEventType(), record.getEventType())) {
                throw new ServiceException(REQUEST_ID_CONFLICT_MESSAGE, HttpStatus.CONFLICT);
            }
            // A replayed withdrawal runs the stop again: it changes nothing when already done.
            stopVoicesOnWithdrawal(record);
            return 0;
        }
    }

    /**
     * REVOKE of the voice agreement removes every voice this person recorded from all characters that use it.
     * Runs in this transaction: if the removal fails, the withdrawal is not saved either.
     */
    private void stopVoicesOnWithdrawal(ConsentRecord record) {
        if (!"REVOKE".equals(record.getEventType()) || !"voice_clone_processing".equals(record.getDocType())
                || !"merchant_voice".equals(record.getScene()) || record.getScopeType() != null) return;
        if (voiceWithdrawal == null) throw new IllegalStateException("声音停用服务不可用");
        voiceWithdrawal.withdraw(record.getMemberId());
    }

    @Override
    public ConsentRecord byRequestId(Long memberId, String requestId) {
        if (memberId == null || memberId <= 0 || StringUtils.isEmpty(requestId)) return null;
        return consentRecordMapper.selectByRequestId(memberId, requestId);
    }

    @Override
    public ConsentRecord latest(Long memberId, String docType, String scene) {
        if ("privacy_policy".equals(docType) && "roam_location".equals(scene))
            return consentRecordMapper.selectLatestRoamLocation(memberId);
        if ("privacy_policy".equals(docType) && "home_city_location".equals(scene))
            return consentRecordMapper.selectLatestLocation(memberId, scene);
        if ("privacy_policy".equals(docType) && "roam_presence".equals(scene))
            return consentRecordMapper.selectLatestRoamPresence(memberId);
        return consentRecordMapper.selectLatest(memberId, docType, scene);
    }

    @Override
    public ConsentRecord latestForVersion(Long memberId, String docType, String scene, String docVersion) {
        ConsentRecord newest = latest(memberId, docType, scene);
        if (newest == null || "REVOKE".equals(newest.getEventType()) || StringUtils.isEmpty(docVersion)
                || docVersion.equals(newest.getDocVersion()) || "roam_presence".equals(scene)) {
            return newest;
        }
        boolean byId = "privacy_policy".equals(docType)
                && ("roam_location".equals(scene) || "home_city_location".equals(scene));
        ConsentRecord agreed = consentRecordMapper.selectLatestAgreeOfVersion(memberId, docType, scene, docVersion, byId);
        return agreed != null ? agreed : newest;
    }

    @Override
    public ConsentRecord latest(Long memberId, String docType, String scene, String scopeType, Long scopeId) {
        if (!validScope(scopeType, scopeId)) return null;
        return consentRecordMapper.selectLatestScoped(memberId, docType, scene, scopeType, scopeId);
    }

    @Override
    public boolean hasCurrentAgreement(Long memberId, String docType, String scene, String currentVersion) {
        if (memberId == null || memberId <= 0 || StringUtils.isEmpty(docType)
                || StringUtils.isEmpty(scene) || StringUtils.isEmpty(currentVersion)) {
            return false;
        }
        ConsentRecord record = latest(memberId, docType, scene);
        return record != null && currentVersion.equals(record.getDocVersion())
                && "AGREE".equals(record.getEventType());
    }

    @Override
    public boolean hasCurrentAgreement(Long memberId, String docType, String scene,
                                       String scopeType, Long scopeId, String currentVersion) {
        if (memberId == null || memberId <= 0 || StringUtils.isEmpty(docType)
                || StringUtils.isEmpty(scene) || StringUtils.isEmpty(currentVersion)
                || !validScope(scopeType, scopeId)) {
            return false;
        }
        ConsentRecord record = latest(memberId, docType, scene, scopeType, scopeId);
        return record != null && currentVersion.equals(record.getDocVersion())
                && "AGREE".equals(record.getEventType());
    }

    private boolean validScope(String scopeType, Long scopeId) {
        if (scopeType == null && scopeId == null) return true;
        return "MERCHANT".equals(scopeType) && scopeId != null && scopeId > 0L;
    }
    @Override
    public boolean usageRecordsEnabled() {
        String v = configService.selectConfigByKey(USAGE_RECORDS_FLAG_KEY);
        return v != null && ("true".equalsIgnoreCase(v.trim()) || "1".equals(v.trim()));
    }

    @Override
    public Map<String, Object> usageRecordPage(Long memberId, long beforeId) {
        requireMember(memberId);
        if (beforeId < 0) {
            throw new IllegalArgumentException("分页游标不合法");
        }
        List<ConsentRecord> rows = consentRecordMapper.selectAppLaunchHistory(memberId, beforeId, USAGE_PAGE + 1);
        boolean more = rows.size() > USAGE_PAGE;
        if (more) {
            rows = rows.subList(0, USAGE_PAGE);
        }
        List<Map<String, Object>> items = new ArrayList<>();
        for (ConsentRecord r : rows) {
            items.add(usageItem(r));
        }
        Map<String, Object> page = usageEnvelope(memberId);
        page.put("items", items);
        page.put("nextBeforeId", more ? rows.get(rows.size() - 1).getId() : null);
        return page;
    }

    @Override
    public Map<String, Object> usageRecordOriginal(Long memberId, String requestId) {
        requireMember(memberId);
        ConsentRecord record = consentRecordMapper.selectAppLaunchByRequestId(memberId, requestId);
        if (record == null) {
            return null;
        }
        ConsentRecord latest = consentRecordMapper.selectLatest(memberId, record.getDocType(), "app_launch");
        Map<String, Object> view = usageEnvelope(memberId);
        view.put("record", usageItem(record));
        view.put("latestRecordId", latest == null ? null : latest.getId());
        view.put("document", sourceDocument(record));
        return view;
    }

    /** 同意记录里写的是 privacy_policy / user_service_agreement,协议文档表历史上用 privacy / user_agreement。 */
    static String agreementDocType(String consentDocType) {
        if ("privacy_policy".equals(consentDocType)) return "privacy";
        if ("user_service_agreement".equals(consentDocType)) return "user_agreement";
        return consentDocType;
    }

    Map<String, Object> sourceDocument(ConsentRecord record) {
        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("docType", record.getDocType());
        doc.put("version", record.getDocVersion());
        AgreementDocument found = agreementDocumentService.byTypeAndVersion(record.getDocType(), record.getDocVersion());
        String alias = agreementDocType(record.getDocType());
        if (found == null && !alias.equals(record.getDocType())) {
            found = agreementDocumentService.byTypeAndVersion(alias, record.getDocVersion());
        }
        String availability;
        if (found == null) {
            boolean anyVersion = agreementDocumentService.hasType(record.getDocType())
                    || (!alias.equals(record.getDocType()) && agreementDocumentService.hasType(alias));
            availability = anyVersion ? "MISMATCH" : "MISSING";
        } else if (found.getStatus() == null || found.getStatus() != 1 || found.getPublishTime() == null) {
            availability = "UNPUBLISHED";
        } else if (StringUtils.isBlank(found.getTitle()) || StringUtils.isBlank(found.getContent())) {
            availability = "INCOMPLETE";
        } else {
            availability = "SOURCE_AVAILABLE";
        }
        doc.put("availability", availability);
        if ("SOURCE_AVAILABLE".equals(availability)) {
            doc.put("title", found.getTitle());
            doc.put("content", found.getContent());
            doc.put("publishedAt", found.getPublishTime().getTime());
        }
        return doc;
    }

    private static Map<String, Object> usageEnvelope(Long memberId) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("accountId", memberId);
        m.put("scene", "app_launch");
        m.put("readOnly", true);
        // App 端市场绑定未经服务端证明:同意记录没有存客户端市场,不能声称已绑定。
        m.put("nativeMarketBinding", "UNPROVEN");
        return m;
    }

    private static Map<String, Object> usageItem(ConsentRecord r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("docType", r.getDocType());
        m.put("docVersion", r.getDocVersion());
        m.put("eventType", r.getEventType());
        m.put("requestId", r.getRequestId());
        m.put("occurredAt", r.getOccurredAt() == null ? null : r.getOccurredAt().getTime());
        return m;
    }

    private static void requireMember(Long memberId) {
        if (memberId == null || memberId <= 0) {
            throw new IllegalArgumentException("请先登录");
        }
    }
}
