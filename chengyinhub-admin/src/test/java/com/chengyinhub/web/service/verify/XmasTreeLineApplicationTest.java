package com.chengyinhub.web.service.verify;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.XmasTreeLine;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.mapper.XmasTreeLineMapper;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiXmasCardController;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 每棵树下留一句:同城优先 / 全国兜底 / 排除自己 / 只读已过审 / 一局一棵树一句 / 内容安全先扣后放。全部 mock,不连库。 */
class XmasTreeLineApplicationTest {
    private static final long PLAYER = 7001L, OTHER = 7002L, SESSION = 4242L, TOPIC = 9920001L, TREE = TOPIC + 21;

    private XmasTreeLineMapper lines;
    private IWxContentSecurityService sec;
    private XmasTreeLineApplication app;
    private CmsTopic topic;
    private final List<XmasTreeLine> table = new ArrayList<>();

    @BeforeEach
    void setup() {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        CmsTopicNodeMapper nodes = mock(CmsTopicNodeMapper.class);
        lines = mock(XmasTreeLineMapper.class);
        sec = mock(IWxContentSecurityService.class);
        app = new XmasTreeLineApplication(routes, topics, nodes, lines);
        ReflectionTestUtils.setField(app, "contentSecurity", sec);
        TopicRouteSession run = new TopicRouteSession();
        run.setId(SESSION); run.setMemberId(PLAYER); run.setTopicId(TOPIC);
        topic = new CmsTopic();
        topic.setId(TOPIC); topic.setCityCode("310100");
        topic.setLookJson("{\"palette\":\"XMAS\"}");
        CmsTopicNode tree = new CmsTopicNode(); tree.setId(TREE); tree.setTopicId(TOPIC);
        CmsTopicNode foreign = new CmsTopicNode(); foreign.setId(555L); foreign.setTopicId(1L);
        when(routes.selectAccessibleById(SESSION, PLAYER)).thenReturn(run);
        when(topics.selectCmsTopicById(TOPIC)).thenReturn(topic);
        when(nodes.selectCmsTopicNodeById(TREE)).thenReturn(tree);
        when(nodes.selectCmsTopicNodeById(555L)).thenReturn(foreign);
        when(lines.selectStopNo(TOPIC, TREE)).thenReturn(2);
        table.clear();
        when(lines.insertXmasTreeLine(any())).thenAnswer(c -> {
            XmasTreeLine l = c.getArgument(0);
            if (table.stream().anyMatch(t -> t.getRouteSessionId().equals(l.getRouteSessionId()) && t.getNodeId().equals(l.getNodeId())))
                throw new DuplicateKeyException("uk_xmas_tree_line_run_stop");
            table.add(l);
            return 1;
        });
        when(lines.selectByRunAndNode(anyLong(), anyLong())).thenAnswer(c -> table.stream()
                .filter(t -> t.getRouteSessionId().equals(c.getArgument(0)) && t.getNodeId().equals(c.getArgument(1))).findFirst().orElse(null));
        // 模拟 SQL:stop_no 相同、status=1、不是自己、cityCode 为空 = 全国
        when(lines.selectShownForStop(anyInt(), any(), anyLong())).thenAnswer(c -> table.stream()
                .filter(t -> t.getStopNo().equals(c.getArgument(0)) && t.getStatus() == XmasTreeLine.SHOWN && !t.getMemberId().equals(c.getArgument(2))
                        && (c.getArgument(1) == null || c.getArgument(1).equals(t.getCityCode())))
                .collect(Collectors.toList()));
    }

