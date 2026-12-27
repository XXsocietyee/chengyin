package com.chengyinhub.business.service.support;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantRoleCode;
import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTemplateLibrary;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicContentRevision;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.MerchantOperator;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** Media ownership check for plays and templates (AppMediaPublicationGuard); requireAttachment itself is unchanged. */
class AppMediaOwnershipCheckTest {
    private static final long OWNER = 9L;
    private static final long STRANGER = 50L;
    private static final long OTHER_STRANGER = 51L;
    private static final long STAFF = 31L;
    private static final long FORMER_STAFF = 32L;
    private static final long SOURCE_AUTHOR = 60L;
    private static final long MERCHANT = 300L;
    private static final long TOPIC_ID = 5L;
    private static final String OWN = "media-asset:11";
    private static final String FOREIGN = "media-asset:12";
    private static final String SECOND_FOREIGN = "media-asset:18";
    private static final String STAFF_MEDIA = "media-asset:13";
    private static final String SHOP_OWNER_MEDIA = "media-asset:14";
    private static final String FORMER_STAFF_MEDIA = "media-asset:15";
    private static final String SYSTEM_MEDIA = "media-asset:16";
    private static final String SOURCE_MEDIA = "media-asset:17";
    private static final String FOREIGN_KEY = "upload/0123456789abcdef0123456789abcd12.jpg";
    private static final String FOREIGN_SIGNED = "https://bucket.oss.example/" + FOREIGN_KEY + "?Expires=1&Signature=abc";
    private static final String FOREIGN_TEXT = "媒体不属于当前账号，请重新上传";
    private static final String OFFICIAL_COVER = "https://www.chengyinhub.com/prod-api/profile/template-covers/p03-capture-this-moment.webp";

    private AppMediaPublicationGuard guard;
    private AppMediaAssetMapper assets;
    private CmsTopicMapper topics;
    private CmsTopicChapterMapper chapters;
    private CmsTopicNodeMapper nodes;
    private CmsMemberTemplateMapper templates;
    private CmsTemplateLibraryMapper libraries;
    private CmsTopicContentRevisionMapper revisions;
    private IMerchantAccessService merchantAccess;
    private MerchantOperatorMapper operators;

    private void asset(long id, Long memberId, String ownerType, String objectKey) {
        Map<String, Object> row = new HashMap<>(Map.of("id", id, "ownerType", ownerType,
                "reviewState", "APPROVED", "mediaType", "IMAGE"));
        if (memberId != null) row.put("memberId", memberId);
        if (objectKey != null) row.put("objectKey", objectKey);
        when(assets.select(id)).thenReturn(row);
        if (objectKey != null) when(assets.selectByObjectKey(objectKey)).thenReturn(row);
    }

    private static MerchantOperator staff(long member, String status) {
        MerchantOperator row = new MerchantOperator();
        row.setMerchantId(MERCHANT); row.setOperatorMemberId(member); row.setStatus(status);
        return row;
    }

    @BeforeEach
    void setup() {
        assets = mock(AppMediaAssetMapper.class);
        AppMediaReferenceGuard references = new AppMediaReferenceGuard();
        ReflectionTestUtils.setField(references, "mapper", assets);
        ReflectionTestUtils.setField(references, "assets", mock(com.chengyinhub.business.service.impl.AppMediaAssetService.class));
        topics = mock(CmsTopicMapper.class); chapters = mock(CmsTopicChapterMapper.class);
        nodes = mock(CmsTopicNodeMapper.class); templates = mock(CmsMemberTemplateMapper.class);
        libraries = mock(CmsTemplateLibraryMapper.class); revisions = mock(CmsTopicContentRevisionMapper.class);
        merchantAccess = mock(IMerchantAccessService.class); operators = mock(MerchantOperatorMapper.class);
        guard = new AppMediaPublicationGuard();
        ReflectionTestUtils.setField(guard, "references", references);
        ReflectionTestUtils.setField(guard, "topics", topics);
        ReflectionTestUtils.setField(guard, "chapters", chapters);
        ReflectionTestUtils.setField(guard, "nodes", nodes);
        ReflectionTestUtils.setField(guard, "templates", templates);
        ReflectionTestUtils.setField(guard, "libraries", libraries);
        ReflectionTestUtils.setField(guard, "revisions", revisions);
        ReflectionTestUtils.setField(guard, "merchantAccess", merchantAccess);
        ReflectionTestUtils.setField(guard, "merchantOperators", operators);
        asset(11, OWNER, "APP", "upload/0123456789abcdef0123456789abcd11.jpg");
        asset(12, STRANGER, "APP", FOREIGN_KEY);
        asset(18, OTHER_STRANGER, "APP", "upload/0123456789abcdef0123456789abcd18.jpg");
        asset(13, STAFF, "APP", null);
        asset(14, OWNER, "APP", null);
        asset(15, FORMER_STAFF, "APP", null);
        asset(16, null, "SYS", null);
        asset(17, SOURCE_AUTHOR, "APP", null);
        // OWNER runs shop 300; STAFF is active staff there, FORMER_STAFF was removed.
        when(merchantAccess.resolve(OWNER)).thenReturn(new MerchantAccessContext(OWNER, MERCHANT, OWNER, MerchantRoleCode.MERCHANT_OWNER));
        when(merchantAccess.resolve(STAFF)).thenReturn(new MerchantAccessContext(STAFF, MERCHANT, OWNER, MerchantRoleCode.MERCHANT_MANAGER));
        when(operators.selectTeamByMerchantId(MERCHANT)).thenReturn(List.of(staff(STAFF, MerchantOperator.STATUS_ACTIVE),
                staff(FORMER_STAFF, "REVOKED")));
    }

