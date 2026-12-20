package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioSignalReportMapper;
import com.chengyinhub.business.mapper.StudioSignalReportMapper.Receipt;
import com.chengyinhub.business.mapper.StudioSignalReportMapper.Ticket;
import com.chengyinhub.common.exception.ServiceException;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Reports are tied to a delivered room signal, not a chat message. Review never changes gameplay or IM. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioSignalReportService {
    public record Report(Long teamId, UUID roomId, UUID signalId, String reason, UUID requestId) {}
    public record Decision(UUID reportId, String status, UUID requestId) {}
    public record Page(List<Ticket> items, boolean hasMore) {}
    private static final Set<String> REASONS = Set.of("SPAM", "HARASSMENT", "INAPPROPRIATE");
    private final StudioChannelService channel;
    private final StudioSignalReportMapper mapper;

    public StudioSignalReportService(StudioChannelService channel, StudioSignalReportMapper mapper) {
        this.channel = channel;
        this.mapper = mapper;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Receipt report(Long member, Report input) {
        if (input == null || input.requestId() == null || input.reason() == null || !REASONS.contains(input.reason()))
            throw new ServiceException("举报参数无效", 400);
        // Serialize with starts and roster changes through the same team row lock as signal().
        var evidence = channel.receivedSignal(member, input.teamId(), input.roomId(), input.signalId(), true);
        String room = input.roomId().toString(), signal = input.signalId().toString(), request = input.requestId().toString();
        Receipt old = mapper.receipt(member, input.teamId(), room, signal);
        String prior = mapper.submitted(member, request);
        if (prior != null && (old == null || !prior.equals(old.reportId()))) throw conflict();
        if (old != null) {
            if (!input.reason().equals(old.reason())) throw conflict();
            return old;
        }
        Receipt receipt = new Receipt(UUID.randomUUID().toString(), room, signal, input.reason(), "PENDING");
        try {
            if (mapper.insert(receipt, member, input.teamId(), request, evidence.sender(), evidence.kind(),
                    evidence.scene(), evidence.sentAt()) != 1) throw conflict();
        } catch (DuplicateKeyException duplicate) {
            throw conflict();
        }
        return receipt;
    }

    public Receipt status(Long member, Long teamId, UUID roomId, UUID signalId) {
        channel.receivedSignal(member, teamId, roomId, signalId, false);
        Receipt receipt = mapper.receipt(member, teamId, roomId.toString(), signalId.toString());
        if (receipt == null) throw new ServiceException("举报不可用", 404);
        return receipt;
    }

    public Page queue(Long reviewer, Long before) {
        requireReviewer(reviewer);
        if (before != null && before <= 0) throw new ServiceException("分页参数无效", 400);
        List<Ticket> rows = mapper.queue(before);
        return new Page(List.copyOf(rows.subList(0, Math.min(20, rows.size()))), rows.size() > 20);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Ticket decide(Long reviewer, Decision input) {
        requireReviewer(reviewer);
        if (input == null || input.requestId() == null || input.reportId() == null
                || !("UPHELD".equals(input.status()) || "DISMISSED".equals(input.status())))
            throw new ServiceException("审核参数无效", 400);
        String request = input.requestId().toString(), report = input.reportId().toString();
        try {
            mapper.decide(reviewer, request, report, input.status());
        } catch (DuplicateKeyException duplicate) {
            throw conflict();
        }
        Ticket actual = mapper.decided(reviewer, request);
        if (actual == null || !report.equals(actual.reportId()) || !input.status().equals(actual.status()))
            throw conflict();
        return actual;
    }

    private static void requireReviewer(Long reviewer) {
        if (reviewer == null || reviewer <= 0) throw new ServiceException("无审核权限", 403);
    }

    private static ServiceException conflict() {
        return new ServiceException("举报状态已变化，请刷新", 409);
    }
}
