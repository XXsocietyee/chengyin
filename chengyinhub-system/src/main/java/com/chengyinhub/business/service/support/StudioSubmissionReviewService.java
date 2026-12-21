package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper.Detail;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper.Entry;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper.Receipt;
import com.chengyinhub.common.exception.ServiceException;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioSubmissionReviewService {
    private static final int PAGE_SIZE = 20;
    private final StudioSubmissionReviewMapper mapper;

    private final StudioAdaptationOrigin origins;

    public StudioSubmissionReviewService(StudioSubmissionReviewMapper mapper, StudioAdaptationOrigin origins) {
        this.mapper = mapper;
        this.origins = origins;
    }

    public record QueuePage(List<Entry> items, String nextBeforeId) {}
    public record Decision(String submissionId, String digest, String requestId, String status, String feedback) {}

    public QueuePage queue(Long reviewer, Long beforeId) {
        requireReviewer(reviewer);
        if (beforeId != null && beforeId <= 0) throw new ServiceException("分页参数无效", 400);
        var rows = mapper.queue(beforeId, PAGE_SIZE + 1);
        if (rows.size() <= PAGE_SIZE) return new QueuePage(List.copyOf(rows), null);
        return new QueuePage(List.copyOf(rows.subList(0, PAGE_SIZE)), Long.toString(rows.get(PAGE_SIZE - 1).id()));
    }

    public record ReviewDetail(String submissionId, int version, java.time.LocalDateTime submittedAt,
                               String digest, String document, StudioAdaptationService.Credit source) {}

    public ReviewDetail detail(Long reviewer, String submissionId) {
        requireReviewer(reviewer);
        Detail row = mapper.pending(uuid(submissionId), false);
        if (row == null) throw new ServiceException("待审作品不存在", 404);
        verifyDocument(row);
        return new ReviewDetail(row.submissionId(), row.version(), row.submittedAt(), row.digest(), row.document(),
                origins.requireSubmission(row.owner(), UUID.fromString(row.submissionId())));
    }

    /** 只结束此版本的送审记录。撤回和其他审核员的结论都不能被覆盖。 */
    @Transactional
    public Receipt decide(Long reviewer, Decision decision) {
        requireReviewer(reviewer);
        if (decision == null || !("APPROVED".equals(decision.status()) || "REJECTED".equals(decision.status()))
                || decision.digest() == null || !decision.digest().matches("[0-9a-f]{64}")) {
            throw new ServiceException("审核参数无效", 400);
        }
        String submission = uuid(decision.submissionId());
        String request = uuid(decision.requestId());
        String feedback = decision.feedback() == null ? "" : decision.feedback().strip();
        if (feedback.codePointCount(0, feedback.length()) > 1000
                || feedback.codePoints().anyMatch(c -> Character.isISOControl(c) && c != '\n' && c != '\r')) {
            throw new ServiceException("审核意见格式无效或超过 1000 字", 400);
        }
        if ("REJECTED".equals(decision.status()) && feedback.isEmpty()) {
            throw new ServiceException("请说明退回原因", 400);
        }

        var expected = new Receipt(submission, decision.digest(), decision.status(), feedback.isEmpty() ? null : feedback);
        var pending = mapper.pending(submission, true);
        var prior = mapper.receipt(reviewer, request);
        if (prior != null) {
            if (prior.equals(expected)) return prior;
            throw conflict();
        }
        if (pending == null || !expected.digest().equals(pending.digest())) throw conflict();
        verifyDocument(pending);
        if ("APPROVED".equals(expected.status()))
            origins.requireSubmission(pending.owner(), UUID.fromString(pending.submissionId()));
        try {
            if (mapper.decide(reviewer, request, submission, expected.digest(), expected.status(), expected.feedback()) != 1) {
                throw conflict();
            }
        } catch (DuplicateKeyException reusedRequest) {
            throw conflict();
        }
        return expected;
    }

    private static void verifyDocument(Detail row) {
        if (row.document() == null || !CanonicalDigest.sha256Hex(row.document()).equals(row.digest())) {
            throw new ServiceException("送审副本校验失败", 409);
        }
    }

    private static String uuid(String value) {
        if (value != null && value.length() == 36) {
            try {
                String canonical = UUID.fromString(value).toString();
                if (canonical.equalsIgnoreCase(value)) return canonical;
            } catch (IllegalArgumentException invalid) {
                throw new ServiceException("编号无效", 400);
            }
        }
        throw new ServiceException("编号无效", 400);
    }

    private static void requireReviewer(Long reviewer) {
        if (reviewer == null || reviewer <= 0) throw new ServiceException("请先登录后台", 401);
    }

    private static ServiceException conflict() {
        return new ServiceException("送审状态或请求不匹配，请刷新队列", 409);
    }
}
