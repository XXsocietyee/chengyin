package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.ViewComment;
import com.chengyinhub.business.domain.vo.TopicInfoVO;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsRegistrationMerchantService;
import com.chengyinhub.business.service.ICmsTopicChapterService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IMerchantBusinessStatusService;
import com.chengyinhub.business.service.IOmsTicketService;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.business.service.ITopicRouteService;
import com.chengyinhub.business.service.IUmsCommentLikeService;
import com.chengyinhub.business.service.IUmsCommentService;
import com.chengyinhub.business.service.IUmsMemberFollowService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IViewCollaboratorsService;
import com.chengyinhub.business.service.IViewCommentService;
import com.chengyinhub.business.service.IViewRegistrationService;
import com.chengyinhub.business.service.impl.ViewCommentServiceImpl;
import com.chengyinhub.business.service.support.ReviewCommentEnricher;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.page.TableDataInfo;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 主题评价聚合与展示富化回归：
 * 1) 主题详情与 /api/comment/list 同时聚合主题直评(owner_type=1)与子场次评价(owner_type=2)；
 * 2) 评分分布、均分、图片数组、剧透检测、标签与多维评分、已核验玩家徽章正确产出且不破坏原字段；
 * 3) 支持 commentLimit / limit / pageSize 返回超过 5 条评价。
 */
class TopicReviewAggregationTest {

    private static final long VIEWER = 901L;
    private static final long TOPIC_ID = 7701L;

    @BeforeEach
    void bindRequest() {
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
    }

