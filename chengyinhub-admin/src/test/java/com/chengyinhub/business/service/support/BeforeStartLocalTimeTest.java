package com.chengyinhub.business.service.support;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.domain.CommittedOfficialNoticeWx;
import com.chengyinhub.business.mapper.CommittedOfficialNoticeWxMapper;
import com.chengyinhub.business.notify.WxSubscribeChannel;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.ISystemNotificationIntentService;
import com.chengyinhub.business.service.IWxSubscribeMsgService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 1226 B27:出发前提醒(微信订阅消息)首次冻结的文字按订单 / 路线的当地时区写。
 * 中国时区或没有时区:date5 / thing7 与今天逐字相同;其他时区:date5 仍是微信 date 形状写当地时刻,
 * 短时区名(冬 PST / 夏 PDT)写在 thing7。只看首次冻结进账本的字段,不发网络请求。
 */
class BeforeStartLocalTimeTest {
    private static final ZoneId LA = ZoneId.of("America/Los_Angeles");
    private CommittedOfficialNoticeWxMapper mapper;
    private CommittedOfficialNoticeService notices;
    private final AtomicReference<CommittedOfficialNoticeWx> inserted = new AtomicReference<>();

    @BeforeEach
    void fixture() {
        mapper = mock(CommittedOfficialNoticeWxMapper.class);
        when(mapper.selectByKeyForUpdate(anyString())).thenAnswer(call -> inserted.get());
        when(mapper.insert(any())).thenAnswer(call -> {
            CommittedOfficialNoticeWx row = call.getArgument(0);
            row.setId(1L);
            row.setWxState(CommittedOfficialNoticeWx.ACCEPTED); // 已受理:本测试不走发送
            row.setOwnerToken("unit-owner");
            inserted.set(row);
            return 1;
        });
        notices = new CommittedOfficialNoticeService(mapper, mock(ISystemNotificationIntentService.class),
                mock(IImService.class), mock(WxSubscribeChannel.class), mock(PlatformTransactionManager.class),
                mock(ScheduledExecutorService.class));
        IWxSubscribeMsgService wx = mock(IWxSubscribeMsgService.class);
        when(wx.prepareBeforeStart(anyLong(), anyString(), anyString())).thenAnswer(call -> {
            Map<String, String> f = new LinkedHashMap<>();
            f.put("thing1", call.getArgument(1));
            f.put("date5", call.getArgument(2));
            f.put("thing8", "详见活动详情");
            f.put("thing7", "请准时到场");
            f.put("thing12", "昵称");
            return new IWxSubscribeMsgService.PreparedBeforeStart(call.getArgument(0), "openid", "tpl", "page", f);
        });
        ReflectionTestUtils.setField(notices, "beforeStartWx", wx);
    }

    private Map<String, String> frozen(String startUtc, ZoneId zone) {
        inserted.set(null);
        Instant start = Instant.parse(startUtc);
        ReflectionTestUtils.setField(notices, "beforeStartClock", Clock.fixed(start.minusSeconds(7200), ZoneOffset.UTC));
        notices.beforeStart(7L, 100L, "城市夜行", Date.from(start), zone);
        CommittedOfficialNoticeWx row = inserted.get();
        CommittedOfficialNoticeService.BeforeStartPayload payload =
                JSON.parseObject(row.getWxPayloadJson(), CommittedOfficialNoticeService.BeforeStartPayload.class);
        assertEquals(row.getBody(), payload.message().fields().get("date5"));
        return payload.message().fields();
    }

    /** 今天的写法(同一 SimpleDateFormat),用来证明中国时区逐字不变。 */
    private static String today(String startUtc) {
        return new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm").format(Date.from(Instant.parse(startUtc)));
    }

    @Test
    void shanghaiOrNoZoneIsByteIdenticalToToday() {
        for (ZoneId zone : new ZoneId[]{null, ZoneId.of("Asia/Shanghai")}) {
            Map<String, String> f = frozen("2027-01-15T03:00:00Z", zone);
            assertEquals(today("2027-01-15T03:00:00Z"), f.get("date5"));
            assertEquals("请准时到场", f.get("thing7"));
        }
    }

    @Test
    void losAngelesInWinterAndSummer() {
        Map<String, String> winter = frozen("2027-01-15T03:00:00Z", LA);
        assertEquals("2027-01-14 19:00", winter.get("date5"), "当地还是前一天,微信 date 形状不变");
        assertEquals("当地时间 PST，请准时到场", winter.get("thing7"));
        Map<String, String> summer = frozen("2027-07-15T02:00:00Z", LA);
        assertEquals("2027-07-14 19:00", summer.get("date5"));
        assertEquals("当地时间 PDT，请准时到场", summer.get("thing7"));
    }

    @Test
    void localTipFitsTheThingFieldForZonesWithoutAnAbbreviation() {
        String tip = CommittedOfficialNoticeService.beforeStartArrivalTip(
                Instant.parse("2027-01-15T03:00:00Z").toEpochMilli(), ZoneId.of("America/Sao_Paulo"));
        assertEquals(true, tip.length() <= 20, "实际:" + tip);
        assertEquals(true, tip.endsWith("，请准时到场"), "实际:" + tip);
    }
}