    @AfterEach
    void noScopeLeftOpen() {
        // A closed scope leaves the thread strict again: a stranger's picture is refused without any stored content.
        reset(libraries, templates);
        assertForeign("媒体", () -> guard.requireMedia(OWNER, FOREIGN, false));
    }

    private static void assertForeign(String field, Executable call) {
        ServiceException refused = assertThrows(ServiceException.class, call);
        assertEquals(403, refused.getCode());
        assertEquals(field + "：" + FOREIGN_TEXT, refused.getMessage());
    }

    private static String list(String... references) {
        StringBuilder text = new StringBuilder("[");
        for (int i = 0; i < references.length; i++) text.append(i == 0 ? "" : ",").append('"').append(references[i]).append('"');
        return text.append(']').toString();
    }

    private static CmsTopic topic(String cover, String gallery, String runtime) {
        CmsTopic topic = new CmsTopic(); topic.setId(TOPIC_ID); topic.setMemberId(OWNER);
        topic.setImgUrl(cover); topic.setImgArr(gallery); topic.setThemeRuntimeConfigJson(runtime);
        return topic;
    }

    private static CmsTopicChapter chapter(String image) {
        CmsTopicChapter chapter = new CmsTopicChapter(); chapter.setTopicId(TOPIC_ID);
        chapter.setBlocksJson("[{\"type\":\"image\",\"url\":\"" + image + "\"}]");
        return chapter;
    }

    private static CmsTopicNode node(String image) {
        CmsTopicNode node = new CmsTopicNode(); node.setTopicId(TOPIC_ID); node.setImgUrl(image);
        return node;
    }

    private static String runtime(String image) {
        return "{\"resourceSlots\":[{\"imageUrl\":\"" + image + "\"}]}";
    }

    private static CmsMemberTemplate template(String cover, String playImage) {
        CmsMemberTemplate template = new CmsMemberTemplate(); template.setMemberId(OWNER);
        template.setImgUrl(cover);
        if (playImage != null) template.setAdvancedConfigJson("{\"album\":{\"images\":[{\"url\":\"" + playImage + "\"}]}}");
        return template;
    }

    /** Every play and template media field, for one reference. */
    private void requireEverywhere(long owner, String reference, boolean publish) {
        requireEverywhere(owner, reference, publish, true);
    }

    private void requireEverywhere(long owner, String reference, boolean publish, boolean gallery) {
        guard.requireTopic(owner, topic(reference, null, null), publish);
        if (gallery) guard.requireTopic(owner, topic(null, list(reference), null), publish);
        guard.requireChapter(owner, chapter(reference), publish);
        guard.requireNode(owner, node(reference), publish);
        guard.requireTopic(owner, topic(null, null, runtime(reference)), publish);
        guard.requireJson(owner, runtime(reference), publish);
        guard.requireTemplate(owner, template(reference, null), publish);
        guard.requireTemplate(owner, template(null, reference), publish);
    }

