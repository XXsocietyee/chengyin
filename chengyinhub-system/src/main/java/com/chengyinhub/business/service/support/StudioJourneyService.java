package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.common.exception.ServiceException;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Voluntary client reports only. No player, text, per-device counters or completion claims. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioJourneyService {
    private final PlayTeamMapper teams;
    private final StudioChannelService games;
    private final StudioReleaseRunMapper runs;

    public StudioJourneyService(PlayTeamMapper teams, StudioChannelService games, StudioReleaseRunMapper runs) {
        this.teams = teams;
        this.games = games;
        this.runs = runs;
    }

    public record Report(Long teamId, UUID roomId, Integer revision, Integer scene, String kind, Boolean consent) {}
    public record Receipt(UUID roomId, int revision, int scene, String kind) {}

    @Transactional(rollbackFor = Exception.class)
    public Receipt report(Long member, Report input) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
        if (input == null || input.teamId() == null || input.teamId() <= 0 || input.roomId() == null
                || input.scene() == null || input.scene() < 1 || input.scene() > 128
                || input.revision() == null || input.revision() < 0 || input.kind() == null
                || !Boolean.TRUE.equals(input.consent())) throw new ServiceException("自愿报告参数无效", 400);
        int hint = switch (input.kind()) {
            case "HINT_1" -> 1;
            case "HINT_2" -> 2;
            case "EXIT" -> 0;
            default -> throw new ServiceException("未知报告类型", 400);
        };

        // Same team lock as answer, then the existing member, channel and roster checks.
        if (teams.selectPlayTeamByIdForUpdate(input.teamId()) == null) throw new ServiceException("试局不可用", 404);
        var view = games.state(member, input.teamId());
        String room = input.roomId().toString();
        if (view.finished() || view.releaseId() == null || !room.equals(view.roomId())
                || view.revision() != input.revision() || view.scene() != input.scene())
            throw new ServiceException("场次已变化或未启用报告", 409);
        var ref = view.publication();
        String release = ref == null ? view.releaseId() :
                runs.publishedRelease(room, ref.workId(), ref.revision(), view.releaseId());
        if (release == null || !input.scene().equals(runs.observedStage(release, room, input.scene())))
            throw new ServiceException("场次已变化或未启用报告", 409);

        // A retry can only raise the room's highest level or set the same one-bit intent.
        // Never return another player's action or whether this was the first report.
        runs.report(release, room, view.scene(), hint, hint == 0 ? 1 : 0);
        return new Receipt(input.roomId(), view.revision(), view.scene(), input.kind());
    }
}
