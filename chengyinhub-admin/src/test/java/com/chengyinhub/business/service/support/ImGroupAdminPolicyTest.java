package com.chengyinhub.business.service.support;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.mapper.ImGroupExtrasMapper;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 群管理员按群背后的业务关系判定：俱乐部主理人/联合主理人/运营、队长、局主；其它会话一律否。 */
class ImGroupAdminPolicyTest {

    @Test
    void routesEachGroupKindToItsOwnTruthSource() {
        ImGroupExtrasMapper mapper = mock(ImGroupExtrasMapper.class);
        ImGroupAdminPolicy policy = policy(mapper);
        when(mapper.countClubAdmin(7L, 9L)).thenReturn(1);
        when(mapper.countTeamLeader(8L, 9L)).thenReturn(1);
        when(mapper.countHangoutOwner(300L, 9L)).thenReturn(1);

        assertTrue(policy.isAdmin(group(200L, "club_7"), 9L));
        assertTrue(policy.isAdmin(group(201L, "team_8"), 9L));
        assertTrue(policy.isAdmin(group(300L, "hangout_5"), 9L));
        assertFalse(policy.isAdmin(group(200L, "club_7"), 1L), "普通成员不是管理员");
    }

    @Test
    void nonGroupsAndMalformedKeysAreNeverAdmin() {
        ImGroupExtrasMapper mapper = mock(ImGroupExtrasMapper.class);
        ImGroupAdminPolicy policy = policy(mapper);
        ImConversation single = group(100L, "club_7");
        single.setType(ImConversation.TYPE_SINGLE);
        assertFalse(policy.isAdmin(single, 9L));
        assertFalse(policy.isAdmin(group(200L, "club_x"), 9L));
        assertFalse(policy.isAdmin(group(200L, "other_7"), 9L));
        assertFalse(policy.isAdmin(null, 9L));
        assertFalse(policy.isAdmin(group(200L, "club_7"), null));
        verify(mapper, never()).countClubAdmin(anyLong(), anyLong());
        assertNull(ImGroupAdminPolicy.idOf("club_0", "club_"));
        assertNull(ImGroupAdminPolicy.idOf("club_-3", "club_"));
    }

    private static ImGroupAdminPolicy policy(ImGroupExtrasMapper mapper) {
        ImGroupAdminPolicy policy = new ImGroupAdminPolicy();
        ReflectionTestUtils.setField(policy, "extrasMapper", mapper);
        return policy;
    }

    private static ImConversation group(long id, String bizKey) {
        ImConversation c = new ImConversation();
        c.setId(id); c.setType(ImConversation.TYPE_GROUP); c.setBizKey(bizKey); c.setStatus(0);
        return c;
    }
}