    @Test
    void strangersApprovedPictureIsRefusedInEveryPlayAndTemplateFieldForDraftAndPublish() {
        for (boolean publish : new boolean[]{false, true}) {
            assertForeign("imgUrl", () -> guard.requireTopic(OWNER, topic(FOREIGN, null, null), publish));
            assertForeign("imgArr", () -> guard.requireTopic(OWNER, topic(null, list(OWN, FOREIGN), null), publish));
            assertForeign("imageUrl", () -> guard.requireChapter(OWNER, chapter(FOREIGN), publish));
            assertForeign("imgUrl", () -> guard.requireNode(OWNER, node(FOREIGN), publish));
            assertForeign("imageUrl", () -> guard.requireTopic(OWNER, topic(null, null, runtime(FOREIGN)), publish));
            assertForeign("imageUrl", () -> guard.requireJson(OWNER, runtime(FOREIGN), publish));
            assertForeign("imgUrl", () -> guard.requireTemplate(OWNER, template(FOREIGN, null), publish));
            assertForeign("imageUrl", () -> guard.requireTemplate(OWNER, template(null, FOREIGN), publish));
            // A signed address of the same asset is the same asset.
            assertForeign("imgUrl", () -> guard.requireTopic(OWNER, topic(FOREIGN_SIGNED, null, null), publish));
        }
    }

    @Test
    void ownersOwnUploadPassesEverywhere() {
        for (boolean publish : new boolean[]{false, true}) requireEverywhere(OWNER, OWN, publish);
        CmsTopic topic = topic(OWN, list(OWN), runtime(OWN));
        guard.requireTopic(OWNER, topic, true);
        assertEquals(OWN, topic.getImgUrl());
        assertEquals(list(OWN), topic.getImgArr());
    }

    @Test
    void activeStaffAndShopOwnerUploadsPassButFormerStaffsNewPictureIsRefused() {
        for (boolean publish : new boolean[]{false, true}) {
            requireEverywhere(OWNER, STAFF_MEDIA, publish);   // shop owner's play, active staff's upload
            requireEverywhere(STAFF, SHOP_OWNER_MEDIA, publish); // staff's play, shop owner's upload
            requireEverywhere(STAFF, STAFF_MEDIA, publish);
            assertForeign("imgUrl", () -> guard.requireTopic(OWNER, topic(FORMER_STAFF_MEDIA, null, null), publish));
            assertForeign("imgUrl", () -> guard.requireTemplate(OWNER, template(FORMER_STAFF_MEDIA, null), publish));
        }
        // No shop: only the member's own uploads.
        assertForeign("imgUrl", () -> guard.requireNode(77L, node(STAFF_MEDIA), false));
    }

    @Test
    void formerStaffsPictureAlreadyStoredInTheSamePlayIsKept() {
        when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(topic(FORMER_STAFF_MEDIA, null, null));
        try (AppMediaPublicationGuard.MediaScope stored = guard.openTopic(TOPIC_ID)) {
            guard.requireTopic(OWNER, topic(FORMER_STAFF_MEDIA, null, null), true);
            assertForeign("imgUrl", () -> guard.requireNode(OWNER, node(FOREIGN), false));
        }
    }

    @Test
    void shopLookupAndStoredReferencesAreResolvedOncePerSave() {
        when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(topic(FOREIGN, null, null));
        try (AppMediaPublicationGuard.MediaScope stored = guard.openTopic(TOPIC_ID)) {
            for (int i = 0; i < 3; i++) {
                guard.requireTopic(OWNER, topic(FOREIGN, list(STAFF_MEDIA, STAFF_MEDIA), runtime(STAFF_MEDIA)), false);
                guard.requireNode(OWNER, node(STAFF_MEDIA), false);
            }
        }
        verify(topics, times(1)).selectCmsTopicById(TOPIC_ID);
        verify(chapters, times(1)).selectCmsTopicChapterList(any());
        verify(nodes, times(1)).selectCmsTopicNodeList(any());
        verify(revisions, times(1)).selectLatestByTopicId(TOPIC_ID);
        verify(merchantAccess, times(1)).resolve(OWNER);
        verify(operators, times(1)).selectTeamByMerchantId(MERCHANT);
    }

    @Test
    void adoptedSourceTemplateMediaPassesForTheAdopter() {
        CmsTemplateLibrary source = new CmsTemplateLibrary(); source.setId(5L); source.setDelFlag(0); source.setStatus(1L);
        source.setMemberId(SOURCE_AUTHOR); source.setQuestionImg(SOURCE_MEDIA);
        source.setAdvancedConfigJson("{\"album\":{\"images\":[{\"url\":\"" + SOURCE_MEDIA + "\"}]}}");
        when(libraries.selectCmsTemplateLibraryById(5L)).thenReturn(source);
        for (boolean publish : new boolean[]{false, true}) {
            CmsMemberTemplate adopted = template(null, SOURCE_MEDIA); adopted.setOriginalTemplateId(5L); adopted.setQuestionImg(SOURCE_MEDIA);
            guard.requireTemplate(OWNER, adopted, publish);
            assertEquals(SOURCE_MEDIA, adopted.getQuestionImg());
            // The source covers only its own media.
            CmsMemberTemplate other = template(FOREIGN, null); other.setOriginalTemplateId(5L);
            assertForeign("imgUrl", () -> guard.requireTemplate(OWNER, other, publish));
        }
        // Without a source the same picture is a stranger's.
        assertForeign("questionImg", () -> {
            CmsMemberTemplate own = template(null, null); own.setQuestionImg(SOURCE_MEDIA);
            guard.requireTemplate(OWNER, own, false);
        });
    }

