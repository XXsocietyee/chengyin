package com.chengyinhub.business.service.album;

import com.chengyinhub.business.mapper.MeetupAlbumMapper;
import java.util.Date;
import org.springframework.stereotype.Component;

/**
 * 账号注销时清掉此人的相册内容,在 AccountDeregistrationServiceImpl.executeOne 的同一事务里调用:
 * 照片(对象键先入删除队列)、别人对这些照片的下架请求与此人的申诉、此人发出的下架请求与额度、此人建的分享链接。
 * 此人的请求曾让别人的照片隐藏的,照片保持隐藏直到客服裁决(只删请求行,不动照片状态)。
 */
@Component
public class MeetupAlbumErasure {
    private final MeetupAlbumMapper mapper;
    private final MeetupAlbumFilePurger purger;

    public MeetupAlbumErasure(MeetupAlbumMapper mapper, MeetupAlbumFilePurger purger) {
        this.mapper = mapper;
        this.purger = purger;
    }

    public void eraseMember(Long memberId, Date now) {
        if (memberId == null || memberId <= 0) return;
        mapper.enqueueMemberPhotoPurges(memberId, now);
        mapper.deleteMemberPhotoTakedowns(memberId);
        mapper.deleteMemberAppeals(memberId);
        mapper.deleteMemberPhotos(memberId);
        mapper.deleteMemberTakedowns(memberId);
        mapper.deleteMemberQuota(memberId);
        mapper.deleteMemberShares(memberId);
        purger.drainAfterCommit();
    }
}
