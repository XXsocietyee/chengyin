package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import com.chengyinhub.business.domain.PlayPresenceCandidate;
import org.junit.jupiter.api.Test;

/** 在场名单的纯规则:每条规则单独一个用例(规则 1、2、4、5、6、7)。 */
class PlayPresenceRulesTest
{
    private static final long VIEWER = 1L;
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 22);

    static PlayPresenceCandidate row(long id)
    {
        PlayPresenceCandidate row = new PlayPresenceCandidate();
        row.setMemberId(id);
        row.setNickname("n" + id);
        row.setStatus(1);
        row.setDelFlag(0);
        row.setDeregisterStatus("NORMAL");
        row.setVisible(1);
        row.setBlocked(0);
        row.setFriend(0);
        row.setClub(0);
        row.setEventOk(1);
        row.setAgeBand("ADULT");
        return row;
    }

    private static List<Long> ids(PlayPresenceCandidate viewer, List<PlayPresenceCandidate> rows, Set<Long> mates, boolean event)
    {
        return PlayPresenceRules.allowed(VIEWER, viewer, rows, mates, event, TODAY, false, id -> String.valueOf(id))
                .stream().map(a -> a.row.getMemberId()).collect(Collectors.toList());
    }

    private static List<Long> ids(List<PlayPresenceCandidate> rows)
    {
        return ids(row(VIEWER), rows, Collections.emptySet(), false);
    }

    @Test
    void rule1_onlyPeopleWhoSaidYesAreListed()
    {
        PlayPresenceCandidate yes = row(2);
        PlayPresenceCandidate notAsked = row(3);
        notAsked.setVisible(null);
        PlayPresenceCandidate no = row(4);
        no.setVisible(0);
        assertEquals(List.of(2L), ids(List.of(yes, notAsked, no)));
    }

    @Test
    void rule2_teammatesSeeEachOtherEvenWithoutYes()
    {
        PlayPresenceCandidate mateNo = row(5);
        mateNo.setVisible(0);
        PlayPresenceCandidate mateNotAsked = row(6);
        mateNotAsked.setVisible(null);
        PlayPresenceCandidate strangerNo = row(7);
        strangerNo.setVisible(0);
        List<PlayPresenceRules.Allowed> out = PlayPresenceRules.allowed(VIEWER, row(VIEWER),
                List.of(mateNo, mateNotAsked, strangerNo), Set.of(5L, 6L), false, TODAY, false, String::valueOf);
        assertEquals(List.of(5L, 6L), out.stream().map(a -> a.row.getMemberId()).collect(Collectors.toList()));
        assertTrue(out.stream().allMatch(a -> PlayPresenceRules.TEAM.equals(a.relation)));
    }

    @Test
    void rule2_viewerWhoSaidNoStillGetsTheList()
    {
        PlayPresenceCandidate viewer = row(VIEWER);
        viewer.setVisible(0);
        assertEquals(List.of(2L), ids(viewer, List.of(row(2)), Collections.emptySet(), false));
    }

    @Test
    void rule4_groupsInOrderAndStableInsideAGroup()
    {
        List<PlayPresenceCandidate> rows = new ArrayList<>();
        PlayPresenceCandidate other = row(10);
        PlayPresenceCandidate club = row(11);
        club.setClub(1);
        PlayPresenceCandidate friend = row(12);
        friend.setFriend(1);
        friend.setClub(1);
        PlayPresenceCandidate mate = row(13);
        mate.setFriend(1);
        PlayPresenceCandidate other2 = row(9);
        rows.add(other);
        rows.add(club);
        rows.add(friend);
        rows.add(mate);
        rows.add(other2);
        List<PlayPresenceRules.Allowed> out = PlayPresenceRules.allowed(VIEWER, row(VIEWER), rows, Set.of(13L), false,
                TODAY, false, id -> "k" + (100 - id));
        assertEquals(List.of("TEAM", "FRIEND", "CLUB", "NONE", "NONE"),
                out.stream().map(a -> a.relation).collect(Collectors.toList()));
        // 组内按排序键(这里 k90 < k91),与输入顺序无关
        assertEquals(List.of(13L, 12L, 11L, 10L, 9L), out.stream().map(a -> a.row.getMemberId()).collect(Collectors.toList()));
        Collections.reverse(rows);
        assertEquals(List.of(13L, 12L, 11L, 10L, 9L), PlayPresenceRules.allowed(VIEWER, row(VIEWER), rows, Set.of(13L),
                false, TODAY, false, id -> "k" + (100 - id)).stream().map(a -> a.row.getMemberId()).collect(Collectors.toList()));
    }

    @Test
    void rule5_blockedDisabledDeletedOrBeingDeletedAreNeverListed_evenTeammates()
    {
        PlayPresenceCandidate blocked = row(20);
        blocked.setBlocked(1);
        PlayPresenceCandidate disabled = row(21);
        disabled.setStatus(2);
        PlayPresenceCandidate deleted = row(22);
        deleted.setDelFlag(2);
        PlayPresenceCandidate pending = row(23);
        pending.setDeregisterStatus("PENDING");
        PlayPresenceCandidate completed = row(24);
        completed.setDeregisterStatus("COMPLETED");
        PlayPresenceCandidate fine = row(25);
        assertEquals(List.of(25L), ids(row(VIEWER), List.of(blocked, disabled, deleted, pending, completed, fine),
                Set.of(20L, 21L, 22L, 23L, 24L), false));
    }

    @Test
    void rule6_eventListsOnlyPeopleWithAValidRegistration_evenTeammates()
    {
        PlayPresenceCandidate registered = row(30);
        PlayPresenceCandidate unregisteredMate = row(31);
        unregisteredMate.setEventOk(0);
        assertEquals(List.of(30L), ids(row(VIEWER), List.of(registered, unregisteredMate), Set.of(31L), true));
        // 非 EVENT 不看报名(队友排前)
        assertEquals(List.of(31L, 30L), ids(row(VIEWER), List.of(registered, unregisteredMate), Set.of(31L), false));
    }

    @Test
    void rule7_minorsSeeNoStrangersAndAreNotShownToStrangers()
    {
        PlayPresenceCandidate minorViewer = row(VIEWER);
        minorViewer.setAgeBand("TEEN_LATE");
        PlayPresenceCandidate stranger = row(40);
        PlayPresenceCandidate clubMate = row(41);
        clubMate.setClub(1);
        PlayPresenceCandidate friend = row(42);
        friend.setFriend(1);
        PlayPresenceCandidate teammate = row(43);
        assertEquals(List.of(43L, 42L), ids(minorViewer, List.of(stranger, clubMate, friend, teammate), Set.of(43L), false));

        PlayPresenceCandidate minorStranger = row(44);
        minorStranger.setAgeBand("TEEN_EARLY");
        PlayPresenceCandidate minorFriend = row(45);
        minorFriend.setAgeBand("UNKNOWN");
        minorFriend.setFriend(1);
        assertEquals(List.of(45L), ids(List.of(minorStranger, minorFriend)));
    }

    @Test
    void rule7_unreadableAgeCountsAsNotAdult()
    {
        PlayPresenceCandidate garbled = row(50);
        garbled.setAgeBand("NOT_A_BAND");
        PlayPresenceCandidate badDate = row(51);
        badDate.setAgeBand("TEEN_LATE");
        badDate.setAdultFrom("not-a-date");
        assertEquals(List.of(), ids(List.of(garbled, badDate)));
        // 观看者那一行读不到 → 按未成年,看不到陌生人
        assertEquals(List.of(), ids(null, List.of(row(52)), Collections.emptySet(), false));
        // adult_from 已到 → 成年(#453 规则)
        PlayPresenceCandidate grownUp = row(53);
        grownUp.setAgeBand("TEEN_LATE");
        grownUp.setAdultFrom("2026-12-01");
        assertEquals(List.of(53L), ids(List.of(grownUp)));
    }

    @Test
    void phaseOneUnrecordedBandFollowsAgePolicy()
    {
        PlayPresenceCandidate unrecorded = row(60);
        unrecorded.setAgeBand(null);
        assertTrue(PlayPresenceRules.isAdult(unrecorded, TODAY, false), "一期 teen access 关:#453 把未记录按成年");
        assertFalse(PlayPresenceRules.isAdult(unrecorded, TODAY, true), "二期 teen access 开:未记录按未成年");
    }

    @Test
    void viewerIsNeverListedToThemselves()
    {
        assertEquals(List.of(2L), ids(List.of(row(VIEWER), row(2))));
    }
}