    @Test
    void stopTemplateMediaIsCheckedAgainstThatTemplatesOwnerAndSubmittedPlaysStayPublishable() {
        when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(topic(FOREIGN, list(FOREIGN), runtime(FOREIGN)));
        when(chapters.selectCmsTopicChapterList(any())).thenReturn(List.of(chapter(FOREIGN)));
        CmsTopicNode stop = node(FOREIGN); stop.setTemplateId(3L);
        when(nodes.selectCmsTopicNodeList(any())).thenReturn(List.of(stop));
        CmsMemberTemplate used = template(SOURCE_MEDIA, null); used.setMemberId(SOURCE_AUTHOR);
        when(templates.selectCmsMemberTemplateById(3L)).thenReturn(used);
        assertDoesNotThrow(() -> guard.requireTopicPublication(TOPIC_ID));
        assertEquals(SOURCE_MEDIA, used.getImgUrl());
    }

    @Test
    void officialSystemAndBundledMediaKeepTodaysRules() {
        for (boolean publish : new boolean[]{false, true}) {
            for (String reference : new String[]{SYSTEM_MEDIA, OFFICIAL_COVER}) {
                requireEverywhere(OWNER, reference, publish);
                requireEverywhere(77L, reference, publish);
            }
            // Bundled paths are accepted in single media fields and JSON configs, as today (a gallery list never took them).
            for (String reference : new String[]{"/images/a.png", "/assets/b.png"}) {
                requireEverywhere(OWNER, reference, publish, false);
                requireEverywhere(77L, reference, publish, false);
            }
        }
    }

    @Test
    void submittedContentAndAdminScopeKeepTodaysRules() {
        try (AppMediaPublicationGuard.MediaScope submitted = guard.openSubmitted()) {
            requireEverywhere(OWNER, FOREIGN, true);
        }
    }

    @Test
    void oldPlayWithStoredForeignPictureSavesUnchangedButNoNewForeignPicture() {
        CmsTopic stored = topic(FOREIGN, null, null);
        when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(stored);
        for (boolean publish : new boolean[]{false, true}) {
            try (AppMediaPublicationGuard.MediaScope scope = guard.openTopic(TOPIC_ID)) {
                guard.requireTopic(OWNER, topic(FOREIGN, null, null), publish);
                // The editor sends back the signed address it read: same asset.
                CmsTopic signed = topic(FOREIGN_SIGNED, list(FOREIGN_SIGNED), runtime(FOREIGN_SIGNED));
                guard.requireTopic(OWNER, signed, publish);
                assertEquals(FOREIGN, signed.getImgUrl());
                guard.requireChapter(OWNER, chapter(FOREIGN), publish);
                guard.requireNode(OWNER, node(FOREIGN), publish);
                assertForeign("imgArr", () -> guard.requireTopic(OWNER, topic(FOREIGN, list(FOREIGN, SECOND_FOREIGN), null), publish));
                assertForeign("imgUrl", () -> guard.requireNode(OWNER, node(SECOND_FOREIGN), publish));
            }
        }
        // Saved without it: the next save no longer has it stored, so adding it again is refused.
        stored.setImgUrl(OWN);
        try (AppMediaPublicationGuard.MediaScope scope = guard.openTopic(TOPIC_ID)) {
            guard.requireTopic(OWNER, topic(OWN, null, null), false);
            assertForeign("imgUrl", () -> guard.requireTopic(OWNER, topic(FOREIGN, null, null), false));
        }
    }

