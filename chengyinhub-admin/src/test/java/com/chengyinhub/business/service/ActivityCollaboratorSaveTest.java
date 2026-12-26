package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.*;
import com.chengyinhub.business.domain.dto.CmsActivityPublishRequest;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.service.impl.CmsActivityServiceImpl;
import com.chengyinhub.business.service.support.SettlementDebtLedger;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import java.util.*;
import java.util.stream.Collectors;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ActivityCollaboratorSaveTest {
    private CmsActivityServiceImpl service;
    private CmsActivityMapper activities;
    private CmsCollaboratorsMapper collaborators;
    private IUmsMemberService members;

    @BeforeEach
    void setup() {
        service = new CmsActivityServiceImpl();
        activities = mock(CmsActivityMapper.class);
        collaborators = mock(CmsCollaboratorsMapper.class);
        members = mock(IUmsMemberService.class);
        ReflectionTestUtils.setField(service, "cmsActivityMapper", activities);
        ReflectionTestUtils.setField(service, "cmsCollaboratorsMapper", collaborators);
        ReflectionTestUtils.setField(service, "umsMemberService", members);
        ReflectionTestUtils.setField(service, "settlementDebtLedger", mock(SettlementDebtLedger.class));
        ReflectionTestUtils.setField(service, "auditTaskService", mock(IAuditTaskService.class));
        when(activities.insertCmsActivity(any())).thenAnswer(call -> {
            call.getArgument(0, CmsActivity.class).setId(9L); return 1;
        });
        when(collaborators.insertCmsCollaborators(any())).thenReturn(1);
        when(members.selectUmsMemberById(21L)).thenReturn(new UmsMember());
        when(members.selectUmsMemberById(22L)).thenReturn(new UmsMember());
    }

    @Test
    void publishSavesSelectedMembersOnceInsteadOfCreator() {
        CmsActivityPublishRequest request = request(Arrays.asList(21L, 22L, 21L));
        assertEquals(Long.valueOf(9L), service.publishActivity(request, 88L, "creator", false));
        ArgumentCaptor<CmsCollaborators> saved = ArgumentCaptor.forClass(CmsCollaborators.class);
        verify(collaborators, times(2)).insertCmsCollaborators(saved.capture());
        assertEquals(Arrays.asList(21L, 22L), saved.getAllValues().stream()
                .map(CmsCollaborators::getMemberId).collect(Collectors.toList()));
        assertTrue(saved.getAllValues().stream().allMatch(row -> row.getDataType() == 2L && row.getDataId() == 9L));
    }

    @Test
    void editReplacesAndEmptyListRemovesButAbsentListPreserves() {
        when(activities.updateCmsActivityByOwner(any())).thenReturn(1);
        service.updateActivityByOwner(request(Arrays.asList(22L)), 88L, "creator", false);
        verify(collaborators).deleteActivityCollaboratorsByOwner(9L, 88L);
        verify(collaborators).insertCmsCollaborators(argThat(row -> Long.valueOf(22L).equals(row.getMemberId())));
        clearInvocations(collaborators);
        service.updateActivityByOwner(request(Collections.emptyList()), 88L, "creator", false);
        verify(collaborators).deleteActivityCollaboratorsByOwner(9L, 88L);
        verify(collaborators, never()).insertCmsCollaborators(any());
        clearInvocations(collaborators);
        service.updateActivityByOwner(request(null), 88L, "creator", false);
        verifyNoInteractions(collaborators);
    }

    @Test
    void rejectedOwnerCannotChangeCollaborators() {
        when(activities.updateCmsActivityByOwner(any())).thenReturn(0);
        assertThrows(ServiceException.class,
                () -> service.updateActivityByOwner(request(Arrays.asList(21L)), 99L, "other", false));
        verifyNoInteractions(collaborators);
    }

    @Test
    void invalidMemberAndFailedInsertDoNotReportSuccess() {
        assertThrows(ServiceException.class, () -> service.publishActivity(request(Arrays.asList(0L)), 88L, "creator", false));
        assertThrows(ServiceException.class, () -> service.publishActivity(request(Arrays.asList(404L)), 88L, "creator", false));
        when(collaborators.insertCmsCollaborators(any())).thenReturn(0);
        assertThrows(ServiceException.class, () -> service.publishActivity(request(Arrays.asList(21L)), 88L, "creator", false));
    }

    /** 个人活动(不挂俱乐部)也保存所在地时区;总闸关时忽略,没传不动原值,非地区名拒绝且什么都不写。 */
    @Test
    void personalEventKeepsItsZoneOnlyBehindTheSwitch() {
        when(activities.updateCmsActivityByOwner(any())).thenReturn(1);
        CmsActivityPublishRequest request = request(null);
        request.setTimezone("America/Los_Angeles");

        zoneSwitch("false");
        assertNull(published(request).getTimezone());
        assertNull(edited(request).getTimezone());

        zoneSwitch("true");
        assertEquals("America/Los_Angeles", published(request).getTimezone());
        assertEquals("America/Los_Angeles", edited(request).getTimezone());
        assertNull(published(request(null)).getTimezone());
        assertNull(edited(request(null)).getTimezone());

        request.setTimezone("+08:00");
        clearInvocations(activities);
        assertThrows(ServiceException.class, () -> service.publishActivity(request, 88L, "creator", false));
        assertThrows(ServiceException.class, () -> service.updateActivityByOwner(request, 88L, "creator", false));
        verify(activities, never()).insertCmsActivity(any());
        verify(activities, never()).updateCmsActivityByOwner(any());
    }

    private void zoneSwitch(String value) {
        com.chengyinhub.system.service.ISysConfigService config = mock(com.chengyinhub.system.service.ISysConfigService.class);
        when(config.selectConfigByKey("feature.flag.clubEventTimezone")).thenReturn(value);
        com.chengyinhub.business.service.impl.ClubEventTimezoneFeatureGate gate =
                new com.chengyinhub.business.service.impl.ClubEventTimezoneFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        ReflectionTestUtils.setField(service, "timezoneGate", gate);
    }

    private CmsActivity published(CmsActivityPublishRequest request) {
        clearInvocations(activities);
        service.publishActivity(request, 88L, "creator", false);
        ArgumentCaptor<CmsActivity> row = ArgumentCaptor.forClass(CmsActivity.class);
        verify(activities).insertCmsActivity(row.capture());
        return row.getValue();
    }

    private CmsActivity edited(CmsActivityPublishRequest request) {
        clearInvocations(activities);
        service.updateActivityByOwner(request, 88L, "creator", false);
        ArgumentCaptor<CmsActivity> row = ArgumentCaptor.forClass(CmsActivity.class);
        verify(activities).updateCmsActivityByOwner(row.capture());
        return row.getValue();
    }

    private CmsActivityPublishRequest request(List<Long> ids) {
        CmsActivityPublishRequest request = new CmsActivityPublishRequest();
        request.setId(9L);
        request.setName("署名测试");
        request.setCollaborators(ids);
        return request;
    }
}
