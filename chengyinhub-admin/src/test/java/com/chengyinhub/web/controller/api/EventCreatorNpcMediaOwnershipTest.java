package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.access.merchant.MerchantRoleCode;
import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CreatorProfile;
import com.chengyinhub.business.domain.MerchantOperator;
import com.chengyinhub.business.domain.MmsMerchant;
import com.chengyinhub.business.domain.NpcProfile;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.dto.CmsActivityPublishRequest;
import com.chengyinhub.business.domain.dto.CreatorProfileApplyDTO;
import com.chengyinhub.business.domain.dto.SafetyDecision;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.mapper.ClubRoleAssignmentMapper;
import com.chengyinhub.business.mapper.CreatorIncomeDetailMapper;
import com.chengyinhub.business.mapper.CreatorMetricDailyMapper;
import com.chengyinhub.business.mapper.CreatorProfileMapper;
import com.chengyinhub.business.mapper.MerchantOperatorMapper;
import com.chengyinhub.business.mapper.NpcProfileMapper;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.IChapterMerchantNodeService;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.IContentSafetyGate;
import com.chengyinhub.business.service.IMmsMerchantService;
import com.chengyinhub.business.service.IQuotaService;
import com.chengyinhub.business.service.IRoleService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.ai.VoiceCloneClient;
import com.chengyinhub.business.service.impl.AppMediaAssetService;
import com.chengyinhub.business.service.impl.AuditTaskServiceImpl;
import com.chengyinhub.business.service.impl.CmsActivityServiceImpl;
import com.chengyinhub.business.service.impl.CreatorCenterServiceImpl;
import com.chengyinhub.business.service.impl.NodeNpcService;
import com.chengyinhub.business.service.support.ActivityReviewPolicy;
import com.chengyinhub.business.service.support.AppMediaOwnerRule;
import com.chengyinhub.business.service.support.AppMediaReferenceGuard;
import com.chengyinhub.business.service.support.ContentEditClassifier;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Media ownership check for events, the creator application and merchant NPC pictures, through the real entries
 * with the real reference guard and the real ownership rule over mocked rows (same fixture shape as
 * MediaOwnershipCallersTest). Every picture here is approved, so only ownership decides. Also: appeal attachments
 * keep their own check, and event cover comparison ignores the signature part of the same picture.
 */
