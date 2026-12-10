package com.chengyinhub.business.service.support;

import com.chengyinhub.business.access.club.ClubRoleCode;
import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.domain.ClubRoleAssignment;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.ClubRoleAssignmentMapper;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.JsonUtils;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import org.springframework.stereotype.Service;

/**
 * 俱乐部角色分配/撤销的原请求回读。
 *
 * <p>只读 {@code business_audit_event} 中原写入同事务落下的审计行(CLUB / clubId / action / requestId),
 * 不新增表、不改写入路径。只有原操作人本人能读到 APPLIED;查不到、或原事务尚未提交、或
 * 不是本人发起的,一律回 UNKNOWN —— UNKNOWN 从来不是「可以安全重发」的证明。
 * 同一 requestId 对应的内容与本次回读参数不一致时回 409,而不是把别的请求的结果套给它。</p>
 */
@Service
public class ClubRoleReceiptService {
    public static final String ASSIGNED = "CLUB_ROLE_ASSIGNED";
    public static final String REVOKED = "CLUB_ROLE_REVOKED";
    private static final String TARGET_TYPE = "CLUB_ROLE_ASSIGNMENT";

    private final BusinessAuditEventMapper auditMapper;
    private final ClubRoleAssignmentMapper assignmentMapper;

    public ClubRoleReceiptService(BusinessAuditEventMapper auditMapper, ClubRoleAssignmentMapper assignmentMapper) {
        this.auditMapper = auditMapper;
        this.assignmentMapper = assignmentMapper;
    }

    public Map<String, Object> assignReceipt(Long principal, Long clubId, Long activityId, Long targetMemberId,
                                             String roleCode, String requestId) {
        requirePrincipal(principal);
        requireScope(clubId, activityId, roleCode);
        if (!positive(targetMemberId)) throw badRequest();
        String id = requireRequestId(requestId);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("clubId", clubId);
        data.put("activityId", activityId);
        data.put("targetMemberId", targetMemberId);
        data.put("requestId", id);
        data.put("roleCode", roleCode);
        data.put("state", "UNKNOWN");
        data.put("expiresAtEpochMs", null);
        data.put("assignmentId", null);
        data.put("version", null);
        data.put("auditId", null);
        data.put("appliedAt", null);

        BusinessAuditEvent row = auditMapper.selectByDomainActionRequest("CLUB", clubId, ASSIGNED, id);
        if (!ownRow(row, principal)) return data;
        Map<String, Object> after = JsonUtils.parseToMap(row.getAfterJson());
        if (!TARGET_TYPE.equals(row.getTargetType()) || !targetMemberId.equals(row.getTargetId())
                || !positive(row.getRelationId()) || after == null
                || !roleCode.equals(after.get("roleCode")) || !sameScope(after, clubId, activityId)) {
            throw conflict();
        }
        ClubRoleAssignment assignment = assignmentMapper.selectById(row.getRelationId());
        if (assignment == null || !clubId.equals(assignment.getClubId())
                || !targetMemberId.equals(assignment.getTargetMemberId())
                || !roleCode.equals(assignment.getRoleCode())) {
            throw conflict();
        }
        data.put("state", "APPLIED");
        data.put("expiresAtEpochMs", assignment.getExpiresAt() == null ? null : assignment.getExpiresAt().getTime());
        data.put("assignmentId", row.getRelationId());
        // 审计行记录的是创建时那一版;分配回执的版本恒为创建版本 0。
        data.put("version", 0);
        data.put("auditId", row.getId());
        data.put("appliedAt", row.getCreateTime() == null ? null : row.getCreateTime().getTime());
        return data;
    }

    public Map<String, Object> revokeReceipt(Long principal, Long clubId, Long activityId, Long assignmentId,
                                             Integer version, Long targetMemberId, String roleCode,
                                             String reasonSha256, String requestId) {
        requirePrincipal(principal);
        requireScope(clubId, activityId, roleCode);
        if (!positive(assignmentId) || version == null || version < 0 || !positive(targetMemberId)
                || reasonSha256 == null || !reasonSha256.matches("[0-9a-f]{64}")) {
            throw badRequest();
        }
        String id = requireRequestId(requestId);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("clubId", clubId);
        data.put("activityId", activityId);
        data.put("assignmentId", assignmentId);
        data.put("targetMemberId", targetMemberId);
        data.put("version", version);
        data.put("requestId", id);
        data.put("roleCode", roleCode);
        data.put("reasonSHA256", reasonSha256);
        data.put("state", "UNKNOWN");
        data.put("auditId", null);
        data.put("appliedAt", null);

        BusinessAuditEvent row = auditMapper.selectByDomainActionRequest("CLUB", clubId, REVOKED, id);
        if (!ownRow(row, principal)) return data;
        Map<String, Object> before = JsonUtils.parseToMap(row.getBeforeJson());
        if (!TARGET_TYPE.equals(row.getTargetType()) || !targetMemberId.equals(row.getTargetId())
                || !assignmentId.equals(row.getRelationId()) || before == null
                || !roleCode.equals(before.get("roleCode")) || !sameScope(before, clubId, activityId)
                || !reasonSha256.equals(sha256(row.getReason()))) {
            throw conflict();
        }
        ClubRoleAssignment assignment = assignmentMapper.selectById(assignmentId);
        if (assignment == null || !clubId.equals(assignment.getClubId())
                || !ClubRoleAssignment.STATUS_REVOKED.equals(assignment.getStatus())
                || assignment.getVersion() == null
                || assignment.getVersion().longValue() != version.longValue() + 1L) {
            throw conflict();
        }
        data.put("state", "APPLIED");
        data.put("auditId", row.getId());
        data.put("appliedAt", row.getCreateTime() == null ? null : row.getCreateTime().getTime());
        return data;
    }

    static String sha256(String text) {
        if (text == null) return "";
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static boolean ownRow(BusinessAuditEvent row, Long principal) {
        return row != null && "CLUB".equals(row.getDomainType()) && principal.equals(row.getActorMemberId());
    }

    private static boolean sameScope(Map<String, Object> json, Long clubId, Long activityId) {
        Object scopeId = json.get("scopeId");
        Long scope = scopeId instanceof Number n ? Long.valueOf(n.longValue()) : null;
        if (activityId == null) {
            return ClubRoleAssignment.SCOPE_CLUB.equals(json.get("scopeType")) && Objects.equals(clubId, scope);
        }
        return ClubRoleAssignment.SCOPE_EVENT.equals(json.get("scopeType")) && Objects.equals(activityId, scope);
    }

    private static void requireScope(Long clubId, Long activityId, String roleCode) {
        if (!positive(clubId) || roleCode == null || !ClubRoleCode.isAssignable(roleCode)) throw badRequest();
        if (activityId == null ? !ClubRoleCode.isClubRole(roleCode)
                : (!positive(activityId) || !ClubRoleCode.isEventRole(roleCode))) {
            throw badRequest();
        }
    }

    private static String requireRequestId(String requestId) {
        String id = requestId == null ? "" : requestId.trim();
        if (id.isEmpty() || id.length() > 64 || !id.matches("[A-Za-z0-9._:-]+")) throw badRequest();
        return id;
    }

    private static void requirePrincipal(Long principal) {
        if (principal == null || principal <= 0) throw new ServiceException("请先登录", 401);
    }

    private static boolean positive(Long value) { return value != null && value > 0; }
    private static ServiceException badRequest() { return new ServiceException("角色回执参数无效", 400); }
    private static ServiceException conflict() { return new ServiceException("原请求号对应的内容不一致", 409); }
}