    @AfterEach
    void clearRequest() {
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void topicInfoAggregatesDirectAndChildActivityReviewsWithDistributionAndEnrichment() {
        ViewComment direct = review(101L, 1L, TOPIC_ID, 2001L, 5L,
                "[剧透][维度:剧情5,谜题4,动线5][标签:氛围拉满,适合双人] 最后反转太绝了",
                "media-asset:11;media-asset:12");
        ViewComment activityReview = review(102L, 2L, 8801L, 2002L, 4L,
                "故事好，谜题有意思。外滩支线超惊喜",
                "[\"https://cdn.example.com/a.jpg\"]");
        ViewComment unverified = review(103L, 2L, 8802L, 2003L, 3L,
                "【剧透】第三关机关在邮筒后面",
                "");

        List<ViewComment> aggregated = Arrays.asList(direct, activityReview, unverified);

        IViewCommentService viewCommentService = spy(new ViewCommentServiceImpl());
        doReturn(aggregated).when(viewCommentService).selectTopicAggregatedComments(TOPIC_ID);

        IUmsCommentService umsCommentService = mock(IUmsCommentService.class);
        when(umsCommentService.selectTopicAggregatedAvgRating(TOPIC_ID)).thenReturn(null);
        when(umsCommentService.selectVerifiedTopicPlayerIds(eq(TOPIC_ID), anyList()))
                .thenReturn(Arrays.asList(2001L, 2002L));

        ApiTopicController controller = topicController(viewCommentService, umsCommentService);

        AjaxResult result = controller.topicInfo(String.valueOf(TOPIC_ID));

        assertEquals(200, result.get(AjaxResult.CODE_TAG), result.toString());
        TopicInfoVO vo = (TopicInfoVO) result.get("data");
        assertEquals(3, vo.getCommentCount());
        assertEquals(4.0d, vo.getAverageRating());
        assertEquals(1, vo.getRatingDistribution().get(5));
        assertEquals(1, vo.getRatingDistribution().get(4));
        assertEquals(1, vo.getRatingDistribution().get(3));
        assertEquals(0, vo.getRatingDistribution().get(2));
        assertEquals(0, vo.getRatingDistribution().get(1));

        List<ViewComment> list = vo.getCommentList();
        assertEquals(3, list.size());

        ViewComment first = list.get(0);
        assertEquals(1L, first.getOwnerType());
        assertTrue(Boolean.TRUE.equals(first.getSpoiler()));
        assertTrue(Boolean.TRUE.equals(first.getVerifiedPlayer()));
        assertEquals("最后反转太绝了", first.getDisplayContent());
        assertTrue(first.getContents().contains("[剧透]"), "原始 contents 字段保持向后兼容");
        assertEquals(Arrays.asList("media-asset:11", "media-asset:12"), first.getImgList());
        assertEquals(Arrays.asList("氛围拉满", "适合双人"), first.getTags());
        assertEquals(5, first.getDimensions().get("剧情"));
        assertEquals(4, first.getDimensions().get("谜题"));
        assertEquals(5, first.getDimensions().get("动线"));

        ViewComment second = list.get(1);
        assertEquals(2L, second.getOwnerType());
        assertEquals(8801L, second.getOwnerId());
        assertFalse(Boolean.TRUE.equals(second.getSpoiler()));
        assertTrue(Boolean.TRUE.equals(second.getVerifiedPlayer()));
        assertEquals("外滩支线超惊喜", second.getDisplayContent());
        assertEquals(Arrays.asList("故事好", "谜题有意思"), second.getTags());
        assertEquals(Collections.singletonList("https://cdn.example.com/a.jpg"), second.getImgList());

        ViewComment third = list.get(2);
        assertTrue(Boolean.TRUE.equals(third.getSpoiler()));
        assertFalse(Boolean.TRUE.equals(third.getVerifiedPlayer()));
        assertEquals("第三关机关在邮筒后面", third.getDisplayContent());
        assertTrue(third.getImgList().isEmpty());
    }

    @Test
    void topicInfoDefaultsToFiveReviewsAndHonorsRequestedLimitOrPageSize() {
        List<ViewComment> eight = new ArrayList<>();
        for (int i = 1; i <= 8; i++) {
            eight.add(review(200L + i, i % 2 == 0 ? 2L : 1L, i % 2 == 0 ? 9000L + i : TOPIC_ID,
                    3000L + i, 5L, "第" + i + "条真实反馈", null));
        }

        IViewCommentService viewCommentService = spy(new ViewCommentServiceImpl());
        doReturn(eight).when(viewCommentService).selectTopicAggregatedComments(TOPIC_ID);

        IUmsCommentService umsCommentService = mock(IUmsCommentService.class);
        when(umsCommentService.selectTopicAggregatedAvgRating(TOPIC_ID)).thenReturn(5.0d);
        when(umsCommentService.selectVerifiedTopicPlayerIds(eq(TOPIC_ID), anyList()))
                .thenReturn(Collections.emptyList());

        ApiTopicController controller = topicController(viewCommentService, umsCommentService);

        TopicInfoVO defaultView = (TopicInfoVO) controller.topicInfo(String.valueOf(TOPIC_ID)).get("data");
        assertEquals(8, defaultView.getCommentCount());
        assertEquals(5, defaultView.getCommentList().size(), "默认预览保持 5 条兼容口径");

        TopicInfoVO expandedByLimit = (TopicInfoVO) controller.topicInfo(String.valueOf(TOPIC_ID), null, 20, null).get("data");
        assertEquals(8, expandedByLimit.getCommentList().size(), "传 limit=20 时返回全部 8 条");

        TopicInfoVO expandedByPageSize = (TopicInfoVO) controller.topicInfo(String.valueOf(TOPIC_ID), null, null, 8).get("data");
        assertEquals(8, expandedByPageSize.getCommentList().size(), "传 pageSize=8 时返回全部 8 条");
    }

    @Test
    void commentListForTopicAggregatesChildActivitiesAndEnrichesRows() {
        ViewComment activityReview = review(501L, 2L, 8901L, 4001L, 5L,
                "[meta:{\"spoiler\":true,\"tags\":[\"沉浸感强\"],\"dimensions\":{\"story\":5,\"puzzle\":5}}] 强烈推荐",
                "https://cdn.example.com/1.jpg;https://cdn.example.com/2.jpg");

        IViewCommentService viewCommentService = mock(IViewCommentService.class);
        when(viewCommentService.selectTopicAggregatedComments(TOPIC_ID))
                .thenReturn(Collections.singletonList(activityReview));
        ViewComment replyStat = new ViewComment();
        replyStat.setId(501L);
        replyStat.setReplyCommentCount(2L);
        when(viewCommentService.selectVisibleReplyCountsByTopicParents(eq(TOPIC_ID), anyList()))
                .thenReturn(Collections.singletonList(replyStat));

        IUmsCommentService umsCommentService = mock(IUmsCommentService.class);
        when(umsCommentService.selectVerifiedTopicPlayerIds(eq(TOPIC_ID), anyList()))
                .thenReturn(Collections.singletonList(4001L));

        ApiCommentController controller = spy(new ApiCommentController());
        doReturn(0L).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "viewCommentService", viewCommentService);
        ReflectionTestUtils.setField(controller, "umsCommentService", umsCommentService);
        ReflectionTestUtils.setField(controller, "umsCommentLikeService", mock(IUmsCommentLikeService.class));
        ReflectionTestUtils.setField(controller, "umsMemberFollowService", mock(IUmsMemberFollowService.class));

        AjaxResult res = controller.commentList("1", String.valueOf(TOPIC_ID), 30);

        assertEquals(200, res.get(AjaxResult.CODE_TAG), res.toString());
        TableDataInfo page = (TableDataInfo) res.get("data");
        assertNotNull(page);
        assertEquals(1, page.getRows().size());
        ViewComment row = (ViewComment) page.getRows().get(0);
        assertEquals(2L, row.getReplyCommentCount());
        assertTrue(Boolean.TRUE.equals(row.getVerifiedPlayer()));
        assertTrue(Boolean.TRUE.equals(row.getSpoiler()));
        assertEquals("强烈推荐", row.getDisplayContent());
        assertEquals(Collections.singletonList("沉浸感强"), row.getTags());
        assertEquals(Map.of("story", 5, "puzzle", 5), row.getDimensions());
        assertEquals(Arrays.asList("https://cdn.example.com/1.jpg", "https://cdn.example.com/2.jpg"), row.getImgList());
        verify(viewCommentService).selectTopicAggregatedComments(TOPIC_ID);
        verify(viewCommentService).selectVisibleReplyCountsByTopicParents(eq(TOPIC_ID), eq(Collections.singletonList(501L)));
    }