    @Test
    void storedReferencesComeFromEveryPartOfTheSamePlayAndMatchByAsset() {
        String[] parts = {"cover", "gallery", "runtime", "published", "cast", "chapter", "stop", "snapshot", "snapshotGallery"};
        for (String part : parts) {
            reset(topics, chapters, nodes, revisions);
            CmsTopic stored = topic(null, null, null);
            switch (part) {
                case "cover" -> stored.setImgUrl(FOREIGN_SIGNED);
                case "gallery" -> stored.setImgArr(list(OWN, FOREIGN));
                case "runtime" -> stored.setThemeRuntimeConfigJson(runtime(FOREIGN));
                case "published" -> stored.setPublishedThemeRuntimeConfigJson(runtime(FOREIGN_SIGNED));
                case "cast" -> when(topics.selectCastConfigById(TOPIC_ID)).thenReturn("{\"cast\":[{\"avatar\":\"" + FOREIGN_SIGNED + "\"}]}");
                case "chapter" -> when(chapters.selectCmsTopicChapterList(any())).thenReturn(List.of(chapter(FOREIGN_SIGNED)));
                case "stop" -> when(nodes.selectCmsTopicNodeList(any())).thenReturn(List.of(node(FOREIGN_SIGNED)));
                case "snapshotGallery" -> {
                    CmsTopicContentRevision revision = new CmsTopicContentRevision();
                    revision.setSnapshotJson("{\"endingChapters\":{\"x\":{\"imgArr\":\"" + OWN + ";" + FOREIGN_SIGNED + "\"}}}");
                    when(revisions.selectLatestByTopicId(TOPIC_ID)).thenReturn(revision);
                }
                default -> {
                    CmsTopicContentRevision revision = new CmsTopicContentRevision();
                    revision.setSnapshotJson("{\"thoughtChapters\":[{\"name\":\"一\",\"blocks\":[{\"type\":\"image\",\"url\":\""
                            + FOREIGN_SIGNED + "\"}]}]}");
                    when(revisions.selectLatestByTopicId(TOPIC_ID)).thenReturn(revision);
                }
            }
            when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(stored);
            try (AppMediaPublicationGuard.MediaScope scope = guard.openTopic(TOPIC_ID)) {
                assertDoesNotThrow(() -> requireEverywhere(OWNER, FOREIGN, false), part);
                assertDoesNotThrow(() -> requireEverywhere(OWNER, FOREIGN_SIGNED, true), part);
                assertForeign("imgUrl", () -> guard.requireTopic(OWNER, topic(SECOND_FOREIGN, null, null), false));
            }
        }
    }

    @Test
    void referencesStoredOnlyInTextFieldsOrNonMediaPositionsDoNotCount() {
        for (String reference : new String[]{FOREIGN, FOREIGN_SIGNED}) {
            CmsTopic stored = topic(null, null, null);
            stored.setName(reference); stored.setDescription("见 " + reference); stored.setSubtitle(reference);
            CmsTopicNode stop = node(null); stop.setName(reference); stop.setDescription(reference); stop.setHookText(reference);
            CmsTopicChapter text = new CmsTopicChapter(); text.setTopicId(TOPIC_ID); text.setName(reference); text.setDescription(reference);
            // Block text: an address there is text (an id at any JSON position is media, see the next test).
            text.setBlocksJson("[{\"type\":\"text\",\"text\":\"" + FOREIGN_SIGNED + "\"}]");
            reset(topics, chapters, nodes, revisions);
            when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(stored);
            when(chapters.selectCmsTopicChapterList(any())).thenReturn(List.of(text));
            when(nodes.selectCmsTopicNodeList(any())).thenReturn(List.of(stop));
            CmsTopicContentRevision revision = new CmsTopicContentRevision();
            revision.setSnapshotJson("{\"routeStations\":[{\"nodeName\":\"" + FOREIGN_SIGNED + "\"}],\"name\":\"" + FOREIGN_SIGNED + "\"}");
            when(revisions.selectLatestByTopicId(TOPIC_ID)).thenReturn(revision);
            try (AppMediaPublicationGuard.MediaScope scope = guard.openTopic(TOPIC_ID)) {
                assertForeign("imgUrl", () -> guard.requireTopic(OWNER, topic(reference, null, null), false));
                assertForeign("imgUrl", () -> guard.requireNode(OWNER, node(reference), true));
            }
        }
        // An address under a non-media key of a stored config is text, not a stored reference.
        CmsTopic config = topic(null, null, "{\"tip\":\"" + FOREIGN_SIGNED + "\",\"entry\":{\"label\":\"" + FOREIGN_SIGNED + "\"}}");
        reset(topics, chapters, nodes, revisions);
        when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(config);
        try (AppMediaPublicationGuard.MediaScope scope = guard.openTopic(TOPIC_ID)) {
            assertForeign("imgUrl", () -> guard.requireTopic(OWNER, topic(FOREIGN, null, null), false));
        }
        // The same asset in a real media field of the same stored row does count.
        config.setImgUrl(FOREIGN_SIGNED);
        try (AppMediaPublicationGuard.MediaScope scope = guard.openTopic(TOPIC_ID)) {
            guard.requireTopic(OWNER, topic(FOREIGN, null, null), false);
        }
        // Template text fields (title, answers, story text) never count either.
        CmsMemberTemplate textOnly = template(null, null);
        textOnly.setTitle(FOREIGN); textOnly.setStoryText(FOREIGN_SIGNED); textOnly.setQuestionAnswer(FOREIGN);
        try (AppMediaPublicationGuard.MediaScope scope = guard.openTemplate(textOnly)) {
            assertForeign("imgUrl", () -> guard.requireTemplate(OWNER, template(FOREIGN, null), false));
        }
    }

