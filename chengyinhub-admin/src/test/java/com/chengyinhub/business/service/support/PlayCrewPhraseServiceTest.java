package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CrewPhrase;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.mapper.PlayCrewMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.impl.ImServiceImpl;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

/** 一键固定短句:服务层的顺序、开关、归属、限流与重试。真库与真发送路径见 PlayCrewMySqlIT。 */
class PlayCrewPhraseServiceTest {
    private static final long MEMBER = 56, TEAM = 300, CHAT = 404, MESSAGE = 9001;
    private final PlayTeamMapper teams = mock(PlayTeamMapper.class);
    private final PlayCrewMapper crews = mock(PlayCrewMapper.class);
    private final IImService channels = mock(IImService.class);
    private final ISysConfigService config = mock(ISysConfigService.class);
    private final PlayCrewService service = new PlayCrewService(crews, teams, channels, config);
    private final PlayTeam crew = new PlayTeam();
    private final UUID request = UUID.randomUUID();

    @BeforeEach void ready() {
        when(config.selectConfigByKey(PlayCrewService.SWITCH_KEY)).thenReturn("true");
        crew.setId(TEAM);
        crew.setOwnerType(91);
        crew.setOwnerId(-45L);
        crew.setLeaderMemberId(45L);
        crew.setJoinMode(1);
        crew.setStatus(PlayTeam.STATUS_RECRUITING);
        crew.setExpireTime(new Date(System.currentTimeMillis() + 3600_000L));
        when(teams.selectPlayTeamByIdForUpdate(TEAM)).thenReturn(crew);
        when(crews.lockActiveAccount(MEMBER)).thenReturn(MEMBER);
        when(crews.allowed(eq(TEAM), eq(MEMBER), any())).thenReturn(true);
        when(crews.conversation(TEAM, MEMBER)).thenReturn(CHAT);
        when(crews.sentMessage(anyLong(), anyLong(), anyString())).thenReturn(null);
        ImMessage sent = new ImMessage();
        sent.setId(MESSAGE);
        when(channels.sendCrewPhrase(eq(MEMBER), eq(CHAT), any(), eq(request.toString()))).thenReturn(sent);
        when(crews.sentAt(MESSAGE)).thenReturn(new Date(1_798_000_000_000L));
    }

    @Test void fourFixedSentencesInAFixedOrder() {
        assertEquals(List.of("READY", "WAIT", "ARRIVED", "HELP"), Arrays.stream(CrewPhrase.values()).map(Enum::name).toList());
        var list = service.phrases().get("phrases");
        assertEquals(List.of(
                new PlayCrewService.Phrase("READY", "准备好了", "I'm ready"),
                new PlayCrewService.Phrase("WAIT", "等我一下", "Wait for me"),
                new PlayCrewService.Phrase("ARRIVED", "我到了", "I'm here"),
                new PlayCrewService.Phrase("HELP", "需要帮忙", "I need help")), list);
        assertThrows(UnsupportedOperationException.class, () -> list.add(list.get(0)), "回给调用方的是只读列表");
        assertEquals(List.of("phraseId", "text", "textEn"), Arrays.stream(PlayCrewService.Phrase.class.getRecordComponents())
                .map(java.lang.reflect.RecordComponent::getName).toList(), "字段名与 App 一致");
        assertEquals("{\"phraseId\":\"WAIT\"}", CrewPhrase.WAIT.marker());
        assertEquals(CrewPhrase.HELP, CrewPhrase.of(" help "));
        assertNull(CrewPhrase.of("需要帮忙"), "只认 id,不认文本");
    }

    @Test void sendsTheServerTextThroughTheChatPathAndReturnsIdAndTime() {
        PlayCrewService.Sent sent = service.sendPhrase(MEMBER, TEAM, CHAT, "arrived", request);
        assertEquals(new PlayCrewService.Sent(MESSAGE, 1_798_000_000_000L), sent);
        verify(channels).sendCrewPhrase(MEMBER, CHAT, CrewPhrase.ARRIVED, request.toString());
        verify(channels, never()).send(any(), any(), any(), any(), any(), any(), any());
        verify(channels, never()).send(any(), any(), any(), any(), any(), any());
    }

