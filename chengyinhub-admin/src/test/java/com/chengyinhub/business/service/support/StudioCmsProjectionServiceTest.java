package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.dto.TopicCreateDTO;
import com.chengyinhub.business.mapper.StudioCmsProjectionMapper;
import com.chengyinhub.business.mapper.StudioCmsProjectionMapper.Row;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.common.constant.ProductType;
import com.chengyinhub.common.exception.ServiceException;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StudioCmsProjectionServiceTest {
    private static final String DOCUMENT = """
        {"format":"chein.studio/1","story":{"title":"三张剪纸","style":"paper","scenes":[
          {"id":"65bfe484-51cb-4018-9c92-d02892ee3812","game":"fork","prompt":"先看哪一面？","items":"正面\\n背面",
           "route":"both","payoff":"你选定了一面。","hint":"任选一面。","clueA":"","clueB":""},
          {"id":"65bfe484-51cb-4018-9c92-d02892ee3813","game":"scratch","prompt":"查正面","items":"纸鹤的左翼",
           "route":"first","payoff":"左翼折了。","hint":"看折痕。","clueA":"","clueB":""},
          {"id":"65bfe484-51cb-4018-9c92-d02892ee3814","game":"scratch","prompt":"查背面","items":"纸鹤的右翼",
           "route":"second","payoff":"右翼折了。","hint":"看折痕。","clueA":"","clueB":""}]}}
        """;
    private final String digest = CanonicalDigest.sha256Hex(DOCUMENT);
    private final UUID submission = UUID.randomUUID();
    private final String id = submission.toString();
    private final StudioCmsProjectionMapper mappings = mock(StudioCmsProjectionMapper.class);
    private final ICmsTopicService topics = mock(ICmsTopicService.class);
    private final ICmsActivityService activities = mock(ICmsActivityService.class);
    private final SettlementDebtLedger debts = mock(SettlementDebtLedger.class);
    private final StudioCmsProjectionService service = new StudioCmsProjectionService(
            mappings, topics, activities, new StudioPreviewService(), debts);
    private final List<Row> rows = List.of(new Row(42, 57, 3, 1, 81, "第1场"),
            new Row(42, 57, 3, 2, 93, "第2场"), new Row(42, 57, 3, 3, 117, "第3场"));

    private void approve() {
        when(mappings.approvedForUpdate(9, id, digest)).thenReturn(DOCUMENT);
        when(mappings.boundTopicForUpdate(9, id)).thenReturn(null);
        when(topics.createTopicV2(any(), eq(9L), anyString())).thenReturn(42L);
        when(activities.insertCmsActivity(any())).thenAnswer(call -> {
            CmsActivity activity = call.getArgument(0);
            activity.setId(57L);
            return 1;
        });
        when(mappings.bind(9, id, digest, 42, 57, 3)).thenReturn(1);
        when(mappings.bindNodes(9, id, digest)).thenReturn(3);
        when(mappings.read(9, id, digest)).thenReturn(rows);
    }

    @Test void createsOnlyPrivateIdentitiesAndReusesDatabaseIdsWithoutCopyingBranches() {
        approve();
        when(mappings.boundTopicForUpdate(9, id)).thenReturn(null, 42L);
        var initial = service.ensure(9, submission, digest);
        assertEquals(42, initial.topicId());
        assertEquals(57L, initial.activityId());
        assertEquals(List.of(81L, 93L, 117L), initial.nodeIds());
        assertEquals(initial, service.ensure(9, submission, digest));
        assertEquals(initial, service.read(9, submission, digest));
        verify(debts).requireNoOverdueDebt(9L);
        var draft = ArgumentCaptor.forClass(TopicCreateDTO.class);
        verify(topics).createTopicV2(draft.capture(), eq(9L), anyString());
        var dto = draft.getValue();
        assertEquals("三张剪纸", dto.getName());
        assertEquals(ProductType.FREE_EXPLORE, dto.getProductType());
        assertEquals(1, dto.getSaveDraft());
        assertNull(dto.getClubId());
        assertNull(dto.getDescription());
        assertTrue(dto.getTickets().isEmpty());
        assertEquals(0, dto.getOpenClubPool());
        assertEquals(0, dto.getOpenMerchantPool());
        assertEquals(1, dto.getChapters().size());
        var nodes = dto.getChapters().get(0).getNodes();
        assertEquals(3, nodes.size());
        for (int i = 0; i < nodes.size(); i++) {
            var node = nodes.get(i);
            assertEquals("第" + (i + 1) + "场", node.getName());
            assertNull(node.getDescription());
            assertNull(node.getTemplateId());
            assertNull(node.getLatitude());
            assertNull(node.getLongitude());
        }
        var activity = ArgumentCaptor.forClass(CmsActivity.class);
        verify(activities).insertCmsActivity(activity.capture());
        var closed = activity.getValue();
        assertEquals(42L, closed.getTopicId());
        assertEquals(9L, closed.getMemberId());
        assertEquals("三张剪纸", closed.getName());
        assertNull(closed.getClubId());
        assertNull(closed.getDescription());
        assertEquals(0L, closed.getStatus());
        assertEquals(0L, closed.getPublishStatus());
    }

    @Test void ownerApprovalDigestAndPlayabilityAreRequiredBeforeAnyCmsWrite() {
        assertThrows(ServiceException.class, () -> service.ensure(8, submission, digest));
        assertThrows(ServiceException.class, () -> service.read(8, submission, digest));
        when(mappings.approvedForUpdate(9, id, digest)).thenReturn(DOCUMENT + " ");
        assertThrows(ServiceException.class, () -> service.ensure(9, submission, digest));
        var invalidDigest = CanonicalDigest.sha256Hex("{}");
        when(mappings.approvedForUpdate(9, id, invalidDigest)).thenReturn("{}");
        assertThrows(ServiceException.class, () -> service.ensure(9, submission, invalidDigest));
        verifyNoInteractions(topics, activities, debts);
    }

    @Test void missingOrDriftedCmsRowsNeverRecreateExistingBinding() {
        when(mappings.approvedForUpdate(9, id, digest)).thenReturn(DOCUMENT);
        when(mappings.boundTopicForUpdate(9, id)).thenReturn(42L);
        when(mappings.read(9, id, digest)).thenReturn(List.of(), rows.subList(0, 2),
                List.of(rows.get(0), rows.get(1), new Row(42, 57, 3, 3, 93, "第3场")),
                List.of(rows.get(0), rows.get(1), new Row(42, 57, 3, 3, 117, "被替换")),
                List.of(rows.get(0), rows.get(1), new Row(42, 58, 3, 3, 117, "第3场")));
        for (int i = 0; i < 5; i++) assertThrows(ServiceException.class, () -> service.ensure(9, submission, digest));
        verifyNoInteractions(topics, activities, debts);
    }

    @Test void partialInsertCannotReturnAProjection() {
        approve();
        when(mappings.bindNodes(9, id, digest)).thenReturn(2);
        assertThrows(ServiceException.class, () -> service.ensure(9, submission, digest));
        verify(mappings).bindNodes(9, id, digest);
        verify(mappings, never()).read(anyLong(), anyString(), anyString());
    }

    @Test void draftCannotBeCreatedIfExistingActivityPolicyDeniesIt() {
        approve();
        doThrow(new ServiceException("当前不可发布")).when(debts).requireNoOverdueDebt(9L);
        assertThrows(ServiceException.class, () -> service.ensure(9, submission, digest));
        verify(debts).requireNoOverdueDebt(9L);
        verifyNoInteractions(topics, activities);
    }
}
