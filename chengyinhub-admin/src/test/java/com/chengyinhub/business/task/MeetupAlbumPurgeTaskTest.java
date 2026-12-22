package com.chengyinhub.business.task;

import com.chengyinhub.business.service.album.MeetupAlbumFilePurger;
import java.util.Date;
import org.junit.jupiter.api.Test;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class MeetupAlbumPurgeTaskTest {
    @Test
    void eachRoundDrainsTheQueueWithABatchLimit() {
        MeetupAlbumFilePurger purger = mock(MeetupAlbumFilePurger.class);
        new MeetupAlbumPurgeTask(purger).run();
        verify(purger).drain(any(Date.class), eq(50));
    }
}
