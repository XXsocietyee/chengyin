package com.chengyinhub.business.service.impl;

import static com.chengyinhub.business.service.impl.PlayPresenceRulesTest.row;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.List;
import com.chengyinhub.business.domain.PlayPresenceCandidate;
import org.junit.jupiter.api.Test;

/** 公开队伍的可见规则 PlayPresenceRules.team:每条规则单独一个用例(docs/api/play-open-teams.md「Who sees a team」)。 */
class PlayOpenTeamRulesTest
{
    private static final long VIEWER = 1L;
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 22);

    private static PlayPresenceRules.TeamSight sight(PlayPresenceCandidate viewer, PlayPresenceCandidate... members)
    {
        return PlayPresenceRules.team(VIEWER, viewer, List.of(members), TODAY, false);
    }

    private static List<Long> named(PlayPresenceRules.TeamSight sight)
    {
        return sight.named.stream().map(PlayPresenceCandidate::getMemberId).toList();
    }

    private static PlayPresenceCandidate minor(long id)
    {
        PlayPresenceCandidate row = row(id);
        row.setAgeBand("TEEN_LATE");
        return row;
    }

    private static PlayPresenceCandidate friend(PlayPresenceCandidate row)
    {
        row.setFriend(1);
        return row;
    }

    @Test
    void adultsSeeATeamOfAdultStrangersWithEveryoneNamed()
    {
        PlayPresenceRules.TeamSight sight = sight(row(VIEWER), row(2), row(3));
        assertTrue(sight.visible);
        assertFalse(sight.friend);
        assertEquals(List.of(2L, 3L), named(sight));
    }

    @Test
    void aBlockWithAnyMemberHidesTheWholeTeam_inBothDirections()
    {
        // selectCandidates 的 blocked 已经是「任一方向」;这里分别模拟队长与普通队员
        PlayPresenceCandidate leaderBlocked = row(2);
        leaderBlocked.setBlocked(1);
        assertFalse(sight(row(VIEWER), leaderBlocked, row(3)).visible, "与队长有拉黑");
        PlayPresenceCandidate memberBlocked = row(3);
        memberBlocked.setBlocked(1);
        assertFalse(sight(row(VIEWER), row(2), memberBlocked).visible, "与普通队员有拉黑");
        // 即使队里还有互关好友也一样
        PlayPresenceCandidate blockedLast = row(4);
        blockedLast.setBlocked(1);
        assertFalse(sight(row(VIEWER), friend(row(2)), row(3), blockedLast).visible, "有好友也不行");
        // 被拉黑的人账号已停用也照样挡住
        PlayPresenceCandidate gone = row(5);
        gone.setBlocked(1);
        gone.setStatus(0);
        assertFalse(sight(row(VIEWER), row(2), gone).visible, "停用账号的拉黑也算");
    }

    @Test
    void aViewerWhoIsNotAConfirmedAdultSeesOnlyTeamsWithAFriend()
    {
        assertFalse(sight(minor(VIEWER), row(2), row(3)).visible, "全是陌生人");
        PlayPresenceCandidate unknown = row(VIEWER);
        unknown.setAgeBand("UNKNOWN");
        assertFalse(sight(unknown, row(2)).visible, "年龄未知 = 不是成年");
        PlayPresenceCandidate unreadable = row(VIEWER);
        unreadable.setAgeBand("TEEN_LATE");
        unreadable.setAdultFrom("not-a-date");
        assertFalse(sight(unreadable, row(2)).visible, "读不出来 = 不是成年");
        PlayPresenceRules.TeamSight withFriend = sight(minor(VIEWER), row(2), friend(row(3)));
        assertTrue(withFriend.visible);
        assertTrue(withFriend.friend);
        // 陌生成年人只计数、不露名字
        assertEquals(List.of(3L), named(withFriend));
    }

    @Test
    void aTeamWithAMemberWhoIsNotAConfirmedAdultIsShownOnlyToTheirFriends()
    {
        assertFalse(sight(row(VIEWER), row(2), minor(3)).visible, "成年陌生人看不到有未成年人的队");
        assertFalse(sight(row(VIEWER), friend(row(2)), minor(3)).visible, "是别的队员的好友也不行");
        PlayPresenceRules.TeamSight ok = sight(row(VIEWER), row(2), friend(minor(3)));
        assertTrue(ok.visible, "是那位未成年人的好友");
        assertEquals(List.of(2L, 3L), named(ok));
    }

    @Test
    void membersNotVisibleToTheViewerAreCountedButNotNamed()
    {
        PlayPresenceCandidate deleted = row(4);
        deleted.setDeregisterStatus("DEREGISTERED");
        PlayPresenceRules.TeamSight sight = sight(minor(VIEWER), friend(row(2)), row(3), deleted);
        assertTrue(sight.visible);
        assertEquals(List.of(2L), named(sight), "陌生成年人与已注销的人都不露名字");
    }

    @Test
    void theViewerMustBeAnActiveAccount_andTheViewerRowIsSkipped()
    {
        assertFalse(sight(null, row(2)).visible, "读不到观看者");
        PlayPresenceCandidate disabled = row(VIEWER);
        disabled.setStatus(0);
        assertFalse(sight(disabled, row(2)).visible, "观看者停用");
        assertFalse(sight(row(VIEWER)).visible, "空队");
        assertEquals(List.of(2L), named(sight(row(VIEWER), row(VIEWER), row(2))));
    }
}