    @Test
    void enricherHandlesMalformedMetaAndOnlySettleTagsGracefully() {
        ViewComment malformed = review(601L, 1L, TOPIC_ID, 5001L, 5L, "[meta:{broken] 正常正文", null);
        ReviewCommentEnricher.enrich(malformed, Collections.emptySet());
        assertFalse(Boolean.TRUE.equals(malformed.getSpoiler()));
        assertEquals("[meta:{broken] 正常正文", malformed.getDisplayContent());

        ViewComment tagsOnly = review(602L, 1L, TOPIC_ID, 5002L, 5L, "故事好，地点选得好", null);
        ReviewCommentEnricher.enrich(tagsOnly, Collections.emptySet());
        assertEquals(Arrays.asList("故事好", "地点选得好"), tagsOnly.getTags());
        assertEquals("故事好，地点选得好", tagsOnly.getDisplayContent());

        ViewComment settleFormat = review(603L, 2L, 8809L, 5003L, 5L,
                "[剧透] [氛围5/玩法4/实景5] 故事好，谜题有意思。终章扣屏 30 秒起鸡皮疙瘩", null);
        ReviewCommentEnricher.enrich(settleFormat, Collections.singleton(5003L));
        assertTrue(Boolean.TRUE.equals(settleFormat.getSpoiler()));
        assertTrue(Boolean.TRUE.equals(settleFormat.getVerifiedPlayer()));
        assertEquals(5, settleFormat.getDimensions().get("氛围"));
        assertEquals(4, settleFormat.getDimensions().get("玩法"));
        assertEquals(5, settleFormat.getDimensions().get("实景"));
        assertEquals(Arrays.asList("故事好", "谜题有意思"), settleFormat.getTags());
        assertEquals("终章扣屏 30 秒起鸡皮疙瘩", settleFormat.getDisplayContent());
    }