    @Test
    void anIdAtAnyJsonPositionIsCheckedAsMediaSoItAlsoCountsAsStored() {
        // requireTree treats a 'media-asset:<id>' string at any JSON position as media: the check and the collection agree.
        assertForeign("tip", () -> guard.requireJson(OWNER, "{\"tip\":\"" + FOREIGN + "\"}", false));
        when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(topic(null, null, "{\"tip\":\"" + FOREIGN + "\"}"));
        try (AppMediaPublicationGuard.MediaScope scope = guard.openTopic(TOPIC_ID)) {
            guard.requireTopic(OWNER, topic(null, null, "{\"tip\":\"" + FOREIGN + "\"}"), false);
        }
    }

    // ===== Public album template pictures copied into a play's chapter album block =====

    private static CmsTemplateLibrary library(long id, long status, int delFlag, String advancedConfigJson) {
        CmsTemplateLibrary row = new CmsTemplateLibrary(); row.setId(id); row.setStatus(status); row.setDelFlag(delFlag);
        row.setMemberId(STRANGER); row.setAdvancedConfigJson(advancedConfigJson);
        return row;
    }

    private static String album(String... urls) {
        StringBuilder images = new StringBuilder();
        for (int i = 0; i < urls.length; i++) images.append(i == 0 ? "" : ",").append("{\"url\":\"").append(urls[i]).append("\",\"line\":\"配文\"}");
        return "{\"schemaVersion\":1,\"album\":{\"enabled\":true,\"images\":[" + images + "]}}";
    }

    private static CmsTopicChapter dream(String image) {
        CmsTopicChapter chapter = new CmsTopicChapter(); chapter.setTopicId(TOPIC_ID);
        chapter.setBlocksJson("[{\"type\":\"dream\",\"title\":\"相册\",\"images\":[{\"url\":\"" + image + "\",\"line\":\"配文\"}]}]");
        return chapter;
    }

    private void publicAlbums(CmsTemplateLibrary... rows) {
        when(libraries.selectLiveAlbumCandidates(any(), any(), anyInt())).thenReturn(List.of(rows));
    }

    @Test
    void publicAlbumTemplatePicturePassesInANewAndAnExistingPlayForDraftAndPublish() {
        publicAlbums(library(40L, 1L, 0, album(OWN, FOREIGN)));
        when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(topic(OWN, null, null));
        for (boolean publish : new boolean[]{false, true}) {
            for (Long topicId : new Long[]{null, TOPIC_ID}) {
                try (AppMediaPublicationGuard.MediaScope scope = guard.openTopic(topicId)) {
                    CmsTopicChapter chapter = dream(FOREIGN);
                    guard.requireChapter(OWNER, chapter, publish);
                    assertTrue(chapter.getBlocksJson().contains(FOREIGN));
                    // The chapter DTO path checks block images one by one.
                    assertEquals(FOREIGN, guard.requireMedia(OWNER, FOREIGN_SIGNED, publish));
                }
            }
        }
        // The template's album lists the picture by address: compared by asset.
        reset(libraries);
        publicAlbums(library(41L, 1L, 0, album(FOREIGN_SIGNED)));
        guard.requireChapter(OWNER, dream(FOREIGN), true);
    }

