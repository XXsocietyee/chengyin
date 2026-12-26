package com.chengyinhub.business.service.impl;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * 第七轮 C 第 5 项:订单/结算类订阅消息点开落到对应列表页(不带 id),而不是首页。
 * 走真实渲染与 post 缝,不发网络;页面路径与小程序 app.json 注册表交叉核对。
 */
class WxSubscribeMsgLandingPageTest {
    static class CapturingWx extends WxSubscribeMsgServiceImpl {
        String body;
        @Override String post(String url, String body) { this.body = body; return "{\"errcode\":0}"; }
    }

    private CapturingWx wx;

    @BeforeEach void setup() {
        wx = new CapturingWx();
        IWxContentSecurityService tokens = mock(IWxContentSecurityService.class);
        IUmsMemberService members = mock(IUmsMemberService.class);
        UmsMember member = new UmsMember(); member.setId(100L); member.setWxOpenId("openid-100"); member.setNickname("玩家");
        when(members.selectUmsMemberById(100L)).thenReturn(member);
        when(tokens.getAccessToken()).thenReturn("unit-access-token");
        ReflectionTestUtils.setField(wx, "wxSec", tokens);
        ReflectionTestUtils.setField(wx, "umsMemberService", members);
        ReflectionTestUtils.setField(wx, "defaultPage", "pages/index/index");
        ReflectionTestUtils.setField(wx, "tplRefund", "tpl-refund");
        ReflectionTestUtils.setField(wx, "tplSignupSuccess", "tpl-signup");
        ReflectionTestUtils.setField(wx, "tplBeforeStart", "tpl-before");
        ReflectionTestUtils.setField(wx, "tplCoopSettle", "tpl-settle");
        ReflectionTestUtils.setField(wx, "tplCoopInvited", "tpl-invited");
    }

    private String page() { return JSON.parseObject(wx.body).getString("page"); }

    @Test void refundAndSignupOpenMyOrders() {
        assertTrue(wx.notifyRefund(100L, "报名退款", "12.00", "T20261124000001"));
        assertEquals("subpackageMember/order/order", page());
        assertTrue(wx.notifySignupSuccess(100L, "老城夜行", at("2027-01-15T03:00:00Z"), null,
                at("2027-01-15T06:00:00Z"), null));
        assertEquals("subpackageMember/order/order", page());
    }

    // —— 1226 B42:报名成功的 date3 / time12 是活动真实的开始与结束,不是发送时刻 ——

    private static java.util.Date at(String isoUtc) {
        return java.util.Date.from(java.time.Instant.parse(isoUtc));
    }

    private static final java.time.ZoneId LA = java.time.ZoneId.of("America/Los_Angeles");

    private JSONObject signupData() {
        JSONObject data = JSON.parseObject(wx.body).getJSONObject("data");
        assertEquals(Set.of("thing1", "thing2", "date3", "time12", "thing10"), data.keySet());
        for (String key : data.keySet()) {
            assertFalse(data.getJSONObject(key).getString("value").isBlank(), key + " 不能为空:微信拒收空字段");
        }
        return data;
    }

    private String field(JSONObject data, String key) {
        return data.getJSONObject(key).getString("value");
    }

    @Test void signupDatedEventInChinaShowsChinaClock() {
        assertTrue(wx.notifySignupSuccess(100L, "老城夜行", at("2027-01-15T11:00:00Z"), null,
                at("2027-01-15T13:30:00Z"), null));
        JSONObject data = signupData();
        assertEquals("2027年1月15日 19:00", field(data, "date3"));
        assertEquals("2027年1月15日 21:30", field(data, "time12"));
        assertEquals("老城夜行", field(data, "thing1"));
        assertEquals("玩家", field(data, "thing10"));
        // 写明中国时区与不写时区是同一个钟面
        assertTrue(wx.notifySignupSuccess(100L, "老城夜行", at("2027-01-15T11:00:00Z"), null,
                at("2027-01-15T13:30:00Z"), java.time.ZoneId.of("Asia/Shanghai")));
        assertEquals("2027年1月15日 19:00", field(signupData(), "date3"));
    }