    @Test
    void mapperXmlsAggregateOwnerType2ChildActivitiesForTopics() throws Exception {
        String viewMapper = readMapper("ViewCommentMapper.xml");
        assertTrue(viewMapper.contains("selectTopicAggregatedComments"));
        assertTrue(viewMapper.contains("owner_type = 2 AND owner_id IN"));
        assertTrue(viewMapper.contains("FROM cms_activity WHERE topic_id = #{topicId} AND del_flag = 0"));

        String umsMapper = readMapper("UmsCommentMapper.xml");
        assertTrue(umsMapper.contains("selectTopicAggregatedAvgRating"));
        assertTrue(umsMapper.contains("selectVerifiedTopicPlayerIds"));
        assertTrue(umsMapper.contains("LEFT JOIN cms_activity a ON c.owner_type = 2 AND a.id = c.owner_id AND a.del_flag = 0"));
    }

    private static String readMapper(String name) throws Exception {
        Path p = Paths.get("chengyinhub-system/src/main/resources/mapper/business/" + name);
        if (!Files.exists(p)) {
            p = Paths.get("..").resolve(p);
        }
        return new String(Files.readAllBytes(p), StandardCharsets.UTF_8);
    }

    private static ViewComment review(Long id, Long ownerType, Long ownerId, Long memberId,
                                      Long rating, String contents, String imgArr) {
        ViewComment c = new ViewComment();
        c.setId(id);
        c.setOwnerType(ownerType);
        c.setOwnerId(ownerId);
        c.setMemberId(memberId);
        c.setRating(rating);
        c.setContents(contents);
        c.setImgArr(imgArr);
        c.setStatus(1);
        c.setDelFlag(0);
        return c;
    }

    private ApiTopicController topicController(IViewCommentService viewCommentService,
                                               IUmsCommentService umsCommentService) {
        CmsTopic topic = new CmsTopic();
        topic.setId(TOPIC_ID);
        topic.setMemberId(VIEWER);
        topic.setDelFlag(0);
        topic.setStatus(1);
        topic.setUserStatus(1);
        topic.setProductType(1);
        topic.setPublishMode("pro");
        topic.setLifecycle(3);
        topic.setName("外滩密码");

        ICmsTopicService topicService = mock(ICmsTopicService.class);
        when(topicService.selectCmsTopicDetailById(TOPIC_ID, VIEWER)).thenReturn(topic);

        ApiTopicController controller = spy(new ApiTopicController());
        doReturn(VIEWER).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "merchantBusinessStatusService", mock(IMerchantBusinessStatusService.class));
        ReflectionTestUtils.setField(controller, "cmsTopicService", topicService);
        ICmsTopicChapterService chapterService = mock(ICmsTopicChapterService.class);
        when(chapterService.selectCmsTopicChapterList(any())).thenReturn(Collections.emptyList());
        ReflectionTestUtils.setField(controller, "cmsTopicChapterService", chapterService);
        ReflectionTestUtils.setField(controller, "cmsTopicNodeService", mock(ICmsTopicNodeService.class));
        IOmsTicketService ticketService = mock(IOmsTicketService.class);
        when(ticketService.selectOmsTicketList(any())).thenReturn(Collections.emptyList());
        ReflectionTestUtils.setField(controller, "omsTicketService", ticketService);
        ReflectionTestUtils.setField(controller, "viewCollaboratorsService", mock(IViewCollaboratorsService.class));
        ReflectionTestUtils.setField(controller, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(controller, "cmsRegistrationMerchantService", mock(ICmsRegistrationMerchantService.class));
        ReflectionTestUtils.setField(controller, "umsCommentService", umsCommentService);
        ReflectionTestUtils.setField(controller, "commentService", viewCommentService);
        ReflectionTestUtils.setField(controller, "viewRegistrationService", mock(IViewRegistrationService.class));
        ReflectionTestUtils.setField(controller, "cmsActivityService", mock(ICmsActivityService.class));
        ReflectionTestUtils.setField(controller, "cmsRegistrationMapper", mock(com.chengyinhub.business.mapper.CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(controller, "playerNodeProgressService", mock(IPlayerNodeProgressService.class));
        ReflectionTestUtils.setField(controller, "topicRouteService", mock(ITopicRouteService.class));
        return controller;
    }
}
