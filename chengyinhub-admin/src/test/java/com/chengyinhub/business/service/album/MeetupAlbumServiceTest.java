package com.chengyinhub.business.service.album;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.domain.MeetupAlbumPhoto;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.MeetupAlbumMapper;
import java.util.Date;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.slf4j.LoggerFactory;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 相册规则的快速单测(Mapper 为替身);SQL 口径本身在 MeetupAlbumMySqlIT 对真库断言。 */
class MeetupAlbumServiceTest {
    static final long ACT = 9_100L;
    static final long HOST = 7_710_001L;
    static final long ALICE = 7_710_011L;
    static final long CAROL = 7_710_033L;
    static final long BLOCKED = 7_710_099L;

    private final MeetupAlbumMapper mapper = mock(MeetupAlbumMapper.class);
    private final ImBlockMapper blocks = mock(ImBlockMapper.class);
    private final BusinessAuditEventMapper audits = mock(BusinessAuditEventMapper.class);
    private final MeetupAlbumFiles files = mock(MeetupAlbumFiles.class);
    private final MeetupAlbumFilePurger purger = mock(MeetupAlbumFilePurger.class);
    private final MeetupAlbumService service = new MeetupAlbumService(mapper, blocks, audits, files, purger);
    private ListAppender<ILoggingEvent> logs;

    @BeforeEach
    void setUp() {
        when(mapper.selectActivityHost(ACT)).thenReturn(HOST);
        when(mapper.isParticipant(eq(ACT), anyLong())).thenReturn(false);
        when(mapper.isParticipant(ACT, ALICE)).thenReturn(true);
        when(mapper.isParticipant(ACT, CAROL)).thenReturn(true);
        when(mapper.isParticipant(ACT, BLOCKED)).thenReturn(true);
        when(blocks.existsBetween(anyLong(), anyLong())).thenReturn(0);
        when(blocks.existsBetween(BLOCKED, ALICE)).thenReturn(1);
        when(blocks.existsBetween(ALICE, BLOCKED)).thenReturn(1);
        when(files.previewUrl(any())).thenAnswer(c -> "https://files.test/preview?k=" + c.getArgument(0));
        when(files.originalUrl(any())).thenAnswer(c -> "https://files.test/original?k=" + c.getArgument(0));
        when(audits.insertBusinessAuditEvent(any())).thenReturn(1);
        logs = new ListAppender<>();
        logs.start();
        ((Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME)).addAppender(logs);
    }

    @AfterEach
    void tearDown() {
        ((Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME)).detachAppender(logs);
    }

    private static MeetupAlbumPhoto photo(long id, long photographer, String state, String review) {
        MeetupAlbumPhoto p = new MeetupAlbumPhoto();
        p.setId(id);
        p.setActivityId(ACT);
        p.setPhotographerMemberId(photographer);
        p.setObjectKey("upload/" + "a".repeat(31) + id % 10 + ".jpg");
        p.setState(state);
        p.setReviewStatus(review);
        p.setWidth(10);
        p.setHeight(10);
        p.setCreateTime(new Date());
        return p;
    }

    private static String err(Runnable action) {
        return assertThrows(MeetupAlbumException.class, action::run).getErr();
    }

    @Test
    void onlyThePhotographerGetsTheFullFile() {
        when(mapper.selectAlbumPage(eq(ACT), anyLong(), anyInt(), anyInt()))
                .thenReturn(List.of(photo(1, ALICE, "VISIBLE", "NONE")));
        Map<?, ?> forCarol = (Map<?, ?>) ((List<?>) service.list(CAROL, ACT, 1, 20).get("rows")).get(0);
        assertFalse(forCarol.containsKey("originalUrl"), "别人只拿缩小版");
        assertTrue(((String) forCarol.get("previewUrl")).contains("preview"));
        Map<?, ?> forHost = (Map<?, ?>) ((List<?>) service.list(HOST, ACT, 1, 20).get("rows")).get(0);
        assertFalse(forHost.containsKey("originalUrl"), "主办方也只拿缩小版");
        assertEquals(true, forHost.get("canDelete"));
        Map<?, ?> forAlice = (Map<?, ?>) ((List<?>) service.list(ALICE, ACT, 1, 20).get("rows")).get(0);
        assertTrue(((String) forAlice.get("originalUrl")).contains("original"));
    }

    @Test
    void strangerIsRefusedWithTheSameAnswerAsAMissingMeetup() {
        MeetupAlbumException stranger = assertThrows(MeetupAlbumException.class, () -> service.list(5L, ACT, 1, 20));
        MeetupAlbumException missing = assertThrows(MeetupAlbumException.class, () -> service.list(5L, 404L, 1, 20));
        assertEquals("ALBUM_NOT_ALLOWED", stranger.getErr());
        assertEquals(stranger.getErr(), missing.getErr());
        assertEquals(stranger.getMessage(), missing.getMessage());
        verify(mapper, never()).selectAlbumPage(any(), any(), anyInt(), anyInt());
    }