    @Test void unknownPhraseSwitchOffAndBadInput() {
        rejected(400, PlayCrewService.PHRASE_UNKNOWN, () -> service.sendPhrase(MEMBER, TEAM, CHAT, "HELLO", request));
        rejected(400, PlayCrewService.PHRASE_UNKNOWN, () -> service.sendPhrase(MEMBER, TEAM, CHAT, null, request));
        rejected(400, PlayCrewService.BAD_REQUEST, () -> service.sendPhrase(MEMBER, TEAM, CHAT, "READY", null));
        rejected(400, PlayCrewService.BAD_REQUEST, () -> service.sendPhrase(MEMBER, 0L, CHAT, "READY", request));
        when(config.selectConfigByKey(PlayCrewService.SWITCH_KEY)).thenReturn("false");
        rejected(404, PlayCrewService.OFF, service::phrases);
        rejected(404, PlayCrewService.OFF, () -> service.sendPhrase(MEMBER, TEAM, CHAT, "READY", request));
        verifyNoInteractions(channels);
    }

    @Test void notAMemberWrongConversationAndInactiveAccount() {
        when(crews.allowed(eq(TEAM), eq(MEMBER), any())).thenReturn(false);
        rejected(404, PlayCrewService.GONE, () -> service.sendPhrase(MEMBER, TEAM, CHAT, "READY", request));
        when(crews.allowed(eq(TEAM), eq(MEMBER), any())).thenReturn(true);
        rejected(404, PlayCrewService.GONE, () -> service.sendPhrase(MEMBER, TEAM, CHAT + 1, "READY", request));
        when(crews.lockActiveAccount(MEMBER)).thenReturn(null);
        rejected(401, null, () -> service.sendPhrase(MEMBER, TEAM, CHAT, "READY", request));
        verifyNoInteractions(channels);
    }

    @Test void limitsAnswer429AndARetryOfAnAlreadySentRequestSkipsThem() {
        when(crews.recentPhrases(eq(MEMBER), eq(CHAT), isNull(), anyList(), eq(60))).thenReturn(20);
        rejected(429, PlayCrewService.PHRASE_TOO_FAST, () -> service.sendPhrase(MEMBER, TEAM, CHAT, "READY", request));
        when(crews.recentPhrases(eq(MEMBER), eq(CHAT), isNull(), anyList(), eq(60))).thenReturn(19);
        when(crews.recentPhrases(MEMBER, CHAT, CrewPhrase.READY.marker(), null, 5)).thenReturn(1);
        rejected(429, PlayCrewService.PHRASE_TOO_FAST, () -> service.sendPhrase(MEMBER, TEAM, CHAT, "READY", request));
        verifyNoInteractions(channels);
        // 同一 requestId 已发过:不再数限流,交给发送路径回原消息
        when(crews.sentMessage(CHAT, MEMBER, request.toString())).thenReturn(MESSAGE);
        assertEquals(MESSAGE, service.sendPhrase(MEMBER, TEAM, CHAT, "READY", request).messageId());
    }

    @Test void theOnlyWaiverTakesThePhraseEnumAndNoString() {
        List<Method> waivers = Arrays.stream(ImServiceImpl.class.getDeclaredMethods())
                .filter(method -> method.getName().equals("textCheckWaived")).toList();
        assertEquals(1, waivers.size());
        Method waiver = waivers.get(0);
        assertTrue(Modifier.isPrivate(waiver.getModifiers()));
        assertArrayEquals(new Class<?>[]{CrewPhrase.class}, waiver.getParameterTypes());
    }

    private static ServiceException rejected(int code, String errorCode, Executable action) {
        ServiceException failure = assertThrows(ServiceException.class, action);
        assertEquals(code, failure.getCode());
        if (errorCode != null) assertEquals(errorCode, failure.getDetailMessage());
        return failure;
    }
}
