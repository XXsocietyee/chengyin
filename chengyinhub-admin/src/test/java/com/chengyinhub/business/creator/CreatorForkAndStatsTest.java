package com.chengyinhub.business.creator;

import com.chengyinhub.business.creator.domain.CreatorTemplateLineage;
import com.chengyinhub.business.creator.mapper.CreatorTemplateLineageMapper;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.vo.TopicContentRevisionView;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.ITopicContentRevisionService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CreatorForkAndStatsTest {

    private static final long AUTHOR = 12L;
    private static final long FORKER = 34L;
    private static final long SOURCE = 7002L;
    private static final long COPY = 7105L;

    private CreatorTemplateService service;
    private CreatorTemplateLineageMapper lineage;
    private ICmsTopicService topics;
    private ITopicContentRevisionService revisions;
    private IUmsMemberService members;

    @BeforeEach
    void setUp() {
        service = new CreatorTemplateService();
        lineage = mock(CreatorTemplateLineageMapper.class);
        topics = mock(ICmsTopicService.class);
        revisions = mock(ITopicContentRevisionService.class);
        members = mock(IUmsMemberService.class);
        ReflectionTestUtils.setField(service, "lineageMapper", lineage);
        ReflectionTestUtils.setField(service, "cmsTopicService", topics);
        ReflectionTestUtils.setField(service, "contentRevisionService", revisions);
        ReflectionTestUtils.setField(service, "umsMemberService", members);
        UmsMember author = new UmsMember();
        author.setNickname("小鹿");
        when(members.selectUmsMemberById(AUTHOR)).thenReturn(author);
    }

    private static CmsTopic topic(long id, long owner, String city, long publishedVersion) {
        CmsTopic t = new CmsTopic();
        t.setId(id);
        t.setMemberId(owner);
        t.setCityCode(city);
        t.setDelFlag(0);
        t.setPublishedConfigVersion(publishedVersion);
        return t;
    }

    private static CreatorTemplateLineage row(long topicId, long owner, Long parent, Long parentRevision,
                                              long root, int depth, int allowFork) {
        CreatorTemplateLineage r = new CreatorTemplateLineage();
        r.setTopicId(topicId);
        r.setMemberId(owner);
        r.setForkedFromTopicId(parent);
        r.setForkedFromRevisionId(parentRevision);
        r.setRootTopicId(root);
        r.setDepth(depth);
        r.setAllowFork(allowFork);
        r.setDifficulty("EASY");
        return r;
    }

    private void publishedSource(int allowFork) {
        when(lineage.selectByTopicId(SOURCE)).thenReturn(row(SOURCE, AUTHOR, null, null, SOURCE, 0, allowFork));
        when(topics.selectCmsTopicById(SOURCE)).thenReturn(topic(SOURCE, AUTHOR, "310100", 3L));
        TopicContentRevisionView revision = new TopicContentRevisionView();
        revision.setId(3301L);
        when(revisions.currentPublished(SOURCE)).thenReturn(revision);
    }

    @Test
    void forkCopiesPinnedRevisionThroughExistingCopyAndStripsAuthorPhotos() {
        publishedSource(1);
        when(topics.copyCmsTopic(eq(SOURCE), any())).thenReturn(COPY);
        when(topics.selectCmsTopicById(COPY)).thenReturn(topic(COPY, FORKER, "110100", 0L));
        when(lineage.insertLineage(any())).thenReturn(1);

        Map<String, Object> data = service.fork(FORKER, SOURCE, "110100", "fork-0001");

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> params = ArgumentCaptor.forClass(Map.class);
        verify(topics).copyCmsTopic(eq(SOURCE), params.capture());
        assertEquals(2, params.getValue().get("copyType"), "只复制章节/节点/剧情,不带票种与合作者");
        assertEquals(FORKER, params.getValue().get("memberId"));
        assertEquals("NEW_CITY", params.getValue().get("bindingIntent"));
        assertEquals("3301", params.getValue().get("sourceContentRevisionId"));
        assertEquals(Boolean.TRUE, params.getValue().get("saveDraft"));

        ArgumentCaptor<CmsTopic> patch = ArgumentCaptor.forClass(CmsTopic.class);
        verify(topics).updateCmsTopic(patch.capture());
        assertEquals("", patch.getValue().getImgUrl());
        assertEquals("", patch.getValue().getImgArr());

        ArgumentCaptor<CreatorTemplateLineage> written = ArgumentCaptor.forClass(CreatorTemplateLineage.class);
        verify(lineage).insertLineage(written.capture());
        assertEquals(CreatorTemplateLineage.ORIGIN_FORK, written.getValue().getOrigin());
        assertEquals(Long.valueOf(SOURCE), written.getValue().getForkedFromTopicId());
        assertEquals(Long.valueOf(3301L), written.getValue().getForkedFromRevisionId());
        assertEquals(Long.valueOf(SOURCE), written.getValue().getRootTopicId());
        assertEquals(Integer.valueOf(1), written.getValue().getDepth());
        assertEquals(COPY, data.get("topicId"));
        assertEquals("NEW_CITY", data.get("bindingIntent"));
    }

    @Test
    void forkRefusalsNeverCopy() {
        publishedSource(0);
        assertEquals(Integer.valueOf(403), assertThrows(ServiceException.class,
                () -> service.fork(FORKER, SOURCE, "110100", "fork-0002")).getCode());
        assertEquals(Integer.valueOf(400), assertThrows(ServiceException.class,
                () -> service.fork(AUTHOR, SOURCE, "110100", "fork-0003")).getCode(), "不能复刻自己");
        assertEquals(Integer.valueOf(400), assertThrows(ServiceException.class,
                () -> service.fork(FORKER, SOURCE, "Beijing", "fork-0004")).getCode());
        assertEquals(Integer.valueOf(404), assertThrows(ServiceException.class,
                () -> service.fork(FORKER, 9999L, "110100", "fork-0005")).getCode());

        publishedSource(1);
        when(topics.selectCmsTopicById(SOURCE)).thenReturn(topic(SOURCE, AUTHOR, "310100", 0L));
        assertEquals(Integer.valueOf(404), assertThrows(ServiceException.class,
                () -> service.fork(FORKER, SOURCE, "110100", "fork-0006")).getCode(), "未发布不能复刻");

        publishedSource(1);
        when(revisions.currentPublished(SOURCE)).thenReturn(null);
        assertThrows(ServiceException.class, () -> service.fork(FORKER, SOURCE, "110100", "fork-0007"));
        verify(topics, never()).copyCmsTopic(anyLong(), any());
        verify(lineage, never()).insertLineage(any());
    }

    @Test
    void creditChainRunsRootToSelfWithPinnedRevisionsAndCities() {
        long third = 7200L;
        when(lineage.selectByTopicId(SOURCE)).thenReturn(row(SOURCE, AUTHOR, null, null, SOURCE, 0, 1));
        when(lineage.selectByTopicId(COPY)).thenReturn(row(COPY, FORKER, SOURCE, 3301L, SOURCE, 1, 1));
        when(lineage.selectByTopicId(third)).thenReturn(row(third, 56L, COPY, 4400L, SOURCE, 2, 1));
        when(topics.selectCmsTopicById(SOURCE)).thenReturn(topic(SOURCE, AUTHOR, "310100", 3L));
        when(topics.selectCmsTopicById(COPY)).thenReturn(topic(COPY, FORKER, "110100", 1L));
        when(topics.selectCmsTopicById(third)).thenReturn(topic(third, 56L, "440300", 1L));
        Map<String, Object> shanghai = new LinkedHashMap<>();
        shanghai.put("cityCode", "310100");
        shanghai.put("topicId", SOURCE);
        Map<String, Object> beijing = new LinkedHashMap<>();
        beijing.put("cityCode", "110100");
        beijing.put("topicId", COPY);
        when(lineage.selectFamilyCities(SOURCE)).thenReturn(Arrays.asList(shanghai, beijing));
        when(lineage.countPublishedFamilyForks(SOURCE)).thenReturn(2);

        Map<String, Object> data = service.credits(null, third);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> chain = (List<Map<String, Object>>) data.get("chain");
        assertEquals(Arrays.asList(SOURCE, COPY, third),
                Arrays.asList(chain.get(0).get("topicId"), chain.get(1).get("topicId"), chain.get(2).get("topicId")));
        assertEquals(3301L, chain.get(0).get("revisionId"));
        assertEquals(4400L, chain.get(1).get("revisionId"));
        assertNull(chain.get(2).get("revisionId"));
        assertEquals("小鹿", chain.get(0).get("authorNickname"));
        @SuppressWarnings("unchecked")
        Map<String, Object> running = (Map<String, Object>) data.get("runningCities");
        assertEquals(2, running.get("count"));
        assertEquals(2, data.get("forkCount"));
    }

    @Test
    void draftsAreInvisibleToOthersAndDeletedParentsStayCredited() {
        when(lineage.selectByTopicId(COPY)).thenReturn(row(COPY, FORKER, SOURCE, 3301L, SOURCE, 1, 1));
        when(topics.selectCmsTopicById(COPY)).thenReturn(topic(COPY, FORKER, "110100", 0L));
        assertEquals(Integer.valueOf(404), assertThrows(ServiceException.class,
                () -> service.credits(null, COPY)).getCode());
        assertEquals(Integer.valueOf(404), assertThrows(ServiceException.class,
                () -> service.credits(AUTHOR, COPY)).getCode());

        when(lineage.selectByTopicId(SOURCE)).thenReturn(null);
        when(lineage.selectFamilyCities(SOURCE)).thenReturn(Collections.emptyList());
        Map<String, Object> mine = service.credits(FORKER, COPY);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> chain = (List<Map<String, Object>>) mine.get("chain");
        assertEquals(2, chain.size());
        assertEquals(Boolean.TRUE, chain.get(0).get("removed"), "上游删除仍保留署名占位");
        assertEquals(SOURCE, chain.get(0).get("topicId"));
    }

    @Test
    void statsArePublicNumbersAndDraftCountIsOwnerOnly() {
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("templates", 4L);
        counts.put("templatesIncludingDrafts", 6L);
        counts.put("forks", 9L);
        counts.put("cities", 6L);
        Map<String, Object> plays = new LinkedHashMap<>();
        plays.put("plays", 312L);
        plays.put("completions", new java.math.BigDecimal("201"));
        when(lineage.selectMemberCounts(AUTHOR)).thenReturn(counts);
        when(lineage.selectMemberPlayCounts(AUTHOR)).thenReturn(plays);

        Map<String, Object> visitor = service.stats(null, AUTHOR);
        assertEquals(4L, visitor.get("templates"));
        assertEquals(312L, visitor.get("plays"));
        assertEquals(201L, visitor.get("completions"));
        assertEquals(6L, visitor.get("cities"));
        assertEquals(9L, visitor.get("forks"));
        assertFalse(visitor.containsKey("templatesIncludingDrafts"));
        assertEquals(false, visitor.get("isNewCreator"));

        Map<String, Object> self = service.stats(AUTHOR, AUTHOR);
        assertEquals(6L, self.get("templatesIncludingDrafts"));

        when(lineage.selectMemberCounts(99L)).thenReturn(null);
        when(lineage.selectMemberPlayCounts(99L)).thenReturn(null);
        assertEquals(true, service.stats(99L, 99L).get("isNewCreator"));
    }

    @Test
    void templateRowsMapExistingReviewFields() {
        Map<String, Object> raw = new LinkedHashMap<>();
        raw.put("topicId", 7002L);
        raw.put("isDraft", 0);
        raw.put("status", 2);
        raw.put("publishedConfigVersion", 0L);
        raw.put("reason", "封面不清晰");
        raw.put("allowFork", 1);
        raw.put("createTime", LocalDateTime.of(2026, 12, 19, 11, 4, 5));
        Map<String, Object> rejected = CreatorTemplateService.templateRow(raw);
        assertEquals("REJECTED", rejected.get("reviewState"));
        assertEquals("封面不清晰", rejected.get("rejectReason"));
        assertTrue(String.valueOf(rejected.get("createdAt")).endsWith("Z"));

        raw.put("status", 1);
        raw.put("publishedConfigVersion", 2L);
        assertEquals("PUBLISHED", CreatorTemplateService.templateRow(raw).get("reviewState"));
        raw.put("isDraft", 1);
        assertEquals("DRAFT", CreatorTemplateService.templateRow(raw).get("reviewState"));
        raw.put("isDraft", 0);
        raw.put("status", 0);
        raw.put("publishedConfigVersion", 0L);
        assertEquals("PENDING", CreatorTemplateService.templateRow(raw).get("reviewState"));
        assertThrows(ServiceException.class, () -> service.templates(AUTHOR, "ALL"));
    }
}