    @Test
    void blockedPersonCannotActOnThePhotoOfTheOther() {
        when(mapper.selectPhotoForUpdate(1L)).thenReturn(photo(1, ALICE, "VISIBLE", "NONE"));
        assertEquals("PHOTO_NOT_FOUND", err(() -> service.takedown(BLOCKED, 1L)));
        assertEquals("PHOTO_NOT_FOUND", err(() -> service.delete(BLOCKED, 1L)));
        verify(mapper, never()).hidePhoto(anyLong(), any());
    }

    @Test
    void takedownHidesAtOnceAndNoAnswerOrLogNamesTheRequester() {
        when(mapper.selectPhotoForUpdate(1L)).thenReturn(photo(1, ALICE, "VISIBLE", "NONE"));
        when(mapper.consumeQuota(CAROL, ACT, MeetupAlbumService.TAKEDOWN_LIMIT)).thenReturn(1);
        Map<String, Object> answer = service.takedown(CAROL, 1L);
        assertEquals(Map.of("photoId", "1", "accepted", true), answer);
        var order = inOrder(mapper);
        order.verify(mapper).consumeQuota(CAROL, ACT, MeetupAlbumService.TAKEDOWN_LIMIT);
        order.verify(mapper).insertTakedown(eq(1L), eq(ACT), eq(CAROL), any());
        order.verify(mapper).hidePhoto(eq(1L), any());
        for (ILoggingEvent event : logs.list) {
            assertFalse(event.getFormattedMessage().contains(String.valueOf(CAROL)), event.getFormattedMessage());
        }
    }

    @Test
    void repeatedRequestCountsOnceAndDoesNotHideARestoredPhotoAgain() {
        when(mapper.selectPhotoForUpdate(1L)).thenReturn(photo(1, ALICE, "VISIBLE", "RESTORED"));
        when(mapper.hasTakedown(1L, CAROL)).thenReturn(true);
        assertEquals(true, service.takedown(CAROL, 1L).get("accepted"));
        verify(mapper, never()).consumeQuota(anyLong(), anyLong(), anyInt());
        verify(mapper, never()).hidePhoto(anyLong(), any());
    }

    @Test
    void perPersonLimit() {
        when(mapper.selectPhotoForUpdate(1L)).thenReturn(photo(1, ALICE, "VISIBLE", "NONE"));
        when(mapper.consumeQuota(CAROL, ACT, MeetupAlbumService.TAKEDOWN_LIMIT)).thenReturn(0);
        assertEquals("TAKEDOWN_LIMIT", err(() -> service.takedown(CAROL, 1L)));
        verify(mapper, never()).hidePhoto(anyLong(), any());
        verify(mapper, never()).insertTakedown(anyLong(), anyLong(), anyLong(), any());
    }

    @Test
    void ownPhotoTakedownIsRefusedAndHiddenPhotoIsInvisibleToHost() {
        when(mapper.selectPhotoForUpdate(1L)).thenReturn(photo(1, ALICE, "HIDDEN", "PENDING"));
        assertEquals("OWN_PHOTO", err(() -> service.takedown(ALICE, 1L)));
        assertEquals("PHOTO_NOT_FOUND", err(() -> service.delete(HOST, 1L)), "主办方看不到被隐藏的照片");
    }

    @Test
    void supportDecisionIsAuditedWithoutTheRequester() {
        when(mapper.selectPhotoForUpdate(1L)).thenReturn(photo(1, ALICE, "HIDDEN", "PENDING"));
        when(mapper.decidePhoto(eq(1L), any(), any(), any(), any(), any())).thenReturn(1);
        service.decide(1L, "RESTORE", "经核实无问题", 3L, "support");
        ArgumentCaptor<BusinessAuditEvent> audit = ArgumentCaptor.forClass(BusinessAuditEvent.class);
        verify(audits).insertBusinessAuditEvent(audit.capture());
        BusinessAuditEvent row = audit.getValue();
        assertEquals("MEETUP_ALBUM", row.getDomainType());
        assertEquals("ALBUM_PHOTO_RESTORE", row.getAction());
        assertEquals(BusinessAuditEvent.ACTOR_TYPE_SYS_USER, row.getActorType());
        assertEquals("经核实无问题", row.getReason());
        String all = row.getBeforeJson() + row.getAfterJson() + row.getReason() + row.getRequestId();
        assertFalse(all.contains(String.valueOf(CAROL)));
        verify(mapper, never()).selectTakedownRequests(anyLong());
        assertEquals("PARAM_INVALID", err(() -> service.decide(1L, "RESTORE", " ", 3L, "support")), "理由必填");
        assertEquals("PARAM_INVALID", err(() -> service.decide(1L, "UNHIDE", "x", 3L, "support")));
    }