    @Test
    void publicAlbumRuleNeedsALiveApprovedLibraryTemplateAndTheAlbumPosition() {
        String other = "{\"A\":{\"img\":\"" + FOREIGN + "\"},\"cover\":\"" + FOREIGN + "\",\"album\":{\"images\":[{\"url\":\"" + OWN + "\"}]}}";
        CmsTemplateLibrary[][] cases = {
                {library(42L, 1L, 2, album(FOREIGN))},  // deleted
                {library(43L, 0L, 0, album(FOREIGN))},  // not approved / offline
                {library(44L, 2L, 0, album(FOREIGN))},  // rejected
                {},                                      // private or member-only templates are never in the library
                {library(45L, 1L, 0, other)},           // the picture only in another field of the config
                {library(46L, 1L, 0, album("media-asset:120", "media-asset:1"))}, // ids that merely share a prefix
                {library(47L, 1L, 0, "{\"album\":{\"images\":\"" + FOREIGN + "\"}}")}, // not an image list
        };
        for (CmsTemplateLibrary[] rows : cases) {
            reset(libraries);
            publicAlbums(rows);
            for (boolean publish : new boolean[]{false, true}) {
                assertForeign("imageUrl", () -> guard.requireChapter(OWNER, dream(FOREIGN), publish));
                assertForeign("媒体", () -> guard.requireMedia(OWNER, FOREIGN, publish));
            }
        }
        // Templates and non-play content do not get this rule.
        reset(libraries);
        publicAlbums(library(48L, 1L, 0, album(FOREIGN)));
        assertForeign("imageUrl", () -> guard.requireTemplate(OWNER, template(null, FOREIGN), false));
        assertForeign("imgUrl", () -> guard.requireTemplate(OWNER, template(FOREIGN, null), true));
    }

    @Test
    void publicAlbumLookupOnlyBeforeARefusalAndOncePerAssetAndSave() {
        publicAlbums(library(40L, 1L, 0, album(FOREIGN)));
        try (AppMediaPublicationGuard.MediaScope scope = guard.openTopic(null)) {
            for (int i = 0; i < 3; i++) {
                guard.requireChapter(OWNER, dream(FOREIGN), false);
                guard.requireChapter(OWNER, dream(OWN), false);
                guard.requireChapter(OWNER, dream(STAFF_MEDIA), false);
                assertForeign("imageUrl", () -> guard.requireChapter(OWNER, dream(SECOND_FOREIGN), false));
            }
        }
        verify(libraries, times(1)).selectLiveAlbumCandidates(eq(FOREIGN), eq(FOREIGN_KEY), anyInt());
        verify(libraries, times(1)).selectLiveAlbumCandidates(eq(SECOND_FOREIGN), any(), anyInt());
        verify(libraries, times(2)).selectLiveAlbumCandidates(any(), any(), anyInt());
    }

    // ===== Album pictures of templates the play's owner already holds =====

    private static CmsMemberTemplate held(long id, long member, int delFlag, String advancedConfigJson) {
        CmsMemberTemplate row = new CmsMemberTemplate(); row.setId(id); row.setMemberId(member); row.setDelFlag(delFlag);
        row.setAdvancedConfigJson(advancedConfigJson);
        return row;
    }

    private void heldTemplates(CmsMemberTemplate... rows) {
        when(templates.selectOwnAlbumCandidates(any(), any(), any(), anyInt())).thenReturn(List.of(rows));
    }

    @Test
    void albumOfATemplateTheOwnerHoldsPassesInAPlay() {
        CmsMemberTemplate workshopInstall = held(60L, OWNER, 0, album(FOREIGN)); workshopInstall.setOriginalTemplateId(0L);
        CmsMemberTemplate adoptedSourceOffline = held(61L, OWNER, 0, album(FOREIGN_SIGNED)); adoptedSourceOffline.setOriginalTemplateId(5L);
        CmsMemberTemplate draft = held(62L, OWNER, 0, album(OWN, FOREIGN)); draft.setDraftStatus(0); draft.setStatus(0L);
        CmsMemberTemplate staffTemplate = held(63L, STAFF, 0, album(FOREIGN)); // shop staff's template, like rule b
        when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(topic(OWN, null, null));
        for (CmsMemberTemplate row : new CmsMemberTemplate[]{workshopInstall, adoptedSourceOffline, draft, staffTemplate}) {
            reset(templates);
            heldTemplates(row);
            for (boolean publish : new boolean[]{false, true}) {
                for (Long topicId : new Long[]{null, TOPIC_ID}) {
                    try (AppMediaPublicationGuard.MediaScope scope = guard.openTopic(topicId)) {
                        guard.requireChapter(OWNER, dream(FOREIGN), publish);
                        assertEquals(FOREIGN, guard.requireMedia(OWNER, FOREIGN_SIGNED, publish));
                    }
                }
            }
        }
        // The holders asked for are the owner and the shop's owner and active staff, never a former staff member.
        @SuppressWarnings("unchecked")
        org.mockito.ArgumentCaptor<java.util.Collection<Long>> holders = org.mockito.ArgumentCaptor.forClass(java.util.Collection.class);
        verify(templates, atLeastOnce()).selectOwnAlbumCandidates(holders.capture(), eq(FOREIGN), eq(FOREIGN_KEY), anyInt());
        assertEquals(java.util.Set.of(OWNER, STAFF), new java.util.HashSet<>(holders.getValue()));
    }

