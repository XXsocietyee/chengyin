package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.common.exception.ServiceException;
import java.util.HashSet;
import java.util.List;
import java.util.function.Supplier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

/** A scene names an author's reviewed object. The player supplies only the room cursor. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioClipBinding {
    private final StudioClipSource clips;
    private final StudioSubmissionMapper originals;

    public StudioClipBinding(StudioClipSource clips, StudioSubmissionMapper originals) {
        this.clips = clips;
        this.originals = originals;
    }

    List<StudioClipSource.Ref> owned(Long member) { return clips.owned(member); }

    void require(Long owner, String document) {
        var checked = new HashSet<StudioClipSource.Ref>();
        int index = 0;
        for (var scene : StudioPreviewService.frozenScenes(document)) {
            index++;
            if (!StudioPreviewService.isClip(scene)) continue;
            var ref = StudioPreviewService.clipRef(scene);
            if (ref == null) throw unavailable();
            if (checked.add(ref)) {
                try {
                    clips.require(owner, ref);
                } catch (ServiceException e) {
                    if (!Integer.valueOf(404).equals(e.getCode())) throw e;
                    throw new ServiceException("第 " + index + " 场音视频不可用，请重新选择本人已审素材", 422);
                }
            }
        }
    }

    record Grant(long owner, StudioChannelService.ClipStage stage) {}

    StudioClipSource.Chunk read(Supplier<Grant> authorize, long offset) {
        var grant = authorize.get();
        var cursor = grant.stage();
        var copy = originals.layoutSource(grant.owner(), cursor.submission());
        if (copy == null || copy.document() == null || !cursor.digest().equals(copy.digest())
                || !copy.digest().equals(CanonicalDigest.sha256Hex(copy.document()))) throw unavailable();
        var frozen = StudioPreviewService.frozenScenes(copy.document()).path(cursor.scene() - 1);
        if (!cursor.source().equals(frozen)) throw unavailable();
        var ref = StudioPreviewService.clipRef(frozen);
        if (ref == null) throw unavailable();
        var chunk = clips.read(grant.owner(), ref, offset);
        // No team, work or object lock is held while remote storage is in flight.
        if (!grant.equals(authorize.get())) throw unavailable();
        return chunk;
    }

    private static ServiceException unavailable() { return new ServiceException("当前场次音视频不可用", 404); }
}
