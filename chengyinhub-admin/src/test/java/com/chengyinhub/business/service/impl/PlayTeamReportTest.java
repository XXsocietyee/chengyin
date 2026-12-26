package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.AuditRecord;
import com.chengyinhub.business.domain.AuditTask;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.AuditRecordMapper;
import com.chengyinhub.business.mapper.AuditTaskMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IAuditTaskService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 举报队伍:已由 /api/team/report → PlayTeamServiceImpl.report → IAuditTaskService.reportContent(TEAM) 提供,
 * 与评论/帖子/消息举报同一审核举报机制(同一张 audit_task 单、同一举报人限频、同一工作台)。
 * 这里只钉住现有行为:受理、重复举报汇入、未知队伍、不可见队伍、工作台看到的队伍信息。
 */
class PlayTeamReportTest {
    private static final Long TEAM_ID = 31L;
    private static final Long LEADER_ID = 7L;
    private static final Long REPORTER_ID = 8L;

    private PlayTeamMapper teamMapper;
    private IAuditTaskService auditTaskService;
    private PlayTeamServiceImpl service;

    @BeforeEach
    void setUp() {
        teamMapper = mock(PlayTeamMapper.class);
        auditTaskService = mock(IAuditTaskService.class);
        service = new PlayTeamServiceImpl();
        ReflectionTestUtils.setField(service, "teamMapper", teamMapper);
        ReflectionTestUtils.setField(service, "auditTaskService", auditTaskService);
    }

    private static PlayTeam team(int joinMode) {
        PlayTeam team = new PlayTeam();
        team.setId(TEAM_ID); team.setTitle("外滩夜行搭子"); team.setLeaderMemberId(LEADER_ID);
        team.setOwnerType(2); team.setOwnerId(10L); team.setJoinMode(joinMode); team.setStatus(0);
        team.setJoinedCount(3); team.setMaxMembers(4);
        return team;
    }

