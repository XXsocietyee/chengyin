package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.service.IClubMemberService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * routes16 z22(业主):成员管理里主理人/管理员看得到成员当初的入会留言;普通成员、游客的名单不带。
 * /api/club/members 的名单查询本身不选 join_message,只对 canGovernClub 的人另查一次补上。
 */
class ClubRosterJoinMessageForGovernorsTest {
    private static final long CLUB = 990104L;
    private static final long LEAD = 990105L;
    private static final long WITH_NOTE = 990106L;
    private static final long WITHOUT_NOTE = 990107L;

    private static ClubMember row(long memberId, String message) {
        ClubMember cm = new ClubMember();
        cm.setMemberId(memberId);
        cm.setJoinMessage(message);
        return cm;
    }

    private static List<ClubMember> roster() {
        return new ArrayList<>(Arrays.asList(row(LEAD, null), row(WITH_NOTE, null), row(WITHOUT_NOTE, null)));
    }

    private static Club club() {
        Club club = new Club();
        club.setId(CLUB);
        club.setMemberId(LEAD);
        return club;
    }

    private static ApiClubController controller(IClubMemberService members) {
        ApiClubController controller = new ApiClubController();
        ReflectionTestUtils.setField(controller, "clubMemberService", members);
        return controller;
    }

    @Test
    void governorSeesTheJoinMessageOfMembersWhoLeftOne() {
        IClubMemberService members = mock(IClubMemberService.class);
        when(members.canGovernClub(any(Club.class), anyLong())).thenReturn(true);
        when(members.selectActiveJoinMessages(CLUB)).thenReturn(Arrays.asList(row(WITH_NOTE, "周末都有空,想一起跑城市定向")));
        List<ClubMember> list = roster();

        controller(members).applyOrganiserJoinMessages(club(), LEAD, list);

        assertEquals("周末都有空,想一起跑城市定向", list.get(1).getJoinMessage());
        assertNull(list.get(0).getJoinMessage());
        assertNull(list.get(2).getJoinMessage(), "没留言的成员不带这个字段");
    }

    @Test
    void ordinaryMemberNeverTriggersTheJoinMessageQuery() {
        IClubMemberService members = mock(IClubMemberService.class);
        when(members.canGovernClub(any(Club.class), anyLong())).thenReturn(false);
        List<ClubMember> list = roster();

        controller(members).applyOrganiserJoinMessages(club(), WITHOUT_NOTE, list);

        verify(members, never()).selectActiveJoinMessages(anyLong());
        for (ClubMember cm : list) assertNull(cm.getJoinMessage());
    }

    /** 名单查询(普通成员也走)不能把 join_message 带出去;留言查询只取在册、非空的行。 */
    @Test
    void sharedRosterQueryStillOmitsJoinMessageAndTheGovernorQueryIsScoped() throws Exception {
        String xml = new String(Files.readAllBytes(Paths.get(
                "../chengyinhub-system/src/main/resources/mapper/business/ClubMemberMapper.xml")), StandardCharsets.UTF_8);
        int listStart = xml.indexOf("<select id=\"selectClubMemberList\"");
        String list = xml.substring(listStart, xml.indexOf("</select>", listStart));
        assertTrue(!list.contains("join_message"), "共用名单查询不选 join_message");
        int msgStart = xml.indexOf("<select id=\"selectActiveJoinMessages\"");
        String messages = xml.substring(msgStart, xml.indexOf("</select>", msgStart));
        assertTrue(messages.contains("cm.status = 1") && messages.contains("cm.del_flag = 0")
                && messages.contains("cm.join_message is not null"), messages);
    }
}
