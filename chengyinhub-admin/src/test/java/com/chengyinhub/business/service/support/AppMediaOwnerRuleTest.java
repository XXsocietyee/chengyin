package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubRoleAssignment;
import com.chengyinhub.business.domain.MerchantOperator;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.mapper.ClubRoleAssignmentMapper;
import com.chengyinhub.business.mapper.MerchantOperatorMapper;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Media ownership check for clubs, profiles and posts: the shared rule. */
class AppMediaOwnerRuleTest {
    private static final long ME = 42L;
    private static final long OTHER = 77L;
    private static final String KEY_OTHER = "upload/0123456789abcdef0123456789abcdef.jpg";

    private final AppMediaAssetMapper assets = mock(AppMediaAssetMapper.class);
    private final ClubMemberMapper clubMembers = mock(ClubMemberMapper.class);
    private final ClubRoleAssignmentMapper clubRoles = mock(ClubRoleAssignmentMapper.class);
    private final MerchantOperatorMapper operators = mock(MerchantOperatorMapper.class);
    private final Map<Long, Map<String, Object>> registry = new HashMap<>();
    private final AppMediaOwnerRule rule = new AppMediaOwnerRule();

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(rule, "assets", assets);
        ReflectionTestUtils.setField(rule, "clubMembers", clubMembers);
        ReflectionTestUtils.setField(rule, "clubRoles", clubRoles);
        ReflectionTestUtils.setField(rule, "merchantOperators", operators);
        when(assets.selectOwnersByIds(anyCollection())).thenAnswer(call -> {
            List<Map<String, Object>> rows = new ArrayList<>();
            for (Object id : (Collection<?>) call.getArgument(0)) if (registry.containsKey(id)) rows.add(registry.get(id));
            return rows;
        });
        register(1L, ME, "upload/11111111111111111111111111111111.jpg", "APP");
        register(2L, OTHER, KEY_OTHER, "APP");
        register(3L, 55L, "upload/33333333333333333333333333333333.jpg", "APP");
        register(4L, 0L, "upload/44444444444444444444444444444444.jpg", "SYSTEM");
    }

    @Test
    void ownPictureIsAccepted() {
        assertDoesNotThrow(() -> rule.require(ME, "media-asset:1", null));
    }

    @Test
    void anotherAccountsApprovedPictureIsRefusedWithTheExisting403Text() {
        ServiceException refused = assertThrows(ServiceException.class, () -> rule.require(ME, "media-asset:2", null));
        assertEquals(403, refused.getCode());
        assertEquals("媒体不属于当前账号，请重新上传", refused.getMessage());
    }

    @Test
    void pictureStoredInTheSameRowIsAcceptedByIdOrByAddress() {
        assertDoesNotThrow(() -> rule.require(ME, "media-asset:2", null, "media-asset:2"));
        // address equals id: a stored signed address of the same storage object is the same picture
        assertDoesNotThrow(() -> rule.require(ME, "media-asset:2", null,
                "https://oss.example.com/" + KEY_OTHER + "?Expires=1&Signature=x"));
        assertDoesNotThrow(() -> rule.require(ME, "media-asset:2", null, "[\"media-asset:9\",\"media-asset:2\"]"));
        assertDoesNotThrow(() -> rule.require(ME, "media-asset:1;media-asset:2", null, "media-asset:5;media-asset:2"));
    }

    @Test
    void anotherPictureStoredElsewhereDoesNotCount() {
        assertThrows(ServiceException.class, () -> rule.require(ME, "media-asset:2", null, "media-asset:3", null, ""));
    }

    @Test
    void listIsRefusedWhenOneItemIsForeign() {
        assertThrows(ServiceException.class, () -> rule.require(ME, "media-asset:1;media-asset:2", null));
        assertThrows(ServiceException.class, () -> rule.require(ME, "[\"media-asset:1\",\"media-asset:2\"]", null));
    }

    @Test
    void officialSystemAndUnregisteredReferencesKeepTodaysRule() {
        assertDoesNotThrow(() -> rule.require(ME, "media-asset:4", null));
        assertDoesNotThrow(() -> rule.require(ME, "/profile/upload/2026/01/01/a.jpg", null));
        assertDoesNotThrow(() -> rule.require(ME, "", null));
        assertDoesNotThrow(() -> rule.require(null, "media-asset:2", null));
    }

    @Test
    void picturesAreLoadedInOneQueryAndTheTeamOnlyOnceWhenNeeded() {
        AtomicInteger loads = new AtomicInteger();
        Supplier<Set<Long>> team = () -> { loads.incrementAndGet(); return Set.of(OTHER, 55L); };
        rule.require(ME, "media-asset:1;media-asset:2;media-asset:3", team);
        verify(assets, times(1)).selectOwnersByIds(anyCollection());
        assertEquals(1, loads.get());
        rule.require(ME, "media-asset:1", team);
        assertEquals(1, loads.get(), "own pictures never load the team");
    }

    @Test
    void clubOwnerAndActiveManagersAndClubRoleHoldersAreColleagues() {
        Club club = new Club();
        club.setId(7L);
        club.setMemberId(OTHER);
        when(clubMembers.selectActiveAdminIds(7L)).thenReturn(List.of(55L));
        ClubRoleAssignment eventOnly = new ClubRoleAssignment();
        eventOnly.setScopeType("EVENT");
        eventOnly.setTargetMemberId(66L);
        ClubRoleAssignment clubWide = new ClubRoleAssignment();
        clubWide.setScopeType("CLUB");
        clubWide.setTargetMemberId(88L);
        when(clubRoles.selectActiveByClubAndScope(eq(7L), isNull(), any())).thenReturn(List.of(eventOnly, clubWide));
        Set<Long> team = rule.clubTeam(club).get();
        assertEquals(Set.of(OTHER, 55L, 88L), team);
        assertDoesNotThrow(() -> rule.require(ME, "media-asset:2;media-asset:3", rule.clubTeam(club)));
    }

    @Test
    void formerShopStaffsNewPictureIsRefusedWhileActiveStaffIsAccepted() {
        MerchantOperator active = operator(55L, MerchantOperator.STATUS_ACTIVE);
        MerchantOperator former = operator(OTHER, "REVOKED");
        when(operators.selectTeamByMerchantId(9L)).thenReturn(List.of(active, former));
        assertDoesNotThrow(() -> rule.require(ME, "media-asset:3", rule.shopTeam(9L, 100L)));
        assertThrows(ServiceException.class, () -> rule.require(ME, "media-asset:2", rule.shopTeam(9L, 100L)));
        // stored before the staff member left: kept
        assertDoesNotThrow(() -> rule.require(ME, "media-asset:2", rule.shopTeam(9L, 100L), "media-asset:2"));
        assertTrue(rule.shopTeam(9L, 100L).get().contains(100L));
    }

    @Test
    void nothingIsLoadedWithoutRegisteredReferences() {
        rule.require(ME, "https://example.com/a.png", () -> { throw new AssertionError(); });
        verify(assets, never()).selectOwnersByIds(anyCollection());
    }

    private void register(long id, long member, String key, String ownerType) {
        Map<String, Object> row = new HashMap<>();
        row.put("id", id);
        row.put("memberId", member);
        row.put("objectKey", key);
        row.put("ownerType", ownerType);
        registry.put(id, row);
    }

    private static MerchantOperator operator(long member, String status) {
        MerchantOperator operator = new MerchantOperator();
        operator.setOperatorMemberId(member);
        operator.setStatus(status);
        return operator;
    }
}