    @Test
    void publicTeamReportIsAcceptedIntoTheSharedAuditQueue() {
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team(2));
        when(auditTaskService.reportContent(AuditTask.BIZ_TEAM, TEAM_ID, REPORTER_ID, "SPAM")).thenReturn(12L);
        assertEquals(Long.valueOf(12L), service.report(TEAM_ID, REPORTER_ID, " SPAM "));
        verify(auditTaskService).reportContent(AuditTask.BIZ_TEAM, TEAM_ID, REPORTER_ID, "SPAM");
    }

    @Test
    void privateTeamIsVisibleToItsOwnMember() {
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team(1));
        when(teamMapper.selectActiveMember(TEAM_ID, REPORTER_ID)).thenReturn(new PlayTeamMember());
        when(auditTaskService.reportContent(eq(AuditTask.BIZ_TEAM), eq(TEAM_ID), eq(REPORTER_ID), anyString()))
                .thenReturn(13L);
        assertEquals(Long.valueOf(13L), service.report(TEAM_ID, REPORTER_ID, null));
        verify(auditTaskService).reportContent(AuditTask.BIZ_TEAM, TEAM_ID, REPORTER_ID, "用户举报");
    }

    @Test
    void unknownAndHiddenTeamGiveTheSameNotFoundAndOpenNoTask() {
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(null);
        IllegalArgumentException unknown = assertThrows(IllegalArgumentException.class,
                () -> service.report(TEAM_ID, REPORTER_ID, "SPAM"));

        // 非公开(含被审核下架后的 join_mode=1)且举报人不是成员:按不存在处理,不借举报探测
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team(1));
        when(teamMapper.selectActiveMember(TEAM_ID, REPORTER_ID)).thenReturn(null);
        IllegalArgumentException hidden = assertThrows(IllegalArgumentException.class,
                () -> service.report(TEAM_ID, REPORTER_ID, "SPAM"));

        assertEquals("队伍不存在", unknown.getMessage());
        assertEquals(unknown.getMessage(), hidden.getMessage());
        verify(auditTaskService, never()).reportContent(anyString(), anyLong(), anyLong(), anyString());
    }

    /** 重复举报:与其它类型同一口径 —— 汇入已开着的同一张单、追加一条 REPORT 记录、不新建、不计限频。 */
    @Test
    void duplicateReportJoinsTheOpenTaskAsForOtherTypes() {
        for (String bizType : List.of(AuditTask.BIZ_TEAM, AuditTask.BIZ_COMMENT)) {
            AuditTaskMapper taskMapper = mock(AuditTaskMapper.class);
            AuditRecordMapper recordMapper = mock(AuditRecordMapper.class);
            AuditTaskServiceImpl audit = new AuditTaskServiceImpl();
            ReflectionTestUtils.setField(audit, "auditTaskMapper", taskMapper);
            ReflectionTestUtils.setField(audit, "auditRecordMapper", recordMapper);
            ReflectionTestUtils.setField(audit, "playTeamMapper", teamMapper);
            when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team(2));
            when(recordMapper.insertAuditRecord(any())).thenReturn(1);
            AuditTask open = new AuditTask();
            open.setId(21L); open.setBizType(bizType); open.setBizId(TEAM_ID);
            open.setSourceType("report"); open.setStatus(AuditTask.STATUS_PENDING);
            when(taskMapper.selectAuditTaskList(any())).thenReturn(Collections.singletonList(open));
            when(taskMapper.selectAuditTaskByIdForUpdate(21L)).thenReturn(open);

            assertEquals(Long.valueOf(21L), audit.reportContent(bizType, TEAM_ID, REPORTER_ID, "SPAM"), bizType);
            assertEquals(Long.valueOf(21L), audit.reportContent(bizType, TEAM_ID, REPORTER_ID, "SPAM"), bizType);

            verify(taskMapper, never()).insertAuditTask(any());
            verify(taskMapper, never()).countRecentReportsBySubmitter(anyLong(), any());
            verify(recordMapper, times(2)).insertAuditRecord(any(AuditRecord.class));
        }
    }

    /** 工作台:单上带队伍 id(bizId),证据快照带队名与队长 id,来源为举报。 */
    @Test
    void staffQueueSeesTeamIdNameAndCaptainId() {
        AuditTaskMapper taskMapper = mock(AuditTaskMapper.class);
        AuditRecordMapper recordMapper = mock(AuditRecordMapper.class);
        AuditTaskServiceImpl audit = new AuditTaskServiceImpl();
        ReflectionTestUtils.setField(audit, "auditTaskMapper", taskMapper);
        ReflectionTestUtils.setField(audit, "auditRecordMapper", recordMapper);
        ReflectionTestUtils.setField(audit, "playTeamMapper", teamMapper);
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team(2));
        when(recordMapper.insertAuditRecord(any())).thenReturn(1);
        when(taskMapper.selectAuditTaskList(any())).thenReturn(Collections.emptyList());
        when(taskMapper.insertAuditTask(any())).thenAnswer(inv -> {
            ((AuditTask) inv.getArgument(0)).setId(12L);
            return 1;
        });
        AuditTask locked = new AuditTask(); locked.setStatus(AuditTask.STATUS_PENDING);
        when(taskMapper.selectAuditTaskByIdForUpdate(12L)).thenReturn(locked);

        assertEquals(Long.valueOf(12L), audit.reportContent(AuditTask.BIZ_TEAM, TEAM_ID, REPORTER_ID, "SPAM"));

        ArgumentCaptor<AuditTask> cap = ArgumentCaptor.forClass(AuditTask.class);
        verify(taskMapper).insertAuditTask(cap.capture());
        AuditTask queued = cap.getValue();
        assertEquals(AuditTask.BIZ_TEAM, queued.getBizType());
        assertEquals(TEAM_ID, queued.getBizId());
        assertEquals("report", queued.getSourceType());
        String snapshot = queued.getSnapshotJson();
        assertTrue(snapshot.contains("\"title\":\"外滩夜行搭子\""), snapshot);
        assertTrue(snapshot.contains("\"leaderMemberId\":7"), snapshot);
    }
}
