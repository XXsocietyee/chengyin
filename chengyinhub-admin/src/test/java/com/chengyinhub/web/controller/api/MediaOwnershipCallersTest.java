package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.access.merchant.MerchantRoleCode;
import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubPost;
import com.chengyinhub.business.domain.GrowthBadge;
import com.chengyinhub.business.domain.MerchantOperator;
import com.chengyinhub.business.domain.MmsMerchant;
import com.chengyinhub.business.domain.UmsComment;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.dto.ClubPostMutationRequest;
import com.chengyinhub.business.domain.dto.ClubPostUpdateResult;
import com.chengyinhub.business.domain.dto.UmsMemberUpdateDTO;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.mapper.ClubRoleAssignmentMapper;
import com.chengyinhub.business.mapper.GrowthBadgeMapper;
import com.chengyinhub.business.mapper.MerchantOperatorMapper;
import com.chengyinhub.business.service.CommentPublicationService;
import com.chengyinhub.business.service.ICapabilityGuard;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubParticipationGuard;
import com.chengyinhub.business.service.IClubPostService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.service.IMerchantNodeDiscoveryService;
import com.chengyinhub.business.service.IMmsMerchantService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.impl.AppMediaAssetService;
import com.chengyinhub.business.service.support.AppMediaOwnerRule;
import com.chengyinhub.business.service.support.AppMediaReferenceGuard;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Media ownership check for clubs, profiles and posts, through the real entries: the real reference guard and the
 * real ownership rule over mocked rows. Every picture here is approved, so only ownership decides.
 */
class MediaOwnershipCallersTest {
    private static final long ME = 42L;
    private static final long STRANGER = 77L;
    private static final long COLLEAGUE = 55L;
    private static final long FORMER = 66L;
    private static final long CLUB_OWNER = 100L;
    private static final long CLUB_ID = 7L;
    private static final long MERCHANT_ID = 9L;
    private static final String HOST = "https://oss.example.com/";
    private static final String FOREIGN = "媒体不属于当前账号，请重新上传";

