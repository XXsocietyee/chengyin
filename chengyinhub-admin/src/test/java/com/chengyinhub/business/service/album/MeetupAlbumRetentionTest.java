package com.chengyinhub.business.service.album;

import com.chengyinhub.business.domain.MeetupAlbumPhoto;
import com.chengyinhub.business.mapper.MeetupAlbumMapper;
import java.util.Date;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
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
        when(mapper.selectExpiredPhotoIds(any(), eq(50))).thenReturn(List.of(7L, 8L));
        when(mapper.selectExpiredPhotoForUpdate(eq(7L), any())).thenReturn(photo);
        when(mapper.selectExpiredPhotoForUpdate(eq(8L), any())).thenReturn(null); // 另一台服务器已处理
        when(mapper.deletePhoto(7L)).thenReturn(1);
        Date now = new Date();

        assertEquals(1, new MeetupAlbumRetention(mapper).sweep(now, 50));

        var order = inOrder(mapper);
        order.verify(mapper).markEndedActivities(now);
        order.verify(mapper).unmarkRestoredActivities();
        ArgumentCaptor<Date> cutoff = ArgumentCaptor.forClass(Date.class);
        order.verify(mapper).selectExpiredPhotoIds(cutoff.capture(), eq(50));
        assertEquals(30L * 24 * 3600_000L, now.getTime() - cutoff.getValue().getTime(), "保留 30 天");
        order.verify(mapper).enqueuePurge("upload/k7.jpg", now);
        order.verify(mapper).deletePhoto(7L);
        verify(mapper, never()).deletePhoto(8L);
        verify(mapper, never()).enqueuePurge(eq("upload/k8.jpg"), any());
    }
}