    @Test void signupLosAngelesEventInWinterAndSummerShowsLocalClockWithoutSuffix() {
        assertTrue(wx.notifySignupSuccess(100L, "海湾夜跑", at("2027-01-15T03:00:00Z"), null,
                at("2027-01-15T05:00:00Z"), LA));
        JSONObject winter = signupData();
        assertEquals("2027年1月14日 19:00", field(winter, "date3"));   // PST = UTC-8
        assertEquals("2027年1月14日 21:00", field(winter, "time12"));
        assertTrue(wx.notifySignupSuccess(100L, "海湾夜跑", at("2027-07-15T02:00:00Z"), null,
                at("2027-07-15T04:00:00Z"), LA));
        JSONObject summer = signupData();
        assertEquals("2027年7月14日 19:00", field(summer, "date3"));   // PDT = UTC-7
        assertEquals("2027年7月14日 21:00", field(summer, "time12"));
        assertFalse(wx.body.contains("PST") || wx.body.contains("PDT"), "微信 date/time 字段不收时区缩写");
    }

    @Test void signupMultiDayEventShowsStartAndRealEnd() {
        assertTrue(wx.notifySignupSuccess(100L, "三日徒步", at("2027-05-01T01:00:00Z"), null,
                at("2027-05-03T10:00:00Z"), null));
        JSONObject data = signupData();
        assertEquals("2027年5月1日 09:00", field(data, "date3"));
        assertEquals("2027年5月3日 18:00", field(data, "time12"));
    }

    @Test void signupChosenDayTicketShowsOnlyTheDay() {
        assertTrue(wx.notifySignupSuccess(100L, "自选日期", null, java.time.LocalDate.of(2027, 1, 20),
                at("2027-03-31T15:59:59Z"), LA));
        JSONObject data = signupData();
        assertEquals("2027年1月20日", field(data, "date3"));
        assertEquals("2027年3月31日 08:59", field(data, "time12"));
    }

    @Test void signupWithoutStartOrEndOrWithEndBeforeStartIsNotSent() {
        assertFalse(wx.notifySignupSuccess(100L, "没有开始", null, null, at("2027-01-15T06:00:00Z"), null));
        assertFalse(wx.notifySignupSuccess(100L, "没有结束", at("2027-01-15T03:00:00Z"), null, null, null));
        assertFalse(wx.notifySignupSuccess(100L, "结束在前", at("2027-01-15T06:00:00Z"), null,
                at("2027-01-15T03:00:00Z"), null));
        assertFalse(wx.notifySignupSuccess(100L, "结束在前", null, java.time.LocalDate.of(2027, 1, 20),
                at("2027-01-19T03:00:00Z"), null));
        assertNull(wx.body, "时间不全时一条都不发,也不拿发送时刻顶上");
    }

    /** 「订单编号」是玩家能拿去订单页对上的真单号,不是占位常量;空号写「-」,超长截到模板上限 32 位。 */
    @Test void refundShowsTheRealOrderNumber() {
        assertTrue(wx.notifyRefund(100L, "报名退款", "12.00", "T20261124000001"));
        assertEquals("T20261124000001", orderNo());
        assertTrue(wx.notifyRefund(100L, "报名退款", "12.00", ""));
        assertEquals("-", orderNo());
        assertTrue(wx.notifyRefund(100L, "报名退款", "12.00", null));
        assertEquals("-", orderNo());
        assertTrue(wx.notifyRefund(100L, "报名退款", "12.00", " RF12-3 编号 "));
        assertEquals("RF12-3", orderNo());
        assertTrue(wx.notifyRefund(100L, "报名退款", "12.00", "T123456789012345678901234567890123456"));
        assertEquals("T1234567890123456789012345678901", orderNo());
    }

    private String orderNo() {
        return JSON.parseObject(wx.body).getJSONObject("data").getJSONObject("character_string3").getString("value");
    }

    @Test void beforeStartOpensMyOrders() {
        assertTrue(wx.notifyBeforeStart(100L, "老城夜行", "2026-11-05 14:00"));
        assertEquals("subpackageMember/order/order", page());
    }

    @Test void settlementOpensMerchantLedger() {
        assertTrue(wx.notifyCoopSettle(100L, "30.00", "2026-11-03 10:00", "合作分润", "NO1"));
        assertEquals("pages/merchant/ledger/index", page());
    }

