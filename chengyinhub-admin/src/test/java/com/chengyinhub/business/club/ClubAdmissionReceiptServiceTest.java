package com.chengyinhub.business.club;

import static org.junit.jupiter.api.Assertions.*;

import com.chengyinhub.business.mapper.AuthorWriteReceiptMapper;
import com.chengyinhub.business.service.support.AuthorWriteReceiptService;
import com.chengyinhub.business.service.support.ClubAdmissionReceiptService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;

/** /api/club/join|quit 原请求头 + /api/club/admission/receipt。 */
class ClubAdmissionReceiptServiceTest {
    private static final long ACTOR = 5L, CLUB = 50L;
    private static final String REQUEST = "0f8fad5b-d9cb-469f-a165-70867728950e";
    private ClubAdmissionReceiptService service;
    private final AtomicInteger writes = new AtomicInteger();

    @BeforeEach void database() throws Exception {
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:admission_" + java.util.UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        new JdbcTemplate(source).execute("CREATE TABLE app_author_write_receipt (actor_member_id BIGINT, operation VARCHAR(32), request_id VARCHAR(64), request_hash VARCHAR(64), result_json LONGTEXT, PRIMARY KEY(actor_member_id,operation,request_id))");
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/AuthorWriteReceiptMapper.xml"));
        AuthorWriteReceiptMapper mapper = new SqlSessionTemplate(factory.getObject()).getMapper(AuthorWriteReceiptMapper.class);
        service = new ClubAdmissionReceiptService(new AuthorWriteReceiptService(mapper, new DataSourceTransactionManager(source)));
    }

    private AjaxResult joined() {
        writes.incrementAndGet();
        return AjaxResult.success("加入成功", Map.of("state", "joined"));
    }

    @Test void legacyCallsWithoutHeadersStayLegacy() {
        assertNull(ClubAdmissionReceiptService.parse(null, null, null));
        assertEquals(400, assertThrows(ServiceException.class, () -> ClubAdmissionReceiptService.parse(REQUEST, null, null)).getCode());
        assertEquals(400, assertThrows(ServiceException.class,
                () -> ClubAdmissionReceiptService.parse(REQUEST.toUpperCase(), "join", "a".repeat(64))).getCode());
    }

    @Test void joinRecordsFactOnceAndReceiptReadsIt() {
        String hash = ClubAdmissionReceiptService.payloadSha256("join", "");
        var original = ClubAdmissionReceiptService.parse(REQUEST, "join", hash);
        assertEquals("UNKNOWN", service.receipt(ACTOR, CLUB, REQUEST, "join", hash).get("state"));

        @SuppressWarnings("unchecked")
        Map<String, Object> fact = (Map<String, Object>) service.execute(ACTOR, CLUB, original, null, this::joined).get("data");
        assertEquals("APPLIED", fact.get("state"));
        assertEquals("joined", fact.get("membershipState"));
        assertEquals(ACTOR, fact.get("actorMemberId"));
        assertEquals(hash, fact.get("payloadSHA256"));

        // 重放不再写
        service.execute(ACTOR, CLUB, original, null, () -> { fail("不得再次执行写入"); return null; });
        assertEquals(1, writes.get());

        Map<String, Object> receipt = service.receipt(ACTOR, CLUB, REQUEST, "join", hash);
        assertEquals("APPLIED", receipt.get("state"));
        assertEquals("joined", receipt.get("membershipState"));
        assertEquals("UNKNOWN", service.receipt(6L, CLUB, REQUEST, "join", hash).get("state"));
        assertEquals(409, assertThrows(ServiceException.class, () -> service.receipt(ACTOR, 51L, REQUEST, "join", hash)).getCode());
    }

    @Test void applyHashCoversMessageAndRefusalLeavesNoReceipt() {
        String hash = ClubAdmissionReceiptService.payloadSha256("apply", "想一起玩");
        var original = ClubAdmissionReceiptService.parse(REQUEST, "apply", hash);
        assertEquals(400, assertThrows(ServiceException.class,
                () -> service.execute(ACTOR, CLUB, original, "改过的留言", this::joined)).getCode());
        AjaxResult refused = service.execute(ACTOR, CLUB, original, " 想一起玩 ", () -> new AjaxResult(409, "入会方式已变化"));
        assertEquals(409, refused.get("code"));
        assertEquals("UNKNOWN", service.receipt(ACTOR, CLUB, REQUEST, "apply", hash).get("state"));
        AjaxResult ok = service.execute(ACTOR, CLUB, original, "想一起玩", () -> AjaxResult.success(Map.of("state", "pending")));
        assertEquals("pending", ((Map<?, ?>) ok.get("data")).get("membershipState"));
    }
}