class EventCreatorNpcMediaOwnershipTest {
    private static final long ME = 42L;
    private static final long STRANGER = 77L;
    private static final long COLLEAGUE = 55L;
    private static final long FORMER = 66L;
    private static final long SHOP_OWNER = 100L;
    private static final long OFFICIAL = 8L;
    private static final long CLUB_ID = 7L;
    private static final long MERCHANT_ID = 9L;
    private static final long ACTIVITY_ID = 300L;
    private static final long NODE_ID = 600L;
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
        register(1L, ME, "APP");
        register(2L, STRANGER, "APP");
        register(3L, COLLEAGUE, "APP");
        register(4L, FORMER, "APP");
        register(5L, SHOP_OWNER, "APP");
        register(OFFICIAL, 0L, "OFFICIAL");
        when(clubMembers.selectActiveAdminIds(CLUB_ID)).thenReturn(List.of(ME, COLLEAGUE));
        MerchantOperator active = new MerchantOperator();
        active.setOperatorMemberId(COLLEAGUE);
        active.setStatus(MerchantOperator.STATUS_ACTIVE);
        MerchantOperator former = new MerchantOperator();
        former.setOperatorMemberId(FORMER);
        former.setStatus("REVOKED");
        when(operators.selectTeamByMerchantId(MERCHANT_ID)).thenReturn(List.of(active, former));
    }

    // ===== event update (club host): own, other account, stored, club manager =====

    @Test
    void eventUpdateAcceptsOwnPicture() {
        EventFixture f = clubEvent();
        f.request.setImgUrl(address(1L));
        assertEquals(200, f.controller.update(f.request).get(AjaxResult.CODE_TAG));
        verify(f.events).updateActivityByOwner(any(), eq(ME), anyString(), anyBoolean());
    }

    @Test
    void eventUpdateRefusesAnotherAccountsApprovedPicture() {
        EventFixture f = clubEvent();
        f.request.setImgArr("media-asset:1;" + address(2L));
        AjaxResult result = f.controller.update(f.request);
        assertEquals(FOREIGN, result.get(AjaxResult.MSG_TAG));
        verify(f.events, never()).updateActivityByOwner(any(), anyLong(), anyString(), anyBoolean());
    }

    @Test
    void eventUpdateKeepsStoredPictureSentBackWithANewSignature() {
        EventFixture f = clubEvent();
        f.exist.setImgUrl(address(2L) + "?Expires=1&Signature=x");
        f.exist.setImgArr("media-asset:4");
        f.request.setImgUrl(address(2L) + "?Expires=2&Signature=y");
        f.request.setImgArr("media-asset:4;media-asset:1");
        assertEquals(200, f.controller.update(f.request).get(AjaxResult.CODE_TAG));
    }

    @Test
    void eventUpdateAcceptsActiveClubManagersPictureAndOfficialPicture() {
        EventFixture f = clubEvent();
        f.request.setImgUrl("media-asset:3");
        f.request.setImgArr("media-asset:" + OFFICIAL);
        assertEquals(200, f.controller.update(f.request).get(AjaxResult.CODE_TAG));
    }

    @Test
    void eventUpdateDoesNotBorrowTheTeamOfAClubTheHostDoesNotOwn() {
        EventFixture f = clubEvent();
        f.club.setMemberId(STRANGER);
        f.request.setImgUrl("media-asset:3");
        assertEquals(FOREIGN, f.controller.update(f.request).get(AjaxResult.MSG_TAG));
    }

    // ===== event publish (shop host, acting as staff): own, shop staff, former staff, other account =====

    @Test
    void eventPublishAcceptsOwnAndShopOwnerAndActiveStaffPictures() {
        EventFixture f = shopEvent();
        f.request.setImgUrl("media-asset:5");
        f.request.setImgArr("media-asset:1;" + address(3L));
        assertEquals(200, f.controller.publish(f.request).get(AjaxResult.CODE_TAG));
        verify(f.events).publishActivity(any(), eq(SHOP_OWNER), any(), anyBoolean());
    }

    @Test
    void eventPublishRefusesFormerStaffAndOtherAccountsPictures() {
        EventFixture f = shopEvent();
        f.request.setImgUrl("media-asset:4");
        assertEquals(FOREIGN, f.controller.publish(f.request).get(AjaxResult.MSG_TAG));
        f.request.setImgUrl(address(2L));
        assertEquals(FOREIGN, f.controller.publish(f.request).get(AjaxResult.MSG_TAG));
        verify(f.events, never()).publishActivity(any(), anyLong(), any(), anyBoolean());
    }

    // ===== event cover comparison: same picture with a new signature is not a change =====

    @Test
    void coverWithANewSignatureOnTheSamePictureIsNotAChange() {
        assertFalse(ContentEditClassifier.mediaChanged(address(1L) + "?Expires=1&Signature=a",
                address(1L) + "?Expires=9&Signature=b"));
        assertFalse(ContentEditClassifier.mediaChanged(address(1L) + "?Signature=a;" + address(2L),
                address(1L) + ";" + address(2L) + "?Signature=c"));
        assertFalse(ContentEditClassifier.mediaChanged("[\"" + address(1L) + "?Signature=a\"]",
                "[\"" + address(1L) + "?Signature=b\"]"));
        assertFalse(ContentEditClassifier.mediaChanged(address(1L), null));
        assertFalse(reviewableChange(address(1L) + "?Signature=a", address(1L) + "?Signature=b"));
        CmsActivity before = new CmsActivity();
        before.setImgUrl(address(1L) + "?Signature=a");
        CmsActivityPublishRequest request = new CmsActivityPublishRequest();
        request.setImgUrl(address(1L) + "?Signature=b");
        assertEquals(ContentEditClassifier.EditClass.NONE, ContentEditClassifier.classifyActivity(before, request));
    }

    @Test
    void coverWithADifferentPictureIsStillAChange() {
        assertTrue(ContentEditClassifier.mediaChanged(address(1L) + "?Signature=a", address(2L) + "?Signature=a"));
        assertTrue(ContentEditClassifier.mediaChanged(address(1L), "https://other.example.com/" + key(1L)));
        assertTrue(ContentEditClassifier.mediaChanged(address(1L) + ";" + address(2L), address(2L) + ";" + address(1L)));
        assertTrue(ContentEditClassifier.mediaChanged("media-asset:1", "media-asset:2"));
        assertTrue(ContentEditClassifier.mediaChanged(null, address(1L)));
        assertTrue(reviewableChange(address(1L) + "?Signature=a", address(2L) + "?Signature=a"));
        CmsActivity before = new CmsActivity();
        before.setImgUrl(address(1L));
        CmsActivityPublishRequest request = new CmsActivityPublishRequest();
        request.setImgUrl(address(2L));
        assertEquals(ContentEditClassifier.EditClass.SUBSTANTIVE, ContentEditClassifier.classifyActivity(before, request));
    }

    // ===== creator application: own, other account, stored on resubmission, colleague =====

    @Test
    void creatorApplicationAcceptsOwnAndOfficialPicture() {
        CreatorFixture f = creator(null);
        when(f.profiles.insertCreatorProfile(any())).thenReturn(1);
        assertEquals(1, f.service.apply(ME, application(address(1L))));
        assertEquals(1, f.service.apply(ME, application("media-asset:" + OFFICIAL)));
    }

    @Test
    void creatorApplicationRefusesAnotherAccountsApprovedPicture() {
        CreatorFixture f = creator(null);
        ServiceException refused = assertThrows(ServiceException.class,
                () -> f.service.apply(ME, application("media-asset:2")));
        assertEquals(403, refused.getCode());
        assertEquals(FOREIGN, refused.getMessage());
        verify(f.profiles, never()).insertCreatorProfile(any());
    }

    @Test
    void creatorResubmissionKeepsTheStoredAvatarSentBackUnchanged() {
        CreatorProfile rejected = new CreatorProfile();
        rejected.setId(55L);
        rejected.setMemberId(ME);
        rejected.setApplyStatus(2);
        rejected.setAvatarUrl(address(2L) + "?Signature=old");
        CreatorFixture f = creator(rejected);
        when(f.profiles.resubmitRejectedCreatorProfile(any())).thenReturn(1);
        assertEquals(1, f.service.apply(ME, application(address(2L) + "?Signature=new")));
        assertEquals(FOREIGN, assertThrows(ServiceException.class,
                () -> f.service.apply(ME, application("media-asset:4"))).getMessage());
    }

    @Test
    void creatorApplicationIsPersonalSoAColleaguesPictureIsRefused() {
        CreatorFixture f = creator(null);
        assertEquals(403, assertThrows(ServiceException.class,
                () -> f.service.apply(ME, application("media-asset:3"))).getCode());
    }

    // ===== shop NPC avatar: own, other account, stored, active staff =====

    @Test
    void shopNpcAcceptsOwnAndActiveStaffPictures() {
        ShopNpcFixture f = shopNpc(null);
        assertEquals(200, f.controller.npcSave(npc("media-asset:1")).get(AjaxResult.CODE_TAG));
        assertEquals(200, f.controller.npcSave(npc("media-asset:3")).get(AjaxResult.CODE_TAG));
        assertEquals(200, f.controller.npcSave(npc("media-asset:5")).get(AjaxResult.CODE_TAG));
    }

    @Test
    void shopNpcRefusesAnotherAccountsAndFormerStaffsPictures() {
        ShopNpcFixture f = shopNpc(null);
        assertEquals(FOREIGN, f.controller.npcSave(npc("media-asset:2")).get(AjaxResult.MSG_TAG));
        assertEquals(FOREIGN, f.controller.npcSave(npc("media-asset:4")).get(AjaxResult.MSG_TAG));
        verify(f.npcs, never()).insertMerchantNpc(any());
    }

    @Test
    void shopNpcKeepsTheStoredAvatarSentBackUnchanged() {
        NpcProfile mine = new NpcProfile();
        mine.setId(70L);
        mine.setScopeId(MERCHANT_ID);
        mine.setAvatar("media-asset:2");
        mine.setAuditStatus(1);
        ShopNpcFixture f = shopNpc(mine);
        assertEquals(200, f.controller.npcSave(npc("media-asset:2")).get(AjaxResult.CODE_TAG));
        verify(f.npcs).updateMerchantSelfNpc(any());
    }

    @Test
    void shopNpcPresetIsNotAPictureCheck() {
        ShopNpcFixture f = shopNpc(null);
        assertEquals(200, f.controller.npcSave(npc("px1:p01")).get(AjaxResult.CODE_TAG));
    }

    // ===== node NPC avatar: own, other account, stored, active staff =====

    @Test
    void nodeNpcAcceptsOwnAndActiveStaffPictures() {
        NodeNpcFixture f = nodeNpc(null);
        f.service.save(ME, MERCHANT_ID, SHOP_OWNER, NODE_ID, draft("media-asset:1"), "openid");
        f.service.save(ME, MERCHANT_ID, SHOP_OWNER, NODE_ID, draft("media-asset:3"), "openid");
        verify(f.npcs, org.mockito.Mockito.times(2)).insertNodeNpc(any());
    }

    @Test
    void nodeNpcRefusesAnotherAccountsAndFormerStaffsPictures() {
        NodeNpcFixture f = nodeNpc(null);
        ServiceException refused = assertThrows(ServiceException.class,
                () -> f.service.save(ME, MERCHANT_ID, SHOP_OWNER, NODE_ID, draft("media-asset:2"), "openid"));
        assertEquals(403, refused.getCode());
        assertEquals(FOREIGN, refused.getMessage());
        assertEquals(FOREIGN, assertThrows(ServiceException.class,
                () -> f.service.save(ME, MERCHANT_ID, SHOP_OWNER, NODE_ID, draft("media-asset:4"), "openid")).getMessage());
        verify(f.npcs, never()).insertNodeNpc(any());
    }

    @Test
    void nodeNpcKeepsTheStoredAvatarSentBackUnchanged() {
        NpcProfile existing = new NpcProfile();
        existing.setId(80L);
        existing.setScopeId(NODE_ID);
        existing.setAvatar("media-asset:2");
        existing.setEnabled(1);
        existing.setAuditStatus(1);
        NodeNpcFixture f = nodeNpc(existing);
        f.service.save(ME, MERCHANT_ID, SHOP_OWNER, NODE_ID, draft("media-asset:2"), "openid");
        verify(f.npcs).updateNodeNpc(any());
    }

    @Test
    void nodeNpcControllerPassesTheActingMemberAndShop() {
        NodeNpcService service = mock(NodeNpcService.class);
        ApiChapterMerchantNodeController controller = new ApiChapterMerchantNodeController() {
            @Override public Long getAppUserId() { return ME; }
        };
        IMerchantAccessService access = mock(IMerchantAccessService.class);
        when(access.require(ME, MerchantPermission.PROJECT_MANAGE)).thenReturn(
                new MerchantAccessContext(ME, MERCHANT_ID, SHOP_OWNER, MerchantRoleCode.MERCHANT_MANAGER));
        ReflectionTestUtils.setField(controller, "merchantAccessService", access);
        ReflectionTestUtils.setField(controller, "nodeNpcService", service);
        ReflectionTestUtils.setField(controller, "umsMemberService", mock(IUmsMemberService.class));
        ApiChapterMerchantNodeController.NodeNpcRequest body = new ApiChapterMerchantNodeController.NodeNpcRequest();
        body.setNodeId(NODE_ID);
        body.setName("掌柜");
        body.setAvatar("media-asset:1");
        controller.npcSave(body);
        verify(service).save(eq(ME), eq(MERCHANT_ID), eq(SHOP_OWNER), eq(NODE_ID), any(), any());
    }

    // ===== appeal attachments: already limited to the appellant's own approved upload; left unchanged =====

    @Test
    void appealAttachmentsAlreadyAcceptOnlyTheAppellantsOwnUpload() {
        AuditTaskServiceImpl audit = new AuditTaskServiceImpl();
        ReflectionTestUtils.setField(audit, "appealAttachmentsEnabled", true);
        ReflectionTestUtils.setField(audit, "appealMediaReferenceGuard", guard);
        ReflectionTestUtils.setField(audit, "appMediaAssetMapper", assets);
        List<String> own = ReflectionTestUtils.invokeMethod(audit, "normalizeAppealAttachments", ME,
                List.of(address(1L) + "?Signature=a"));
        assertEquals(List.of("media-asset:1"), own);
        for (String foreign : List.of("media-asset:2", "media-asset:3")) {
            ServiceException refused = assertThrows(ServiceException.class, () -> ReflectionTestUtils.invokeMethod(
                    audit, "normalizeAppealAttachments", ME, List.of(foreign)));
            assertEquals("申诉附件须为本人上传且已通过内容安全审核的图片", refused.getMessage());
        }
    }

    // ===== fixtures =====

    private void register(long id, long member, String ownerType) {
        Map<String, Object> row = new HashMap<>();
        row.put("id", id);
        row.put("memberId", member);
        row.put("objectKey", key(id));
        row.put("ownerType", ownerType);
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

    private static boolean reviewableChange(String before, String requested) {
        CmsActivity row = new CmsActivity();
        row.setImgUrl(before);
        CmsActivityPublishRequest request = new CmsActivityPublishRequest();
        request.setImgUrl(requested);
        Boolean changed = ReflectionTestUtils.invokeMethod(CmsActivityServiceImpl.class, "reviewableContentChanged",
                row, request);
        return Boolean.TRUE.equals(changed);
    }

    private static class EventFixture {
        ApiActivityController controller;
        ICmsActivityService events;
        CmsActivity exist;
        Club club;
        CmsActivityPublishRequest request = new CmsActivityPublishRequest();
    }

    private EventFixture event() {
        EventFixture f = new EventFixture();
        f.controller = new ApiActivityController() {
            @Override public Long getAppUserId() { return ME; }
            @Override public String getAppUserName() { return "阿测"; }
        };
        f.events = mock(ICmsActivityService.class);
        IUmsMemberService members = mock(IUmsMemberService.class);
        IRoleService roles = mock(IRoleService.class);
        UmsMember member = new UmsMember();
        member.setId(ME);
        member.setWxOpenId("openid-x");
        when(members.selectUmsMemberById(ME)).thenReturn(member);
        when(roles.resolveRole(member)).thenReturn(IRoleService.ROLE_CLUB);
        IContentSafetyGate gate = mock(IContentSafetyGate.class);
        when(gate.decide(any())).thenReturn(SafetyDecision.pass());
        ActivityReviewPolicy policy = new ActivityReviewPolicy();
        ReflectionTestUtils.setField(policy, "configService", mock(ISysConfigService.class));
        ReflectionTestUtils.setField(f.controller, "submissionSafety",
                mock(com.chengyinhub.business.service.support.UgcSubmissionSafety.class));
        ReflectionTestUtils.setField(f.controller, "umsMemberService", members);
        ReflectionTestUtils.setField(f.controller, "roleService", roles);
        ReflectionTestUtils.setField(f.controller, "cmsActivityService", f.events);
        ReflectionTestUtils.setField(f.controller, "wxContentSecurityService", mock(IWxContentSecurityService.class));
        ReflectionTestUtils.setField(f.controller, "contentSafetyGate", gate);
        ReflectionTestUtils.setField(f.controller, "activityReviewPolicy", policy);
        ReflectionTestUtils.setField(f.controller, "auditTaskService", mock(IAuditTaskService.class));
        ReflectionTestUtils.setField(f.controller, "mediaReferences", guard);
        ReflectionTestUtils.setField(f.controller, "mediaOwnership", rule);
        return f;
    }

    private EventFixture clubEvent() {
        EventFixture f = event();
        f.exist = new CmsActivity();
        f.exist.setId(ACTIVITY_ID);
        f.exist.setMemberId(ME);
        f.exist.setDelFlag(0);
        f.exist.setClubId(CLUB_ID);
        f.exist.setName("周末城市夜跑");
        when(f.events.selectCmsActivityById(ACTIVITY_ID)).thenReturn(f.exist);
        when(f.events.updateActivityByOwner(any(), anyLong(), anyString(), anyBoolean())).thenReturn(1);
        f.club = new Club();
        f.club.setId(CLUB_ID);
        f.club.setMemberId(ME);
        ClubMapper clubs = mock(ClubMapper.class);
        when(clubs.selectClubById(CLUB_ID)).thenReturn(f.club);
        ReflectionTestUtils.setField(f.controller, "clubMapper", clubs);
        f.request.setId(ACTIVITY_ID);
        f.request.setName("周末城市夜跑");
        return f;
    }

    @SuppressWarnings("unchecked")
    private EventFixture shopEvent() {
        EventFixture f = event();
        IMerchantAccessService access = mock(IMerchantAccessService.class);
        when(access.require(ME, MerchantPermission.PROJECT_MANAGE)).thenReturn(
                new MerchantAccessContext(ME, MERCHANT_ID, SHOP_OWNER, MerchantRoleCode.MERCHANT_MANAGER));
        IQuotaService quota = mock(IQuotaService.class);
        when(quota.runWithCreateGuard(anyLong(), anyString(), any()))
                .thenAnswer(call -> ((Supplier<Object>) call.getArgument(2)).get());
        when(f.events.publishActivity(any(), anyLong(), any(), anyBoolean())).thenReturn(ACTIVITY_ID);
        ReflectionTestUtils.setField(f.controller, "merchantAccessService", access);
        ReflectionTestUtils.setField(f.controller, "quotaService", quota);
        f.request.setScope("MERCHANT");
        f.request.setName("门店开放日");
        return f;
    }

    private static class CreatorFixture {
        CreatorCenterServiceImpl service;
        CreatorProfileMapper profiles;
    }

    private CreatorFixture creator(CreatorProfile existing) {
        CreatorFixture f = new CreatorFixture();
        f.service = new CreatorCenterServiceImpl();
        f.profiles = mock(CreatorProfileMapper.class);
        when(f.profiles.selectByMemberId(ME)).thenReturn(existing);
        ReflectionTestUtils.setField(f.service, "submissionSafety",
                mock(com.chengyinhub.business.service.support.UgcSubmissionSafety.class));
        ReflectionTestUtils.setField(f.service, "creatorProfileMapper", f.profiles);
        ReflectionTestUtils.setField(f.service, "creatorMetricDailyMapper", mock(CreatorMetricDailyMapper.class));
        ReflectionTestUtils.setField(f.service, "creatorIncomeDetailMapper", mock(CreatorIncomeDetailMapper.class));
        ReflectionTestUtils.setField(f.service, "mediaReferences", guard);
        ReflectionTestUtils.setField(f.service, "mediaOwnership", rule);
        return f;
    }

    private static CreatorProfileApplyDTO application(String avatar) {
        CreatorProfileApplyDTO request = new CreatorProfileApplyDTO();
        request.setCreatorName("城市观察员");
        request.setAvatarUrl(avatar);
        return request;
    }

    private static class ShopNpcFixture {
        ApiMerchantController controller;
        NpcProfileMapper npcs;
    }

    private ShopNpcFixture shopNpc(NpcProfile mine) {
        ShopNpcFixture f = new ShopNpcFixture();
        f.controller = new ApiMerchantController() {
            @Override public Long getAppUserId() { return ME; }
        };
        f.npcs = mock(NpcProfileMapper.class);
        when(f.npcs.selectMerchantNpcList(MERCHANT_ID, null)).thenReturn(mine == null ? List.of() : List.of(mine));
        when(f.npcs.insertMerchantNpc(any())).thenReturn(1);
        when(f.npcs.updateMerchantSelfNpc(any())).thenReturn(1);
        IMmsMerchantService merchants = mock(IMmsMerchantService.class);
        MmsMerchant shop = new MmsMerchant();
        shop.setId(MERCHANT_ID);
        shop.setMemberId(SHOP_OWNER);
        when(merchants.selectMmsMerchantById(MERCHANT_ID)).thenReturn(shop);
        IMerchantAccessService access = mock(IMerchantAccessService.class);
        when(access.require(ME, MerchantPermission.PROFILE_WRITE)).thenReturn(
                new MerchantAccessContext(ME, MERCHANT_ID, SHOP_OWNER, MerchantRoleCode.MERCHANT_MANAGER));
        ReflectionTestUtils.setField(f.controller, "npcProfileMapper", f.npcs);
        ReflectionTestUtils.setField(f.controller, "mmsMerchantService", merchants);
        ReflectionTestUtils.setField(f.controller, "merchantAccessService", access);
        ReflectionTestUtils.setField(f.controller, "wxContentSecurityService", mock(IWxContentSecurityService.class));
        ReflectionTestUtils.setField(f.controller, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(f.controller, "profileReviewService",
                mock(com.chengyinhub.business.service.impl.ProfileReviewService.class));
        ReflectionTestUtils.setField(f.controller, "mediaReferences", guard);
        ReflectionTestUtils.setField(f.controller, "mediaOwnership", rule);
        return f;
    }

    private static NpcProfile npc(String avatar) {
        NpcProfile body = new NpcProfile();
        body.setName("小店长");
        body.setAvatar(avatar);
        body.setGreeting("欢迎");
        return body;
    }

    private static class NodeNpcFixture {
        NodeNpcService service;
        NpcProfileMapper npcs;
    }

    private NodeNpcFixture nodeNpc(NpcProfile existing) {
        NodeNpcFixture f = new NodeNpcFixture();
        f.npcs = mock(NpcProfileMapper.class);
        when(f.npcs.selectNodeNpcByNodeId(NODE_ID)).thenReturn(existing);
        when(f.npcs.insertNodeNpc(any())).thenReturn(1);
        when(f.npcs.updateNodeNpc(any())).thenReturn(1);
        f.service = new NodeNpcService(mock(IChapterMerchantNodeService.class), f.npcs,
                mock(IWxContentSecurityService.class), mock(VoiceCloneClient.class));
        ReflectionTestUtils.setField(f.service, "mediaOwnership", rule);
        return f;
    }

    private static NpcProfile draft(String avatar) {
        NpcProfile draft = new NpcProfile();
        draft.setName("掌柜");
        draft.setAvatar(avatar);
        draft.setGreeting("来了");
        return draft;
    }
}
