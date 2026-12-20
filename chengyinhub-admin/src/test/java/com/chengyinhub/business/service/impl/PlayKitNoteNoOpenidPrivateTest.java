package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.GameRuntimeSession;
import com.chengyinhub.business.domain.PlayNote;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.GameRuntimeSessionMapper;
import com.chengyinhub.business.mapper.PlayAttemptLogMapper;
import com.chengyinhub.business.mapper.PlayNoteMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.ISensitiveContentLibrary;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.support.AdvancedGameClock;
import com.chengyinhub.business.service.support.AdvancedGameRandom;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * routes16 cloud-2 F1(业主决定):没有小程序 openid 的会员,留言只过自建敏感词库;
 * 过了就存成仅本人可见(del_flag=2,不进别人的 previous),本站照常完成;词库命中照旧拒。
 * 有 openid 的会员仍走 msgSecCheck,存成公开。
 */
class PlayKitNoteNoOpenidPrivateTest {

    private static final long MEMBER_ID = 7L;
    private static final long SESSION_ID = 51L;
    private static final String NOTE_CONFIG = "{\"schemaVersion\":1,\"note\":{\"enabled\":true,"
            + "\"title\":\"写一句留给下一个人\",\"prompt\":\"你看到窗外什么\",\"maxLength\":40,"
            + "\"presets\":[\"天是灰的\"],\"showPrevious\":3,\"xp\":3}}";

    private final PlayNoteMapper notes = mock(PlayNoteMapper.class);
    private final IWxContentSecurityService security = mock(IWxContentSecurityService.class);
    private final ISensitiveContentLibrary library = mock(ISensitiveContentLibrary.class);

    private AdvancedGameRuntimeServiceImpl service(String openid) {
        Date now = new Date(1789017600000L);
        GameRuntimeSessionMapper sessionMapper = mock(GameRuntimeSessionMapper.class);
        PlayAttemptLogMapper attemptMapper = mock(PlayAttemptLogMapper.class);
        CmsActivityMapper activityMapper = mock(CmsActivityMapper.class);
        CmsActivity activity = new CmsActivity();
        activity.setId(9L);
        activity.setTopicId(19L);
        when(activityMapper.selectCmsActivityById(9L)).thenReturn(activity);

        AdvancedGameRuntimeServiceImpl service = new AdvancedGameRuntimeServiceImpl();
        AdvancedActionTestFixtures.transactions(service);
        ReflectionTestUtils.setField(service, "sessionMapper", sessionMapper);
        ReflectionTestUtils.setField(service, "nodeMapper", mock(com.chengyinhub.business.mapper.CmsTopicNodeMapper.class));
        ReflectionTestUtils.setField(service, "templateMapper", mock(CmsMemberTemplateMapper.class));
        ReflectionTestUtils.setField(service, "activityMapper", activityMapper);
        ReflectionTestUtils.setField(service, "registrationMapper", mock(com.chengyinhub.business.mapper.CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(service, "teamMapper", mock(PlayTeamMapper.class));
        ReflectionTestUtils.setField(service, "attemptMapper", attemptMapper);
        ReflectionTestUtils.setField(service, "playNoteMapper", notes);
        ReflectionTestUtils.setField(service, "clock", (AdvancedGameClock) () -> now);
        ReflectionTestUtils.setField(service, "random", (AdvancedGameRandom) bound -> 0);
        com.chengyinhub.business.service.support.CurrentPlayTestFixtures.installOn(service);

        UmsMemberMapper members = mock(UmsMemberMapper.class);
        UmsMember member = new UmsMember();
        member.setWxOpenId(openid);
        when(members.selectUmsMemberById(MEMBER_ID)).thenReturn(member);
        when(security.checkText(anyString(), isNull())).thenReturn(IWxContentSecurityService.MSG_UNAVAILABLE);
        ReflectionTestUtils.setField(service, "wxContentSecurityService", security);
        ReflectionTestUtils.setField(service, "umsMemberMapper", members);
        ReflectionTestUtils.setField(service, "sensitiveLibrary", library);

        GameRuntimeSession session = new GameRuntimeSession();
        session.setId(SESSION_ID);
        session.setActivityId(9L);
        session.setTopicId(19L);
        session.setNodeId(29L);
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
        when(notes.insert(any())).thenReturn(1);
        return service;
    }

    private static Map<String, Object> note(String text) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("text", text);
        return payload;
    }

    @Test
    void noOpenidPassingTheLibraryIsSavedPrivateAndSkipsWeChat() {
        AdvancedGameRuntimeServiceImpl service = service(null);
        PlayNote own = new PlayNote();
        own.setMemberId(MEMBER_ID);
        own.setContent("天是灰的");
        own.setDelFlag(PlayNote.DEL_FLAG_PRIVATE);
        when(notes.selectOwnNote(29L, MEMBER_ID)).thenReturn(own);

        Map<String, Object> view = service.act(MEMBER_ID, SESSION_ID, 0, "note-p-1", "SUBMIT_NOTE", note("天是灰的"));

        Map<?, ?> kit = (Map<?, ?>) ((Map<?, ?>) view.get("playKit")).get("note");
        assertEquals(true, kit.get("done"), "本站照常完成,不卡死");
        assertEquals("天是灰的", ((Map<?, ?>) kit.get("mine")).get("text"), "本人仍看得到自己那句");

        ArgumentCaptor<PlayNote> saved = ArgumentCaptor.forClass(PlayNote.class);
        verify(notes).insert(saved.capture());
        assertEquals(PlayNote.DEL_FLAG_PRIVATE, saved.getValue().getDelFlag(), "仅本人可见,不进别人的 previous");
        verify(security, never()).checkText(anyString(), any());
    }

    @Test
    void noOpenidHittingTheLibraryIsStillRejected() {
        AdvancedGameRuntimeServiceImpl service = service("");
        when(library.blockingCategory(anyString(), any(), any())).thenReturn("POLITICS");

        RuntimeException refused = assertThrows(RuntimeException.class,
                () -> service.act(MEMBER_ID, SESSION_ID, 0, "note-p-2", "SUBMIT_NOTE", note("天是灰的")));
        assertEquals("这句话不能留下，换一句", refused.getMessage());
        verify(notes, never()).insert(any());
    }

    @Test
    void miniProgramMemberStillGoesThroughMsgSecCheckAndIsPublic() {
        AdvancedGameRuntimeServiceImpl service = service("o-mini-1");
        when(security.checkText("天是灰的", "o-mini-1")).thenReturn(null);

        service.act(MEMBER_ID, SESSION_ID, 0, "note-p-3", "SUBMIT_NOTE", note("天是灰的"));

        ArgumentCaptor<PlayNote> saved = ArgumentCaptor.forClass(PlayNote.class);
        verify(notes).insert(saved.capture());
        assertEquals(PlayNote.DEL_FLAG_VISIBLE, saved.getValue().getDelFlag());
        verify(library, never()).blockingCategory(anyString(), any(), any());
    }
}
