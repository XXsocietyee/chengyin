package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.OmsTicket;
import com.chengyinhub.business.domain.vo.ActivityInfoVO;
import com.chengyinhub.business.domain.vo.PublicActivityListVO;
import com.chengyinhub.business.domain.vo.PublicTicketVO;
import com.chengyinhub.system.domain.SysCategory;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Date;
import java.util.List;
import java.util.TimeZone;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * App ActivitySummary(chein-app Core/ActivitySummary.swift) ↔ PublicActivityListVO 的 JSON 线形契约。
 * App 解码：id 必须为数字且>0、name 必须为字符串；startDate/endDate 为字符串 "yyyy-MM-dd HH:mm:ss"(App 不做 Date 解析)；
 * minAmout(故意拼写)为数字；latitude/longitude/distance 可为字符串或数字；sysCategoryList[].categoryName 为字符串。
 */
class AppActivityListWireContractTest {

    private final ObjectMapper json = new ObjectMapper().setTimeZone(TimeZone.getTimeZone("Asia/Shanghai"));

    @Test
    void publicActivityListRowKeepsTheWireSpellingsAndTypesTheAppDecodes() throws Exception {
        CmsActivity source = new CmsActivity();
        source.setId(7L);
        source.setName("合成活动");
        source.setTopicId(3L);
        source.setProductType(2);
        source.setMinAmout(new BigDecimal("9.90"));
        source.setLatitude("31.2");
        source.setLongitude("121.4");
        source.setDistance("850");
        source.setIsLiked(1);
        source.setStartDate(new Date(1_798_761_600_000L)); // 2027-01-01 08:00:00 +08:00
        SysCategory category = new SysCategory();
        category.setCategoryName("城市漫步");
        source.setSysCategoryList(List.of(category));

        JsonNode row = json.readTree(json.writeValueAsBytes(PublicActivityListVO.from(source)));

        assertTrue(row.get("id").isIntegralNumber());
        assertEquals("合成活动", row.get("name").textValue());
        assertTrue(row.get("minAmout").isNumber(), "minAmout must be a JSON number (Swift Decimal)");
        assertFalse(row.has("minAmount"));
        assertTrue(row.get("startDate").isTextual(), "dates are strings, not epoch numbers");
        assertTrue(row.get("startDate").textValue().matches("\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}"));
        assertEquals("2027-01-01 08:00:00", row.get("startDate").textValue());
        assertTrue(row.get("topicId").isIntegralNumber());
        assertTrue(row.get("isLiked").isIntegralNumber());
        assertTrue(row.get("latitude").isTextual() || row.get("latitude").isNumber());
        assertEquals("城市漫步", row.get("sysCategoryList").get(0).get("categoryName").textValue());
        assertFalse(row.has("memberPhone") || row.has("createBy"), "public list stays a whitelist");
    }

    /** 时间文本仍是中国时间;同一时刻另给 UTC,时区未声明就是 null,不猜。 */
    @Test
    void eventRowsPagesAndTicketsCarryTheZoneAndTheMomentInUtcBesideTheUnchangedText() throws Exception {
        Date start = new Date(1_798_761_600_000L); // 2027-01-01 08:00 +08:00 = 洛杉矶 2026-12-31 16:00
        CmsActivity source = new CmsActivity();
        source.setId(7L);
        source.setStartDate(start);

        JsonNode unknown = json.readTree(json.writeValueAsBytes(PublicActivityListVO.from(source)));
        assertTrue(unknown.get("timezone").isNull());
        assertEquals("2027-01-01T00:00:00Z", unknown.get("startAtUtc").textValue());
        assertTrue(unknown.get("endAtUtc").isNull());

        PublicActivityListVO listRow = PublicActivityListVO.from(source);
        listRow.setTimezone("America/Los_Angeles");
        JsonNode row = json.readTree(json.writeValueAsBytes(listRow));
        assertEquals("America/Los_Angeles", row.get("timezone").textValue());
        assertEquals("2027-01-01 08:00:00", row.get("startDate").textValue());

        ActivityInfoVO page = new ActivityInfoVO();
        page.setStartDate(start);
        page.setEndDate(new Date(start.getTime() + 3_600_000L));
        JsonNode info = json.readTree(json.writeValueAsBytes(page));
        assertEquals("2027-01-01T00:00:00Z", info.get("startAtUtc").textValue());
        assertEquals("2027-01-01T01:00:00Z", info.get("endAtUtc").textValue());

        OmsTicket ticket = new OmsTicket();
        ticket.setStartTime(start);
        ticket.setSignupDeadline(new Date(1_814_400_000_000L)); // 2027-07-01 08:00 +08:00(夏令时一侧)
        JsonNode routePage = json.readTree(json.writeValueAsBytes(PublicTicketVO.from(ticket, null)));
        for (String field : new String[]{"timezone", "startAtUtc", "endAtUtc", "signupDeadlineUtc"}) {
            assertTrue(routePage.path(field).isMissingNode(), "主题页的票不带 " + field);
        }
        JsonNode wire = json.readTree(json.writeValueAsBytes(PublicTicketVO.from(ticket, null).withEventTimezone(null)));
        assertTrue(wire.path("timezone").isMissingNode());
        assertEquals("2027-01-01T00:00:00Z", wire.get("startAtUtc").textValue());
        assertTrue(wire.path("endAtUtc").isMissingNode());
        assertEquals("2027-07-01T00:00:00Z", wire.get("signupDeadlineUtc").textValue());
        assertEquals("Asia/Shanghai", json.readTree(json.writeValueAsBytes(
                PublicTicketVO.from(ticket, null).withEventTimezone("Asia/Shanghai"))).get("timezone").textValue());
    }
}