    @Test
    void albumOfAnotherMembersOrADeletedTemplateOrAnotherFieldIsRefused() {
        String otherField = "{\"A\":{\"img\":\"" + FOREIGN + "\"},\"album\":{\"images\":[{\"url\":\"" + OWN + "\"}]}}";
        CmsMemberTemplate[][] cases = {
                {held(70L, 77L, 0, album(FOREIGN))},           // another member's template
                {held(71L, FORMER_STAFF, 0, album(FOREIGN))},  // a former staff member's template
                {held(72L, OWNER, 2, album(FOREIGN))},         // deleted
                {held(73L, OWNER, 0, otherField)},             // the picture only in another field of the config
                {held(74L, OWNER, 0, album("media-asset:120"))}, // an id that merely shares a prefix
                {},
        };
        for (CmsMemberTemplate[] rows : cases) {
            reset(templates);
            heldTemplates(rows);
            for (boolean publish : new boolean[]{false, true}) {
                assertForeign("imageUrl", () -> guard.requireChapter(OWNER, dream(FOREIGN), publish));
                assertForeign("媒体", () -> guard.requireMedia(OWNER, FOREIGN, publish));
            }
        }
        // Template content does not get this rule.
        reset(templates);
        heldTemplates(held(75L, OWNER, 0, album(FOREIGN)));
        assertForeign("imageUrl", () -> guard.requireTemplate(OWNER, template(null, FOREIGN), false));
    }

    @Test
    void ownTemplateLookupOnlyBeforeARefusalAndOncePerAssetAndSave() {
        heldTemplates(held(60L, OWNER, 0, album(FOREIGN)));
        try (AppMediaPublicationGuard.MediaScope scope = guard.openTopic(null)) {
            for (int i = 0; i < 3; i++) {
                guard.requireChapter(OWNER, dream(FOREIGN), false);
                guard.requireChapter(OWNER, dream(OWN), false);
                assertForeign("imageUrl", () -> guard.requireChapter(OWNER, dream(SECOND_FOREIGN), false));
            }
        }
        verify(templates, times(1)).selectOwnAlbumCandidates(any(), eq(FOREIGN), any(), anyInt());
        verify(templates, times(1)).selectOwnAlbumCandidates(any(), eq(SECOND_FOREIGN), any(), anyInt());
        verify(templates, times(2)).selectOwnAlbumCandidates(any(), any(), any(), anyInt());
    }

    @Test
    void storedTemplateFieldsKeepTheirPicturesButNotNewForeignOnes() {
        CmsMemberTemplate existing = template(FOREIGN, FOREIGN_SIGNED);
        for (boolean publish : new boolean[]{false, true}) {
            try (AppMediaPublicationGuard.MediaScope scope = guard.openTemplate(existing)) {
                CmsMemberTemplate saved = template(FOREIGN_SIGNED, FOREIGN);
                guard.requireTemplate(OWNER, saved, publish);
                assertEquals(FOREIGN, saved.getImgUrl());
                assertForeign("imgUrl", () -> guard.requireTemplate(OWNER, template(SECOND_FOREIGN, null), publish));
                assertForeign("imageUrl", () -> guard.requireTemplate(OWNER, template(FOREIGN, SECOND_FOREIGN), publish));
            }
        }
        // Null stored content (a new template) stores nothing.
        try (AppMediaPublicationGuard.MediaScope scope = guard.openTemplate((Object) null)) {
            assertForeign("imgUrl", () -> guard.requireTemplate(OWNER, template(FOREIGN, null), false));
        }
    }

    @Test
    void scopesNestAndRestoreTheOuterSave() {
        when(topics.selectCmsTopicById(TOPIC_ID)).thenReturn(topic(FOREIGN, null, null));
        try (AppMediaPublicationGuard.MediaScope outer = guard.openTopic(TOPIC_ID)) {
            try (AppMediaPublicationGuard.MediaScope inner = guard.openSubmitted()) {
                guard.requireNode(OWNER, node(SECOND_FOREIGN), true);
            }
            guard.requireNode(OWNER, node(FOREIGN), true);
            assertForeign("imgUrl", () -> guard.requireNode(OWNER, node(SECOND_FOREIGN), true));
        }
    }
}
