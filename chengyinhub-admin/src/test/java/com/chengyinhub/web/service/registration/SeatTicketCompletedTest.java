package com.chengyinhub.web.service.registration;

import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.vo.SeatInvitationVO;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 同伴席位票的「已通关」:只看本人的勋章和本人的局,整列表各查一次;口径和报名票一样。 */
class SeatTicketCompletedTest {
    private static final long ME = 7L, OTHER = 8L, TOPIC = 4L;
    private final PlayerBadgeMapper badges = mock(PlayerBadgeMapper.class);
    private final TopicRouteSessionMapper runs = mock(TopicRouteSessionMapper.class);
    private final RegistrationQueryApplication app = new RegistrationQueryApplication();

    @BeforeEach void wire() {
        ReflectionTestUtils.setField(app, "playerBadgeMapper", badges);
        ReflectionTestUtils.setField(app, "topicRouteSessionMapper", runs);
    }

    private static SeatInvitationVO seat(long topicId, long invitee, long claimedAt) {
        SeatInvitationVO v = new SeatInvitationVO();
        v.setOwnerType(1L); v.setOwnerId(topicId); v.setTopicId(topicId); v.setTopicProductType(1);
        v.setInviteeMemberId(invitee); v.setClaimedAt(new Date(claimedAt));
        return v;
    }
    private static PlayerBadge badge(long topicId, long at) {
        PlayerBadge b = new PlayerBadge(); b.setBadgeCode("TOPIC_FINISH_" + topicId); b.setSourceId(topicId); b.setObtainTime(new Date(at)); return b;
    }
    private static TopicRouteSession run(long topicId, int status, long at) {
        TopicRouteSession s = new TopicRouteSession(); s.setActivityId(0L); s.setTopicId(topicId); s.setStatus(status); s.setCreateTime(new Date(at)); return s;
    }

    @Test void mineIsClearedAndUnfinishedIsNot() {
        when(badges.selectListByMember(ME)).thenReturn(List.of(badge(TOPIC, 2000)));
        SeatInvitationVO done = seat(TOPIC, ME, 1000), walking = seat(5L, ME, 1000);
        app.attachSeatCompleted(ME, List.of(done, walking));
        assertEquals(Boolean.TRUE, done.getTopicCompleted()); assertEquals("CLEARED", done.getClearState());
        assertEquals(Boolean.FALSE, walking.getTopicCompleted()); assertEquals("NOT_CLEARED", walking.getClearState());
    }

    @Test void wholeListReadsBadgesOnceAndRunsOnceWithMyIdOnly() {
        app.attachSeatCompleted(ME, List.of(seat(4L, ME, 1), seat(5L, ME, 1), seat(6L, ME, 1)));
        verify(badges, times(1)).selectListByMember(ME); verify(runs, times(1)).selectLatestByTopics(eq(ME), argThat(ids -> ids.size() == 3));
        verifyNoMoreInteractions(badges, runs);
    }

    @Test void someoneElsesSeatIsNeverFilled() {
        SeatInvitationVO theirs = seat(TOPIC, OTHER, 1000);
        app.attachSeatCompleted(ME, List.of(theirs));
        assertNull(theirs.getTopicCompleted()); assertNull(theirs.getClearState()); verifyNoInteractions(badges, runs);
    }

    @Test void oldFinishBeforeTheSeatOrANewerRunningRunDoesNotCount() {
        when(badges.selectListByMember(ME)).thenReturn(List.of(badge(4L, 500), badge(5L, 2000)));
        when(runs.selectLatestByTopics(eq(ME), anyCollection())).thenReturn(List.of(run(5L, TopicRouteSession.STATUS_RUNNING, 3000)));
        SeatInvitationVO before = seat(4L, ME, 1000), again = seat(5L, ME, 1000);
        app.attachSeatCompleted(ME, List.of(before, again));
        assertEquals("NOT_CLEARED", before.getClearState()); assertEquals("NOT_CLEARED", again.getClearState());
    }

    @Test void legacyTopicWithoutTypeAndReadFailureLeaveBothNull() {
        SeatInvitationVO legacy = seat(TOPIC, ME, 1000); legacy.setTopicProductType(null);
        app.attachSeatCompleted(ME, List.of(legacy)); assertNull(legacy.getClearState()); verifyNoInteractions(badges, runs);
        when(badges.selectListByMember(ME)).thenThrow(new IllegalStateException("db"));
        SeatInvitationVO broken = seat(TOPIC, ME, 1000);
        assertDoesNotThrow(() -> app.attachSeatCompleted(ME, List.of(broken))); assertNull(broken.getTopicCompleted()); assertNull(broken.getClearState());
    }

    @Test void lookIsReadOnceAndOnlyForDiceTopicsAndFailureKeepsTheTicket() {
        CmsTopicMapper topics = mock(CmsTopicMapper.class); ReflectionTestUtils.setField(app, "cmsTopicMapper", topics);
        SeatInvitationVO dice = seat(TOPIC, ME, 1), plain = seat(5L, ME, 1); dice.setDiceOn(true);
        app.attachSeatLook(List.of(plain)); verifyNoInteractions(topics);
        Map<String, Object> face = new HashMap<>(); face.put("id", TOPIC); face.put("lookJson", "{\"style\":\"PAPER\"}");
        when(topics.selectTicketFaceByIds(List.of(TOPIC))).thenReturn(List.of(face));
        app.attachSeatLook(List.of(dice, plain));
        assertEquals("{\"style\":\"PAPER\"}", dice.getLookJson()); assertNull(plain.getLookJson()); verify(topics, times(1)).selectTicketFaceByIds(any());
        when(topics.selectTicketFaceByIds(any())).thenThrow(new IllegalStateException("db"));
        assertDoesNotThrow(() -> app.attachSeatLook(List.of(dice)));
    }
}
