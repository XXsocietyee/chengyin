package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioReleaseMapper;
import com.chengyinhub.business.mapper.StudioReleaseMapper.Entry;
import com.chengyinhub.business.mapper.StudioReleaseMapper.Pointer;
import com.chengyinhub.business.mapper.StudioReleaseMapper.Switch;
import com.chengyinhub.business.service.safety.SensitiveTextNormalizer;
import com.chengyinhub.common.exception.ServiceException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioReleaseService {
    private final StudioReleaseMapper versions;
    private final StudioChannelService channel;

    public StudioReleaseService(StudioReleaseMapper versions, StudioChannelService channel) {
        this.versions = versions;
        this.channel = channel;
    }

    public record Page(List<Entry> items, boolean hasMore) {}

    public Page mine(long owner, Long before) {
        if (owner <= 0 || (before != null && before <= 0)) throw invalid();
        List<Entry> rows = versions.mine(owner, before);
        return new Page(List.copyOf(rows.subList(0, Math.min(20, rows.size()))), rows.size() > 20);
    }

    public record Journey(UUID submissionId, String digest, List<StudioReleaseMapper.Stage> stages) {}

    public Journey journey(long owner, UUID submission) {
        var entry = info(owner, submission);
        return new Journey(submission, entry.digest(), versions.journey(owner, submission.toString()));
    }

    public Entry info(long owner, UUID submission) {
        if (owner <= 0 || submission == null) throw invalid();
        Entry row = versions.info(owner, submission.toString());
        if (row == null) throw unavailable();
        return row;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Entry listing(long owner, UUID submission, Integer revision, Boolean listed) {
        if (owner <= 0 || submission == null || revision == null || revision < 0 || listed == null) throw invalid();
        int changed = versions.change(owner, submission.toString(), revision, listed);
        Entry row = info(owner, submission);
        if (changed == 0 && (row.listed() != listed ||
                (row.revision() != revision && row.revision() != revision + 1))) {
            throw new ServiceException("发布状态已变化，请刷新", 409);
        }
        return row;
    }

    public Pointer defaultInvite(long owner, UUID submission) {
        if (owner <= 0 || submission == null) throw invalid();
        Pointer pointer = versions.pointer(owner, submission.toString());
        if (pointer == null) throw unavailable();
        return pointer;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Pointer switchDefault(long owner, UUID submission, Integer revision, UUID request, String reason) {
        if (owner <= 0 || submission == null || request == null || revision == null || revision < 0
                || revision == Integer.MAX_VALUE || reason == null) throw invalid();
        String detail = reason.strip();
        if (detail.isBlank() || detail.codePointCount(0, detail.length()) > 200
                || detail.codePoints().anyMatch(Character::isISOControl) || StudioPreviewService.unsafe(detail)
                || SensitiveTextNormalizer.normalize(detail).matches(".*(1[3-9][0-9]{9}|私信|聊天记录|私聊|微信号).*"))
            throw new ServiceException("请写明切换原因，限 200 字，不含联系方式、对话或链接", 400);

        String id = submission.toString(), key = request.toString();
        versions.lockProject(owner, id, UUID.randomUUID().toString());
        Pointer current = defaultInvite(owner, submission);
        Switch change = new Switch(id, revision + 1, detail);
        Switch previous = versions.priorSwitch(owner, key);
        if (previous != null) {
            if (!previous.equals(change)) throw conflict();
            return current;
        }
        if (current.inviteId() == null || current.revision() != revision || id.equals(current.submissionId()))
            throw conflict();
        checkedVersion(id);
        try {
            if (versions.recordSwitch(owner, current.inviteId(), change, key) != 1) throw unavailable();
        } catch (DuplicateKeyException reused) {
            throw conflict();
        }
        if (versions.advance(owner, current.inviteId(), revision) != 1) throw conflict();
        return defaultInvite(owner, submission);
    }

    @Transactional(rollbackFor = Exception.class)
    public StudioChannelService.View launchDefault(long member, UUID invite, Long team, UUID request) {
        if (member <= 0 || invite == null || team == null || team <= 0 || request == null) throw invalid();
        String selected = versions.invitedForUpdate(invite.toString());
        if (selected == null) throw unavailable();
        // Resolve only at start. The channel pins the concrete submission in its existing room.
        return launch(member, UUID.fromString(selected), team, request);
    }

    // A share code only identifies the frozen release. The normal team membership,
    // captain, channel and room checks still apply. Never return the author file.
    @Transactional(rollbackFor = Exception.class)
    public StudioChannelService.View launch(long member, UUID submission, Long team, UUID request) {
        if (member <= 0 || submission == null || team == null || team <= 0 || request == null) throw invalid();
        var version = checkedVersion(submission.toString());
        return channel.startRelease(member, team, request, version.document().getBytes(StandardCharsets.UTF_8), submission);
    }

    private StudioReleaseMapper.Approved checkedVersion(String id) {
        var version = versions.listedForUpdate(id);
        if (version == null || !CanonicalDigest.sha256Hex(version.document()).equals(version.digest()))
            throw unavailable();
        return version;
    }

    private static ServiceException conflict() { return new ServiceException("默认邀请或请求已变化，请刷新", 409); }
    private static ServiceException invalid() { return new ServiceException("版本参数无效", 400); }
    private static ServiceException unavailable() { return new ServiceException("版本不可用", 404); }
}
