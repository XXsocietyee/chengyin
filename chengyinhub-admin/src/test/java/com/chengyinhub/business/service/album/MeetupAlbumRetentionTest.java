package com.chengyinhub.business.service.album;

import com.chengyinhub.business.domain.MeetupAlbumPhoto;
import com.chengyinhub.business.mapper.MeetupAlbumMapper;
import java.util.Date;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class MeetupAlbumRetentionTest {
    private final MeetupAlbumMapper mapper = mock(MeetupAlbumMapper.class);

    @Test
    void expiredPhotosGoToThePurgeQueueAfterThirtyDays() {
        MeetupAlbumPhoto photo = new MeetupAlbumPhoto();
        photo.setId(7L);
        photo.setObjectKey("upload/k7.jpg");
        when(mapper.selectExpiredPhotoIds(any(), eq(0L), eq(50))).thenReturn(List.of(7L, 8L));
        when(mapper.selectExpiredPhotoForUpdate(eq(7L), any())).thenReturn(photo);
        when(mapper.selectExpiredPhotoForUpdate(eq(8L), any())).thenReturn(null); // 另一台服务器已处理
        when(mapper.deletePhoto(7L)).thenReturn(1);
        Date now = new Date();

        assertEquals(1, new MeetupAlbumRetention(mapper).sweep(now, 50).moved());

        var order = inOrder(mapper);
        order.verify(mapper).markEndedActivities(now);
        order.verify(mapper).unmarkRestoredActivities();
        ArgumentCaptor<Date> cutoff = ArgumentCaptor.forClass(Date.class);
        order.verify(mapper).selectExpiredPhotoIds(cutoff.capture(), eq(0L), eq(50));
        assertEquals(30L * 24 * 3600_000L, now.getTime() - cutoff.getValue().getTime(), "保留 30 天");
        order.verify(mapper).enqueuePurge("upload/k7.jpg", now);
        order.verify(mapper).deletePhoto(7L);
        verify(mapper, never()).deletePhoto(8L);
        verify(mapper, never()).enqueuePurge(eq("upload/k8.jpg"), any());
    }

    private static MeetupAlbumPhoto photo(long id) {
        MeetupAlbumPhoto p = new MeetupAlbumPhoto();
        p.setId(id);
        p.setObjectKey("upload/k" + id + ".jpg");
        return p;
    }

    /** 3 张到期,第 1 张失败:另两张照样入队;下一轮(同样从头排)仍越过它。 */
    @Test
    void firstPhotoFailingDoesNotBlockTheOthersNorTheNextRound() {
        when(mapper.selectExpiredPhotoIds(any(), eq(0L), anyInt())).thenReturn(List.of(1L, 2L, 3L));
        when(mapper.selectExpiredPhotoIds(any(), eq(3L), anyInt())).thenReturn(List.of());
        for (long id = 1; id <= 3; id++) {
            when(mapper.selectExpiredPhotoForUpdate(eq(id), any())).thenReturn(photo(id));
            when(mapper.deletePhoto(id)).thenReturn(1);
        }
        org.mockito.Mockito.doThrow(new IllegalStateException("broken")).when(mapper).enqueuePurge(eq("upload/k1.jpg"), any());
        MeetupAlbumRetention retention = new MeetupAlbumRetention(mapper);
        for (int round = 1; round <= 2; round++) {
            MeetupAlbumRetention.Result r = retention.sweep(new Date(), 50);
            assertEquals(2, r.moved(), "round " + round);
            assertEquals(1, r.failed(), "round " + round);
        }
        verify(mapper, org.mockito.Mockito.times(2)).enqueuePurge(eq("upload/k2.jpg"), any());
        verify(mapper, org.mockito.Mockito.times(2)).enqueuePurge(eq("upload/k3.jpg"), any());
        verify(mapper, never()).deletePhoto(1L);
    }

    /** 坏照片不占配额:批量 2、第 1 张失败,本轮往后再取,仍删满 2 张。 */
    @Test
    void failingPhotoDoesNotUseUpTheBatch() {
        when(mapper.selectExpiredPhotoIds(any(), eq(0L), eq(2))).thenReturn(List.of(1L, 2L));
        when(mapper.selectExpiredPhotoIds(any(), eq(2L), eq(1))).thenReturn(List.of(3L));
        for (long id = 1; id <= 3; id++) {
            when(mapper.selectExpiredPhotoForUpdate(eq(id), any())).thenReturn(photo(id));
            when(mapper.deletePhoto(id)).thenReturn(1);
        }
        when(mapper.selectExpiredPhotoForUpdate(eq(1L), any())).thenThrow(new IllegalStateException("broken"));
        MeetupAlbumRetention.Result r = new MeetupAlbumRetention(mapper).sweep(new Date(), 2);
        assertEquals(2, r.moved());
        assertEquals(1, r.failed());
        verify(mapper).deletePhoto(3L);
    }
}
