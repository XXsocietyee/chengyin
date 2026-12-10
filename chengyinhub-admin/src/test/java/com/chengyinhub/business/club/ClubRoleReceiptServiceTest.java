package com.chengyinhub.business.club;

import static org.junit.jupiter.api.Assertions.*;

import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.ClubRoleAssignmentMapper;
import com.chengyinhub.business.service.support.ClubRoleReceiptService;
import com.chengyinhub.common.exception.ServiceException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.JdbcTemplate;

/** /api/club/roles/assign-receipt 与 revoke-receipt:只读原写入同事务落下的 business_audit_event。 */
class ClubRoleReceiptServiceTest {
    private static final long OWNER = 7L, CLUB = 70L, TARGET = 8L, ASSIGNMENT = 501L, ACTIVITY = 900L;
    private static final String ASSIGN_ID = "club-native-11111111-1111-1111-1111-111111111111";
    private static final String REVOKE_ID = "club-native-22222222-2222-2222-2222-222222222222";
    private static final String REASON = "主理人撤销角色";
    private JdbcTemplate jdbc;
    private ClubRoleReceiptService service;

    @BeforeEach void database() throws Exception {
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:clubrole_" + java.util.UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        jdbc = new JdbcTemplate(source);
        jdbc.execute("CREATE TABLE business_audit_event (id BIGINT AUTO_INCREMENT PRIMARY KEY, domain_type VARCHAR(32), domain_id BIGINT, owner_member_id BIGINT, actor_type VARCHAR(16), actor_member_id BIGINT, actor_role_code VARCHAR(32), action VARCHAR(64), target_type VARCHAR(64), target_id BIGINT, relation_id BIGINT, before_json VARCHAR(2000), after_json VARCHAR(2000), reason VARCHAR(500), request_id VARCHAR(64), create_time TIMESTAMP)");
        jdbc.execute("CREATE TABLE club_role_assignment (id BIGINT PRIMARY KEY, club_id BIGINT, target_member_id BIGINT, role_code VARCHAR(32), scope_type VARCHAR(16), scope_id BIGINT, status VARCHAR(16), expires_at TIMESTAMP, assigned_by_member_id BIGINT, assigned_at TIMESTAMP, revoked_by_member_id BIGINT, revoked_at TIMESTAMP, revoke_reason VARCHAR(500), version INT, scope_topic_id BIGINT, customer_phone_visible INT, create_by VARCHAR(64), create_time TIMESTAMP, update_by VARCHAR(64), update_time TIMESTAMP)");
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new Resource[] {
                new ClassPathResource("mapper/business/BusinessAuditEventMapper.xml"),
                new ClassPathResource("mapper/business/ClubRoleAssignmentMapper.xml") });
        SqlSessionTemplate session = new SqlSessionTemplate(factory.getObject());
        service = new ClubRoleReceiptService(session.getMapper(BusinessAuditEventMapper.class),
                session.getMapper(ClubRoleAssignmentMapper.class));
    }

    private void assignment(String status, int version) {
        jdbc.update("INSERT INTO club_role_assignment (id, club_id, target_member_id, role_code, scope_type, scope_id, status, version, assigned_by_member_id) VALUES (?,?,?,?,?,?,?,?,?)",
                ASSIGNMENT, CLUB, TARGET, "CLUB_OPERATOR", "CLUB", CLUB, status, version, OWNER);
    }

    private void audit(String action, long actor, String before, String after, String reason, String requestId) {
        jdbc.update("INSERT INTO business_audit_event (domain_type, domain_id, owner_member_id, actor_member_id, action, target_type, target_id, relation_id, before_json, after_json, reason, request_id, create_time) VALUES ('CLUB',?,?,?,?,'CLUB_ROLE_ASSIGNMENT',?,?,?,?,?,?,CURRENT_TIMESTAMP)",
                CLUB, OWNER, actor, action, TARGET, ASSIGNMENT, before, after, reason, requestId);
    }

    private static String sha(String text) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
    }

    @Test void assignUnknownUntilCommittedThenApplied() {
        Map<String, Object> unknown = service.assignReceipt(OWNER, CLUB, null, TARGET, "CLUB_OPERATOR", ASSIGN_ID);
        assertEquals("UNKNOWN", unknown.get("state"));
        assertTrue(unknown.containsKey("expiresAtEpochMs"));
        assertNull(unknown.get("expiresAtEpochMs"));

        assignment("ACTIVE", 0);
        audit("CLUB_ROLE_ASSIGNED", OWNER, null, "{\"roleCode\":\"CLUB_OPERATOR\",\"scopeType\":\"CLUB\",\"scopeId\":70,\"status\":\"ACTIVE\"}", null, ASSIGN_ID);
        Map<String, Object> applied = service.assignReceipt(OWNER, CLUB, null, TARGET, "CLUB_OPERATOR", ASSIGN_ID);
        assertEquals("APPLIED", applied.get("state"));
        assertEquals(ASSIGNMENT, ((Number) applied.get("assignmentId")).longValue());
        assertEquals(0, applied.get("version"));
        assertTrue(((Number) applied.get("auditId")).longValue() > 0);
        assertTrue(((Number) applied.get("appliedAt")).longValue() > 0);
        assertNull(applied.get("expiresAtEpochMs"));

        // 别人看不到我的回执;同号不同目标 = 409
        assertEquals("UNKNOWN", service.assignReceipt(99L, CLUB, null, TARGET, "CLUB_OPERATOR", ASSIGN_ID).get("state"));
        assertEquals(409, assertThrows(ServiceException.class,
                () -> service.assignReceipt(OWNER, CLUB, null, TARGET, "CLUB_CO_OWNER", ASSIGN_ID)).getCode());
        assertEquals(409, assertThrows(ServiceException.class,
                () -> service.assignReceipt(OWNER, CLUB, null, 12L, "CLUB_OPERATOR", ASSIGN_ID)).getCode());
    }

    @Test void revokeAppliedRequiresSameReasonHashAndVersion() throws Exception {
        assignment("REVOKED", 1);
        audit("CLUB_ROLE_REVOKED", OWNER, "{\"roleCode\":\"CLUB_OPERATOR\",\"scopeType\":\"CLUB\",\"scopeId\":70,\"status\":\"ACTIVE\"}",
                "{\"status\":\"REVOKED\"}", REASON, REVOKE_ID);
        Map<String, Object> applied = service.revokeReceipt(OWNER, CLUB, null, ASSIGNMENT, 0, TARGET, "CLUB_OPERATOR", sha(REASON), REVOKE_ID);
        assertEquals("APPLIED", applied.get("state"));
        assertEquals(0, applied.get("version"));
        assertEquals(sha(REASON), applied.get("reasonSHA256"));
        assertEquals(409, assertThrows(ServiceException.class, () -> service.revokeReceipt(OWNER, CLUB, null, ASSIGNMENT, 0,
                TARGET, "CLUB_OPERATOR", sha("别的原因"), REVOKE_ID)).getCode());
        assertEquals(409, assertThrows(ServiceException.class, () -> service.revokeReceipt(OWNER, CLUB, null, ASSIGNMENT, 3,
                TARGET, "CLUB_OPERATOR", sha(REASON), REVOKE_ID)).getCode());
        assertEquals("UNKNOWN", service.revokeReceipt(OWNER, CLUB, null, ASSIGNMENT, 0, TARGET, "CLUB_OPERATOR", sha(REASON),
                "club-native-33333333-3333-3333-3333-333333333333").get("state"));
    }

    @Test void validatesScopeAndLogin() {
        assertEquals(401, assertThrows(ServiceException.class,
                () -> service.assignReceipt(null, CLUB, null, TARGET, "CLUB_OPERATOR", ASSIGN_ID)).getCode());
        assertEquals(400, assertThrows(ServiceException.class,
                () -> service.assignReceipt(OWNER, CLUB, null, TARGET, "EVENT_LEAD", ASSIGN_ID)).getCode());
        assertEquals(400, assertThrows(ServiceException.class,
                () -> service.assignReceipt(OWNER, CLUB, ACTIVITY, TARGET, "CLUB_OPERATOR", ASSIGN_ID)).getCode());
        assertEquals("UNKNOWN", service.assignReceipt(OWNER, CLUB, ACTIVITY, TARGET, "EVENT_CHECKIN", ASSIGN_ID).get("state"));
    }
}
