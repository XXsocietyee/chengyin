package com.chengyinhub.business.task;

import com.chengyinhub.business.service.album.MeetupAlbumFilePurger;
import com.chengyinhub.business.service.album.MeetupAlbumRetention;
import java.util.Date;
import org.junit.jupiter.api.Test;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class MeetupAlbumPurgeTaskTest {
    @Test
    void eachRoundExpiresOldMeetupPhotosThenDrainsTheQueueWithABatchLimit() {
        MeetupAlbumFilePurger purger = mock(MeetupAlbumFilePurger.class);
        MeetupAlbumRetention retention = mock(MeetupAlbumRetention.class);
        new MeetupAlbumPurgeTask(retention, purger).run();
        var order = org.mockito.Mockito.inOrder(retention, purger);
        order.verify(retention).sweep(any(Date.class), eq(50));
        order.verify(purger).drain(any(Date.class), eq(50));
    }
}