    private void stranger(long member, int stop, String city, int status, String text) {
        XmasTreeLine l = new XmasTreeLine();
        l.setMemberId(member); l.setRouteSessionId(member * 10); l.setNodeId(1L); l.setStopNo(stop);
        l.setCityCode(city); l.setStatus(status); l.setText(text);
        table.add(l);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(AjaxResult r) { return (Map<String, Object>) r.get("data"); }

    @SuppressWarnings("unchecked")
    private Map<String, Object> line() { return (Map<String, Object>) data(app.read(PLAYER, SESSION, TREE)).get("line"); }

    @Test
    void 同城优先_没有同城才给全国_同一棵序号() {
        stranger(OTHER, 2, "810000", XmasTreeLine.SHOWN, "维港这边也亮了");
        stranger(OTHER, 3, "310100", XmasTreeLine.SHOWN, "第三棵树的话");
        assertEquals("维港这边也亮了", line().get("text"));      // 上海第 2 棵没人留:全国兜底
        assertEquals("810000", line().get("cityCode"));
        stranger(8001L, 2, "310100", XmasTreeLine.SHOWN, "静安寺这棵好高");
        for (int i = 0; i < 20; i++) assertEquals("静安寺这棵好高", line().get("text"));   // 有同城的就只给同城
    }

    @Test
    void 只读已过审的_不读自己的_一句都没有就回空() {
        stranger(OTHER, 2, "310100", XmasTreeLine.HELD, "待复核的一句");
        stranger(OTHER, 2, "310100", XmasTreeLine.HIDDEN, "下架的一句");
        stranger(PLAYER, 2, "310100", XmasTreeLine.SHOWN, "我自己上一局留的");
        AjaxResult r = app.read(PLAYER, SESSION, TREE);
        assertEquals(200, r.get("code"));
        assertNull(data(r).get("line"));
        assertFalse(String.valueOf(data(r)).contains("7002"));   // 不回任何玩家身份
    }

    @Test
    void 留一句_过机审即可展示_一局一棵树一句_再留回原句() {
        AjaxResult ok = app.leave(PLAYER, SESSION, TREE, "  愿你今晚\n走得暖和  ");
        assertEquals(200, ok.get("code"));
        assertEquals("愿你今晚 走得暖和", data(ok).get("mine"));
        assertEquals(false, data(ok).get("held"));
        XmasTreeLine saved = table.get(0);
        assertEquals(XmasTreeLine.SHOWN, saved.getStatus());
        assertEquals(2, saved.getStopNo());
        assertEquals("310100", saved.getCityCode());
        assertEquals(TOPIC, saved.getTopicId());
        AjaxResult again = app.leave(PLAYER, SESSION, TREE, "第二句");
        assertEquals("愿你今晚 走得暖和", data(again).get("mine"));
        assertEquals(1, table.size());
        assertEquals("愿你今晚 走得暖和", data(app.read(PLAYER, SESSION, TREE)).get("mine"));
    }

    @Test
    void 内容安全_违规与审不了如实拒绝_建议复核或没有服务就先扣住() {
        when(sec.checkText(eq("违规的话"), any())).thenReturn("内容不合规");
        assertEquals("内容不合规", app.leave(PLAYER, SESSION, TREE, "违规的话").get("msg"));
        when(sec.checkText(eq("审不了"), any())).thenReturn(IWxContentSecurityService.MSG_BUSY);
        assertEquals(500, app.leave(PLAYER, SESSION, TREE, "审不了").get("code"));
        assertTrue(table.isEmpty());
        when(sec.checkText(eq("要复核"), any())).thenReturn(IWxContentSecurityService.REVIEW_REQUIRED);
        AjaxResult held = app.leave(PLAYER, SESSION, TREE, "要复核");
        assertEquals(true, data(held).get("held"));
        assertEquals(XmasTreeLine.HELD, table.get(0).getStatus());

        table.clear();
        ReflectionTestUtils.setField(app, "contentSecurity", null);
        app.leave(PLAYER, SESSION, TREE, "没有机审");
        assertEquals(XmasTreeLine.HELD, table.get(0).getStatus());   // 绝不直接公开没审过的
    }

    @Test
    void 参数与归属_空句_超长_别人的局_别的路线的树_未登录_不是圣诞主题() {
        assertEquals(500, app.leave(PLAYER, SESSION, TREE, "   ").get("code"));
        assertEquals(500, app.leave(PLAYER, SESSION, TREE, "一".repeat(41)).get("code"));
        assertEquals(200, app.leave(PLAYER, SESSION, TREE, "一".repeat(40)).get("code"));
        table.clear();
        assertEquals(500, app.leave(OTHER, SESSION, TREE, "好").get("code"));
        assertEquals(500, app.leave(PLAYER, SESSION, 555L, "好").get("code"));
        assertEquals(500, app.leave(0L, SESSION, TREE, "好").get("code"));
        assertEquals(500, app.read(PLAYER, SESSION, 555L).get("code"));
        assertEquals(500, app.read(PLAYER, null, TREE).get("code"));
        topic.setLookJson("{\"palette\":\"OTHER\"}");
        assertEquals(500, app.read(PLAYER, SESSION, TREE).get("code"));
        assertTrue(table.isEmpty());
        verify(sec, never()).checkText(eq("好"), any());
    }

    @Test
    void 控制器_身份只取登录态() {
        ApiXmasCardController anonymous = new ApiXmasCardController() {
            @Override public Long getAppUserId() { throw new ServiceException("未登录"); }
        };
        ReflectionTestUtils.setField(anonymous, "xmasTreeLineApplication", app);
        assertFalse(anonymous.line(SESSION, TREE).isSuccess());
        assertFalse(anonymous.leaveLine(SESSION, TREE, "好").isSuccess());
        ApiXmasCardController player = new ApiXmasCardController() {
            @Override public Long getAppUserId() { return PLAYER; }
        };
        ReflectionTestUtils.setField(player, "xmasTreeLineApplication", app);
        assertTrue(player.leaveLine(SESSION, TREE, "好").isSuccess());
        assertEquals("好", data(player.line(SESSION, TREE)).get("mine"));
    }
}