    /** 第九轮 m2 补充第 7 项:合作、招募、广播不再落首页,按角色落到能处理这件事的页 */
    @Test void coopRecruitAndBroadcastOpenTheRightPagePerRole() {
        ReflectionTestUtils.setField(wx, "tplClubInterest", "tpl-interest");
        ReflectionTestUtils.setField(wx, "tplCoopStatus", "tpl-status");
        ReflectionTestUtils.setField(wx, "tplRecruit", "tpl-recruit");
        ReflectionTestUtils.setField(wx, "tplOfficialEvent", "tpl-official");
        assertTrue(wx.notifyCoopInvited(100L, "主题", "某商家"));
        assertEquals("pages/coop/list/index", page(), "被邀请方看「收到的」");
        assertTrue(wx.notifyClubInterested(100L, "主题", "某俱乐部"));
        assertEquals("pages/coop/list/index", page());
        assertTrue(wx.notifyCoopStatus(100L, "主题", "对方", "已接受", "等待开售"));
        assertEquals("pages/coop/list/index?tab=sent", page(), "邀请方看「我发出的」");
        assertTrue(wx.notifyRecruit(100L, "主题", "2026-11-05 14:00", "招募已满"));
        assertEquals("subpackageA/pages/myproject/index", page(), "发布者看我的项目");
        assertTrue(wx.notifyOfficialBroadcast(100L, "标题", "说明", WxSubscribeMsgServiceImpl.officialBroadcastPage("player", 7L)));
        assertEquals("pages/activity/official-detail/index?id=7", page());
        assertTrue(wx.notifyOfficialBroadcast(100L, "标题", "说明", WxSubscribeMsgServiceImpl.officialBroadcastPage("merchant", null)));
        assertEquals("pages/merchant/index/index", page());
        assertTrue(wx.notifyOfficialBroadcast(100L, "标题", "说明", WxSubscribeMsgServiceImpl.officialBroadcastPage("club", null)));
        assertEquals("pages/club/workbench/index", page());
        assertTrue(wx.notifyOfficialBroadcast(100L, "标题", "说明", WxSubscribeMsgServiceImpl.officialBroadcastPage("player", null)));
        assertEquals("pages/index/index", page(), "玩家纯公告仍落首页");
    }

    @Test void landingPagesCarryNoIdAndAreRegisteredInMiniProgram() throws Exception {
        for (String p : new String[] { WxSubscribeMsgServiceImpl.ORDER_PAGE, WxSubscribeMsgServiceImpl.MERCHANT_LEDGER_PAGE }) {
            assertFalse(p.contains("?"), "落地页不带参数: " + p);
            assertFalse(p.startsWith("/"), "订阅消息 page 不以 / 开头: " + p);
        }
        Path app = Paths.get("../chengyinhub-xcx/app.json");
        if (!Files.exists(app)) app = Paths.get("chengyinhub-xcx/app.json");
        JSONObject json = JSON.parseObject(Files.readString(app));
        Set<String> routes = new HashSet<>();
        json.getJSONArray("pages").forEach(p -> routes.add(String.valueOf(p)));
        JSONArray subs = json.getJSONArray("subPackages");
        for (int i = 0; i < subs.size(); i++) {
            JSONObject pkg = subs.getJSONObject(i);
            String root = pkg.getString("root").replaceAll("/$", "");
            pkg.getJSONArray("pages").forEach(p -> routes.add(root + "/" + p));
        }
        for (String p : new String[] { WxSubscribeMsgServiceImpl.COOP_RECEIVED_PAGE, WxSubscribeMsgServiceImpl.COOP_SENT_PAGE,
                WxSubscribeMsgServiceImpl.MY_PROJECT_PAGE, WxSubscribeMsgServiceImpl.OFFICIAL_EVENT_PAGE,
                WxSubscribeMsgServiceImpl.MERCHANT_HOME_PAGE, WxSubscribeMsgServiceImpl.CLUB_HOME_PAGE }) {
            assertTrue(routes.contains(p.replaceAll("\\?.*$", "")), "已注册: " + p);
        }
        assertTrue(routes.contains(WxSubscribeMsgServiceImpl.ORDER_PAGE));
        assertTrue(routes.contains(WxSubscribeMsgServiceImpl.MERCHANT_LEDGER_PAGE));
    }
}