    private final AppMediaAssetMapper assets = mock(AppMediaAssetMapper.class);
    private final ClubMemberMapper clubMembers = mock(ClubMemberMapper.class);
    private final MerchantOperatorMapper operators = mock(MerchantOperatorMapper.class);
    private final Map<Long, Map<String, Object>> registry = new HashMap<>();
    private final AppMediaReferenceGuard guard = new AppMediaReferenceGuard();
    private final AppMediaOwnerRule rule = new AppMediaOwnerRule();

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(guard, "mapper", assets);
        ReflectionTestUtils.setField(guard, "assets", mock(AppMediaAssetService.class));
        ReflectionTestUtils.setField(rule, "assets", assets);
        ReflectionTestUtils.setField(rule, "clubMembers", clubMembers);
        ReflectionTestUtils.setField(rule, "clubRoles", mock(ClubRoleAssignmentMapper.class));
        ReflectionTestUtils.setField(rule, "merchantOperators", operators);
        when(assets.selectOwnersByIds(anyCollection())).thenAnswer(call -> {
            List<Map<String, Object>> rows = new ArrayList<>();
            for (Object id : (Collection<?>) call.getArgument(0)) if (registry.containsKey(id)) rows.add(registry.get(id));
            return rows;
        });
        register(1L, ME);
        register(2L, STRANGER);
        register(3L, COLLEAGUE);
        register(4L, FORMER);
        register(5L, CLUB_OWNER);
        when(clubMembers.selectActiveAdminIds(CLUB_ID)).thenReturn(List.of(ME, COLLEAGUE));
        MerchantOperator active = new MerchantOperator();
        active.setOperatorMemberId(COLLEAGUE);
        active.setStatus(MerchantOperator.STATUS_ACTIVE);
        MerchantOperator former = new MerchantOperator();
        former.setOperatorMemberId(FORMER);
        former.setStatus("REVOKED");
        when(operators.selectTeamByMerchantId(MERCHANT_ID)).thenReturn(List.of(active, former));
    }

    // ===== member profile: own, or stored in the member's own profile pictures =====

    @Test
    void profileAcceptsOwnPicture() {
        ProfileFixture f = profile(new UmsMember());
        f.request.setAvatar("media-asset:1");
        assertEquals(200, f.controller.updateUserInfo(f.request).get(AjaxResult.CODE_TAG));
    }

    @Test
    void profileRefusesAnotherAccountsApprovedPicture() {
        ProfileFixture f = profile(new UmsMember());
        f.request.setHeroBg(address(2L));
        ServiceException refused = assertThrows(ServiceException.class, () -> f.controller.updateUserInfo(f.request));
        assertEquals(403, refused.getCode());
        assertEquals(FOREIGN, refused.getMessage());
        verify(f.members, never()).updateUmsMember(any());
    }

    @Test
    void profileKeepsStoredPictureWhenTheAddressEqualsTheId() {
        UmsMember stored = new UmsMember();
        stored.setAvatar(address(2L) + "?Expires=1&Signature=x");
        ProfileFixture f = profile(stored);
        f.request.setAvatar("media-asset:2");
        f.request.setCasePics("media-asset:1;" + address(2L));
        assertEquals(200, f.controller.updateUserInfo(f.request).get(AjaxResult.CODE_TAG));
        ArgumentCaptor<UmsMember> saved = ArgumentCaptor.forClass(UmsMember.class);
        verify(f.members).updateUmsMember(saved.capture());
        assertEquals("media-asset:2", saved.getValue().getAvatar());
        assertEquals("media-asset:1;media-asset:2", saved.getValue().getCasePics());
    }

    @Test
    void profileTextFieldsDoNotCountAsStored() {
        UmsMember stored = new UmsMember();
        stored.setIntroduction("media-asset:2 " + address(2L));
        stored.setWebsite(address(2L));
        ProfileFixture f = profile(stored);
        f.request.setAvatar("media-asset:2");
        assertThrows(ServiceException.class, () -> f.controller.updateUserInfo(f.request));
    }

    // ===== comments: own only =====

    @Test
    void commentAcceptsOwnPicture() {
        CommentFixture f = comment();
        assertEquals(200, f.controller.addComment("1", "3", "5", "好玩", "0", address(1L)).get("code"));
        ArgumentCaptor<UmsComment> saved = ArgumentCaptor.forClass(UmsComment.class);
        verify(f.publication).publish(saved.capture());
        assertEquals("media-asset:1", saved.getValue().getImgArr());
    }

    @Test
    void commentRefusesAnotherAccountsApprovedPicture() {
        CommentFixture f = comment();
        AjaxResult result = f.controller.addComment("1", "3", "5", "好玩", "0", "media-asset:1;media-asset:2");
        assertEquals(FOREIGN, result.get("msg"));
        verify(f.publication, never()).publish(any());
    }

    // ===== club profile: own, club owner or active manager, or stored in the club's pictures =====

    @Test
    void clubProfileAcceptsOwnAndClubOwnerAndActiveManagerPictures() {
        ClubFixture f = club();
        Club body = clubBody();
        body.setLogo("media-asset:3");
        body.setCover(address(5L));
        assertEquals(200, f.controller.updateMine(body).get("code"));
        ArgumentCaptor<Club> saved = ArgumentCaptor.forClass(Club.class);
        verify(f.clubs).updateOwnedClubProfile(saved.capture(), eq(ME), any());
        assertEquals("media-asset:3", saved.getValue().getLogo());
        assertEquals("media-asset:5", saved.getValue().getCover());
        body.setLogo("media-asset:1");
        assertEquals(200, f.controller.updateMine(body).get("code"));
    }

    @Test
    void clubProfileRefusesFormerManagersNewPictureAndStrangersPicture() {
        ClubFixture f = club();
        Club body = clubBody();
        body.setLogo("media-asset:4");
        assertEquals(403, assertThrows(ServiceException.class, () -> f.controller.updateMine(body)).getCode());
        body.setLogo(address(2L));
        assertEquals(403, assertThrows(ServiceException.class, () -> f.controller.updateMine(body)).getCode());
        verify(f.clubs, never()).updateOwnedClubProfile(any(), anyLong(), any());
    }

    @Test
    void clubProfileKeepsPicturesStoredInTheClubRow() {
        ClubFixture f = club();
        f.row.setCaseImages("media-asset:9;" + address(4L));
        f.row.setCover("media-asset:2");
        f.row.setDescription(address(2L));
        Club body = clubBody();
        body.setLogo("media-asset:4");
        body.setCover(address(2L) + "?Signature=y");
        assertEquals(200, f.controller.updateMine(body).get("code"));
    }

    @Test
    void newClubAcceptsOwnPictureAndRefusesAnotherAccountsApprovedPicture() {
        ClubFixture f = club();
        Club body = clubBody();
        body.setId(null);
        body.setLogo("media-asset:1");
        body.setCaseImages("media-asset:3");
        assertEquals(403, assertThrows(ServiceException.class, () -> f.controller.apply(body)).getCode());
        verify(f.clubs, never()).insertClubWithinOwnerQuota(any(), org.mockito.ArgumentMatchers.anyInt());
    }

    // ===== club badge: own, club owner or active manager =====

    @Test
    void clubBadgeAcceptsManagersPictureAndRefusesFormerManagersNewPicture() {
        ClubFixture f = club();
        f.row.setMemberId(ME);
        when(f.badges.insertGrowthBadge(any())).thenAnswer(call -> {
            ((GrowthBadge) call.getArgument(0)).setId(11L);
            return 1;
        });
        assertEquals(200, f.controller.badgeCreate(badge("media-asset:3")).get("code"));
        assertEquals(403, assertThrows(ServiceException.class,
                () -> f.controller.badgeCreate(badge("media-asset:4"))).getCode());
        assertEquals(403, assertThrows(ServiceException.class,
                () -> f.controller.badgeCreate(badge(address(2L)))).getCode());
    }

    // ===== club posts: the author's own, or stored in the same post =====

    @Test
    void newPostRefusesAnotherAccountsApprovedPicture() {
        ClubFixture f = club();
        f.row.setMemberId(ME);
        ClubPost post = new ClubPost();
        post.setClubId(CLUB_ID);
        post.setContent("周末见");
        post.setImages("media-asset:1;media-asset:3");
        assertEquals(403, assertThrows(ServiceException.class, () -> f.controller.postCreate(post)).getCode());
        post.setImages("media-asset:1");
        assertEquals(200, f.controller.postCreate(post).get("code"));
    }

    @Test
    void postEditKeepsStoredPicturesAndRefusesNewForeignOnes() {
        ClubFixture f = club();
        ClubPost current = new ClubPost();
        current.setId(12L);
        current.setImages(address(2L));
        when(f.posts.selectClubPostById(12L)).thenReturn(current);
        when(f.posts.updatePost(eq(ME), eq(12L), any(), any(), any(), any()))
                .thenReturn(new ClubPostUpdateResult(current, true));
        ClubPostMutationRequest edit = new ClubPostMutationRequest();
        edit.setId(12L);
        edit.setContent("改个错字");
        edit.setImages("media-asset:2;media-asset:1");
        assertEquals(200, f.controller.postUpdate(edit).get("code"));
        edit.setImages("media-asset:2;media-asset:3");
        AjaxResult refused = f.controller.postUpdate(edit);
        assertEquals(403, refused.get("code"));
        assertEquals(FOREIGN, refused.get("msg"));
    }

    // ===== shop logo, QR code and cover: own, shop owner or active staff, or stored; gallery unchanged =====

    @Test
    void shopLogoAcceptsActiveStaffAndStoredAndRefusesFormerStaffAndStrangers() {
        ShopFixture f = shop();
        MmsMerchant patch = new MmsMerchant();
        patch.setLogo("media-asset:3");
        patch.setWechatQrcode(address(2L));
        assertEquals(200, f.controller.updateUserInfo(patch).get(AjaxResult.CODE_TAG));
        patch.setWechatQrcode(null);
        patch.setLogo("media-asset:4");
        assertEquals(403, assertThrows(ServiceException.class, () -> f.controller.updateUserInfo(patch)).getCode());
        f.merchant.setWechatQrcode(null);
        patch.setLogo("media-asset:2");
        assertEquals(403, assertThrows(ServiceException.class, () -> f.controller.updateUserInfo(patch)).getCode());
    }

    @Test
    void shopCoverIsCheckedWhileTheGalleryKeepsTodaysRule() {
        ShopFixture f = shop();
        MmsMerchant decor = new MmsMerchant();
        decor.setCoverImage("media-asset:1");
        decor.setGallery("[\"media-asset:2\",\"media-asset:4\"]");
        assertEquals(200, f.controller.saveDecor(decor).get(AjaxResult.CODE_TAG));
        decor.setCoverImage("media-asset:4");
        assertEquals(403, assertThrows(ServiceException.class, () -> f.controller.saveDecor(decor)).getCode());
    }

    // ===== fixtures =====

    private void register(long id, long member) {
        Map<String, Object> row = new HashMap<>();
        row.put("id", id);
        row.put("memberId", member);
        row.put("objectKey", key(id));
        row.put("ownerType", "APP");
        row.put("reviewState", "APPROVED");
        row.put("mediaType", "IMAGE");
        registry.put(id, row);
        when(assets.select(id)).thenReturn(row);
        when(assets.selectByObjectKey(key(id))).thenReturn(row);
    }

    private static String key(long id) {
        return "upload/" + String.valueOf(id).repeat(32).substring(0, 32) + ".jpg";
    }

    private static String address(long id) {
        return HOST + key(id);
    }

    private static class ProfileFixture {
        ApiUmsMemberController controller;
        IUmsMemberService members;
        UmsMemberUpdateDTO request = new UmsMemberUpdateDTO();
    }

    private ProfileFixture profile(UmsMember stored) {
        ProfileFixture f = new ProfileFixture();
        f.controller = new ApiUmsMemberController() {
            @Override public Long getAppUserId() { return ME; }
        };
        f.members = mock(IUmsMemberService.class);
        stored.setId(ME);
        when(f.members.selectUmsMemberById(ME)).thenReturn(stored);
        when(f.members.updateUmsMember(any())).thenReturn(1);
        ReflectionTestUtils.setField(f.controller, "umsMemberService", f.members);
        ReflectionTestUtils.setField(f.controller, "mediaReferences", guard);
        ReflectionTestUtils.setField(f.controller, "mediaOwnership", rule);
        ReflectionTestUtils.setField(f.controller, "nicknameSuggestionService",
                mock(com.chengyinhub.business.service.INicknameSuggestionService.class));
        ReflectionTestUtils.setField(f.controller, "wxContentSecurityService", mock(IWxContentSecurityService.class));
        ReflectionTestUtils.setField(f.controller, "profileReviewService",
                mock(com.chengyinhub.business.service.impl.ProfileReviewService.class));
        return f;
    }

    private static class CommentFixture {
        ApiCommentController controller;
        CommentPublicationService publication;
    }

    private CommentFixture comment() {
        CommentFixture f = new CommentFixture();
        f.controller = spy(new ApiCommentController());
        doReturn(ME).when(f.controller).getAppUserId();
        f.publication = mock(CommentPublicationService.class);
        IUmsMemberService members = mock(IUmsMemberService.class);
        when(members.selectUmsMemberById(ME)).thenReturn(new UmsMember());
        ReflectionTestUtils.setField(f.controller, "umsMemberService", members);
        ReflectionTestUtils.setField(f.controller, "commentPublicationService", f.publication);
        ReflectionTestUtils.setField(f.controller, "wxContentSecurityService", mock(IWxContentSecurityService.class));
        ReflectionTestUtils.setField(f.controller, "mediaReferenceGuard", guard);
        ReflectionTestUtils.setField(f.controller, "mediaOwnership", rule);
        return f;
    }

    private static class ClubFixture {
        ApiClubController controller;
        IClubService clubs;
        IClubPostService posts;
        GrowthBadgeMapper badges;
        Club row;
    }

    private ClubFixture club() {
        ClubFixture f = new ClubFixture();
        f.controller = spy(new ApiClubController());
        doReturn(ME).when(f.controller).getAppUserId();
        f.clubs = mock(IClubService.class);
        f.posts = mock(IClubPostService.class);
        f.badges = mock(GrowthBadgeMapper.class);
        f.row = new Club();
        f.row.setId(CLUB_ID);
        f.row.setMemberId(CLUB_OWNER);
        f.row.setName("周末城市漫步");
        when(f.clubs.selectClubById(CLUB_ID)).thenReturn(f.row);
        IClubMemberService members = mock(IClubMemberService.class);
        when(members.canGovernClub(any(Club.class), eq(ME))).thenReturn(true);
        ReflectionTestUtils.setField(f.controller, "clubService", f.clubs);
        ReflectionTestUtils.setField(f.controller, "clubMemberService", members);
        ReflectionTestUtils.setField(f.controller, "clubPostService", f.posts);
        ReflectionTestUtils.setField(f.controller, "growthBadgeMapper", f.badges);
        ReflectionTestUtils.setField(f.controller, "clubParticipationGuard", mock(IClubParticipationGuard.class));
        ReflectionTestUtils.setField(f.controller, "capabilityGuard", mock(ICapabilityGuard.class));
        ReflectionTestUtils.setField(f.controller, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(f.controller, "wxContentSecurityService", mock(IWxContentSecurityService.class));
        ReflectionTestUtils.setField(f.controller, "mediaReferences", guard);
        ReflectionTestUtils.setField(f.controller, "mediaOwnership", rule);
        return f;
    }

    private static Club clubBody() {
        Club body = new Club();
        body.setId(CLUB_ID);
        body.setName("周末城市漫步");
        return body;
    }

    private static Map<String, Object> badge(String icon) {
        Map<String, Object> body = new HashMap<>();
        body.put("clubId", CLUB_ID);
        body.put("badgeName", "到场勋章");
        body.put("iconUrl", icon);
        return body;
    }

    private static class ShopFixture {
        ApiMerchantController controller;
        MmsMerchant merchant;
    }

    private ShopFixture shop() {
        ShopFixture f = new ShopFixture();
        f.controller = new ApiMerchantController() {
            @Override public Long getAppUserId() { return ME; }
        };
        f.merchant = new MmsMerchant();
        f.merchant.setId(MERCHANT_ID);
        f.merchant.setMemberId(CLUB_OWNER);
        f.merchant.setWechatQrcode(address(2L) + "?Signature=z");
        IMmsMerchantService merchants = mock(IMmsMerchantService.class);
        when(merchants.selectMmsMerchantById(MERCHANT_ID)).thenReturn(f.merchant);
        when(merchants.updateAuthorizedProfile(any(MmsMerchant.class), anyLong(), anyString())).thenReturn(1);
        IMerchantAccessService access = mock(IMerchantAccessService.class);
        MerchantAccessContext context = new MerchantAccessContext(ME, MERCHANT_ID, CLUB_OWNER,
                MerchantRoleCode.MERCHANT_MANAGER);
        when(access.require(ME, MerchantPermission.PROFILE_WRITE)).thenReturn(context);
        ReflectionTestUtils.setField(f.controller, "merchantAccessService", access);
        ReflectionTestUtils.setField(f.controller, "mmsMerchantService", merchants);
        ReflectionTestUtils.setField(f.controller, "wxContentSecurityService", mock(IWxContentSecurityService.class));
        ReflectionTestUtils.setField(f.controller, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(f.controller, "merchantNodeDiscoveryService", mock(IMerchantNodeDiscoveryService.class));
        ReflectionTestUtils.setField(f.controller, "mediaReferences", guard);
        ReflectionTestUtils.setField(f.controller, "mediaOwnership", rule);
        return f;
    }
}
