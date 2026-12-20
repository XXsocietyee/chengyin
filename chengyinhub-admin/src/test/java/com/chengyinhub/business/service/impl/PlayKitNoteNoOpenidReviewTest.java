package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.GameRuntimeSession;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.GameRuntimeSessionMapper;
import com.chengyinhub.business.mapper.PlayAttemptLogMapper;
import com.chengyinhub.business.mapper.PlayNoteMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.support.AdvancedGameClock;
import com.chengyinhub.business.service.support.AdvancedGameRandom;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * review/routes16-cloud-2 F1(证明用,预期在 fix/routes16-1219 上失败):
 * routes16 N5 给留言站加了 msgSecCheck。WxContentSecurityServiceImpl.checkText 在 openid 为空时
 * 固定 fail-close 返回 MSG_UNAVAILABLE(见该类「msgSecCheck v2 的 openid 必填」分支)。
 * 手机号 / Apple / App 微信登录建出的账号没有小程序 openid ⇒ 留言永远交不上 ⇒
 * note 段 done 永远为 false ⇒ 这一站永远完不成(master 上留言站不依赖外部审核,能完成)。
 *
 * 期望行为(本测试断言):没有小程序 openid 的会员也能留下一句、完成本站。
 * 修复思路见 docs/delivery/routes16-1219/cloud-2-backend-review.md F1。
 */
class PlayKitNoteNoOpenidReviewTest {

    private static final long MEMBER_ID = 7L;
    private static final long ACTIVITY_ID = 9L;
    private static final long TOPIC_ID = 19L;
    private static final long NODE_ID = 29L;
    private static final long SESSION_ID = 51L;

    private static final String NOTE_CONFIG = "{\"schemaVersion\":1,\"note\":{\"enabled\":true,"
            + "\"title\":\"写一句留给下一个人\",\"prompt\":\"你看到窗外什么\",\"maxLength\":40,"
            + "\"presets\":[\"天是灰的\"],\"showPrevious\":3,\"xp\":3}}";

    @Test
    void 没有小程序openid的会员也能在留言站留下一句() {
        Date now = new Date(1789017600000L);
        GameRuntimeSessionMapper sessionMapper = mock(GameRuntimeSessionMapper.class);
        PlayAttemptLogMapper attemptMapper = mock(PlayAttemptLogMapper.class);
        PlayNoteMapper playNoteMapper = mock(PlayNoteMapper.class);
        CmsActivityMapper activityMapper = mock(CmsActivityMapper.class);
        CmsActivity activity = new CmsActivity();
        activity.setId(ACTIVITY_ID);
        activity.setTopicId(TOPIC_ID);
        when(activityMapper.selectCmsActivityById(ACTIVITY_ID)).thenReturn(activity);

        AdvancedGameRuntimeServiceImpl service = new AdvancedGameRuntimeServiceImpl();
        AdvancedActionTestFixtures.transactions(service);
        ReflectionTestUtils.setField(service, "sessionMapper", sessionMapper);
        ReflectionTestUtils.setField(service, "nodeMapper", mock(com.chengyinhub.business.mapper.CmsTopicNodeMapper.class));
        ReflectionTestUtils.setField(service, "templateMapper", mock(CmsMemberTemplateMapper.class));
        ReflectionTestUtils.setField(service, "activityMapper", activityMapper);
        ReflectionTestUtils.setField(service, "registrationMapper", mock(com.chengyinhub.business.mapper.CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(service, "teamMapper", mock(PlayTeamMapper.class));
        ReflectionTestUtils.setField(service, "attemptMapper", attemptMapper);
        ReflectionTestUtils.setField(service, "playNoteMapper", playNoteMapper);
        ReflectionTestUtils.setField(service, "clock", (AdvancedGameClock) () -> now);
        ReflectionTestUtils.setField(service, "random", (AdvancedGameRandom) bound -> 0);
        com.chengyinhub.business.service.support.CurrentPlayTestFixtures.installOn(service);

        // App / 手机号账号:没有小程序 openid
        UmsMemberMapper members = mock(UmsMemberMapper.class);
        when(members.selectUmsMemberById(MEMBER_ID)).thenReturn(new UmsMember());
        // 与生产 WxContentSecurityServiceImpl.checkText 同一合同:openid 为空 ⇒ MSG_UNAVAILABLE(fail-close)
        IWxContentSecurityService security = mock(IWxContentSecurityService.class);
        when(security.checkText(anyString(), isNull())).thenReturn(IWxContentSecurityService.MSG_UNAVAILABLE);
        ReflectionTestUtils.setField(service, "wxContentSecurityService", security);
        ReflectionTestUtils.setField(service, "umsMemberMapper", members);

        GameRuntimeSession session = new GameRuntimeSession();
        session.setId(SESSION_ID);
        session.setActivityId(ACTIVITY_ID);
        session.setTopicId(TOPIC_ID);
        session.setNodeId(NODE_ID);
        session.setTemplateId(39L);
        session.setOwnerType(GameRuntimeSession.OWNER_PLAYER);
        session.setOwnerId(MEMBER_ID);
        session.setConfigSnapshotJson(NOTE_CONFIG);
        session.setStateJson("{}");
        session.setStatus(GameRuntimeSession.STATUS_RUNNING);
        session.setVersion(0);
        session.setScore(0);
        session.setStartedAt(now);
        when(sessionMapper.selectAccessibleById(SESSION_ID, MEMBER_ID)).thenReturn(session);
        when(sessionMapper.updateStateCas(any())).thenReturn(1);
        when(playNoteMapper.insert(any())).thenReturn(1);
        when(attemptMapper.selectByIdempotencyKey("note-app-1")).thenReturn(null);

        Map<String, Object> payload = new HashMap<>();
        payload.put("text", "天是灰的");
        assertDoesNotThrow(() -> service.act(MEMBER_ID, SESSION_ID, 0, "note-app-1", "SUBMIT_NOTE", payload),
                "无小程序 openid 的会员留言被 fail-close 拦下 ⇒ 留言站永远完不成(routes16 N5 回归)");
    }
}