    @Test
    void shareOpenGivesOneAnswerForEveryFailure() {
        assertEquals("SHARE_UNAVAILABLE", err(() -> service.openShare(5L, "short")));
        assertEquals("SHARE_UNAVAILABLE", err(() -> service.openShare(5L, "B".repeat(43))));
        assertEquals("SHARE_NOT_ALLOWED", err(() -> service.createShare(ALICE, ACT, 24)));
        assertEquals("PARAM_INVALID", err(() -> service.createShare(HOST, ACT, 0)));
        assertEquals("PARAM_INVALID", err(() -> service.createShare(HOST, ACT, MeetupAlbumService.MAX_SHARE_HOURS + 1)));
    }

    @Test
    void accountErasureRemovesEverythingAndQueuesFilesFirst() {
        MeetupAlbumFilePurger realPurger = mock(MeetupAlbumFilePurger.class);
        MeetupAlbumErasure erasure = new MeetupAlbumErasure(mapper, realPurger);
        Date now = new Date();
        erasure.eraseMember(ALICE, now);
        var order = inOrder(mapper, realPurger);
        order.verify(mapper).enqueueMemberPhotoPurges(ALICE, now);
        order.verify(mapper).deleteMemberPhotoTakedowns(ALICE);
        order.verify(mapper).deleteMemberAppeals(ALICE);
        order.verify(mapper).deleteMemberPhotos(ALICE);
        order.verify(mapper).deleteMemberTakedowns(ALICE);
        order.verify(mapper).deleteMemberQuota(ALICE);
        order.verify(mapper).deleteMemberShares(ALICE);
        order.verify(realPurger).drainAfterCommit();
    }

    @Test
    void purgerRetriesLaterWhenStorageFails() {
        MeetupAlbumFilePurger real = new MeetupAlbumFilePurger(mapper, files);
        when(mapper.selectDuePurges(any(), anyInt())).thenReturn(List.of(
                Map.of("id", 1L, "objectKey", "upload/k1.jpg", "attemptCount", 0),
                Map.of("id", 2L, "objectKey", "upload/k2.jpg", "attemptCount", 3)));
        when(mapper.claimPurge(anyLong(), any(), any())).thenReturn(1);
        org.mockito.Mockito.doThrow(new IllegalStateException("down")).when(files).delete("upload/k2.jpg");
        assertEquals(1, real.drain(new Date()));
        verify(mapper).markPurgeDone(eq(1L), any());
        verify(mapper).deferPurge(eq(2L), any(), any());
        verify(mapper, never()).markPurgeDone(eq(2L), any());
    }

    /** 另一台服务器先领走的行(条件 UPDATE 返回 0)本轮跳过,不会两边同时删同一个对象。 */
    @Test
    void purgerSkipsRowsClaimedByAnotherServerAndClampsTheBatch() {
        MeetupAlbumFilePurger real = new MeetupAlbumFilePurger(mapper, files);
        when(mapper.selectDuePurges(any(), anyInt())).thenReturn(List.of(
                Map.of("id", 1L, "objectKey", "upload/k1.jpg", "attemptCount", 0),
                Map.of("id", 2L, "objectKey", "upload/k2.jpg", "attemptCount", 0)));
        when(mapper.claimPurge(eq(1L), any(), any())).thenReturn(0);
        when(mapper.claimPurge(eq(2L), any(), any())).thenReturn(1);
        assertEquals(1, real.drain(new Date(), 5000));
        verify(files, never()).delete("upload/k1.jpg");
        verify(files).delete("upload/k2.jpg");
        verify(mapper).selectDuePurges(any(), eq(200));
    }

    /** 落库时先锁场次行再计数:两次同时上传不会一起越过每人上限。 */
    @Test
    void uploadCountsUnderTheActivityRowLock() {
        when(mapper.lockActivityForUpdate(ACT)).thenReturn(ACT);
        when(mapper.countPhotosByPhotographer(ACT, ALICE)).thenReturn(MeetupAlbumService.UPLOAD_LIMIT - 1);
        when(mapper.insertPhoto(any())).thenAnswer(c -> { ((MeetupAlbumPhoto) c.getArgument(0)).setId(5L); return 1; });
        service.createPhoto(ALICE, ACT, null, "upload/k.jpg", "image/jpeg", 1, 1, 1);
        var order = inOrder(mapper);
        order.verify(mapper).lockActivityForUpdate(ACT);
        order.verify(mapper).countPhotosByPhotographer(ACT, ALICE);
        order.verify(mapper).insertPhoto(any());

        when(mapper.countPhotosByPhotographer(ACT, ALICE)).thenReturn(MeetupAlbumService.UPLOAD_LIMIT);
        assertEquals("UPLOAD_LIMIT", err(() -> service.createPhoto(ALICE, ACT, null, "upload/k2.jpg", "image/jpeg", 1, 1, 1)));
        when(mapper.lockActivityForUpdate(ACT)).thenReturn(null);
        assertEquals("ALBUM_NOT_ALLOWED", err(() -> service.createPhoto(ALICE, ACT, null, "upload/k3.jpg", "image/jpeg", 1, 1, 1)));
    }
}
