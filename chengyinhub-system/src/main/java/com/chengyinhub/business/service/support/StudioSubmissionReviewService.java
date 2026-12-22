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

    /**
     * {@code reopened}: an accepted appeal put the version back into review. {@code returnedByMe}: the caller
     * returned it before and therefore cannot decide it now. No reviewer identity is exposed.
     */
    public record QueueItem(long id, String submissionId, int version, java.time.LocalDateTime submittedAt,
                            boolean reopened, boolean returnedByMe) {}
    public record QueuePage(List<QueueItem> items, String nextBeforeId) {}
    public static final int REOPENED_BY_ME = 423;
    /** {@code notes} is optional. Old clients send the five original fields only. */
    public record Decision(String submissionId, String digest, String requestId, String status, String feedback,
                           List<NoteInput> notes) {
        public Decision(String submissionId, String digest, String requestId, String status, String feedback) {
            this(submissionId, digest, requestId, status, feedback, null);
        }
    }

    /** {@code start} and {@code length} count Unicode code points of one text field of one scene. */
    public record NoteInput(String sceneId, String field, Integer start, Integer length, String note) {}

    static final int MAX_NOTES = 128, MAX_MARK = 200, MAX_NOTE = 300;
    static final java.util.Set<String> NOTE_FIELDS = java.util.Set.of("prompt", "items", "payoff", "hint", "clueA", "clueB");
    private static final com.fasterxml.jackson.databind.ObjectMapper JSON = new com.fasterxml.jackson.databind.ObjectMapper();

    public QueuePage queue(Long reviewer, Long beforeId) {
        requireReviewer(reviewer);
        if (beforeId != null && beforeId <= 0) throw new ServiceException("分页参数无效", 400);
        var rows = mapper.queue(beforeId, PAGE_SIZE + 1);
        var page = rows.subList(0, Math.min(PAGE_SIZE, rows.size()));
        var returned = new java.util.HashMap<String, Long>();
        if (!page.isEmpty()) {
            var found = mapper.reopenedIn(page.stream().map(Entry::submissionId).toList());
            if (found != null) for (var r : found) returned.put(r.submissionId(), r.reviewerId());
        }
        var items = page.stream().map(e -> new QueueItem(e.id(), e.submissionId(), e.version(), e.submittedAt(),
                returned.containsKey(e.submissionId()), reviewer.equals(returned.get(e.submissionId())))).toList();
        return new QueuePage(items, rows.size() > PAGE_SIZE ? Long.toString(rows.get(PAGE_SIZE - 1).id()) : null);
    }

    public record ReviewDetail(String submissionId, int version, java.time.LocalDateTime submittedAt,
                               String digest, String document, StudioAdaptationService.Credit source,
                               boolean reopened, boolean returnedByMe) {}

    public ReviewDetail detail(Long reviewer, String submissionId) {
        requireReviewer(reviewer);
        Detail row = mapper.pending(uuid(submissionId), false);
        if (row == null) throw new ServiceException("待审作品不存在", 404);
        verifyDocument(row);
        var returned = mapper.reopenedIn(List.of(row.submissionId()));
        Long by = returned == null || returned.isEmpty() ? null : returned.getFirst().reviewerId();
        return new ReviewDetail(row.submissionId(), row.version(), row.submittedAt(), row.digest(), row.document(),
                origins.requireSubmission(row.owner(), UUID.fromString(row.submissionId())),
                by != null, reviewer.equals(by));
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
        List<NoteInput> notes = decision.notes() == null ? List.of() : decision.notes();
        if (!notes.isEmpty() && !"REJECTED".equals(decision.status()))
            throw new ServiceException("只有退回时可以附批注", 400);
        if (notes.size() > MAX_NOTES) throw badNote();

        var expected = new Receipt(submission, decision.digest(), decision.status(), feedback.isEmpty() ? null : feedback);
        var pending = mapper.pending(submission, true);
        var prior = mapper.receipt(reviewer, request);
        if (prior != null) {
            if (prior.equals(expected) && (notes.isEmpty() || sameNotes(mapper.notes(submission, request), notes)))
                return prior;
            throw conflict();
        }
        if (pending == null || !expected.digest().equals(pending.digest())) throw conflict();
        // Same transaction and row lock as the decision below. After an accepted appeal the reviewer who
        // returned the version cannot return it again; the author has no second appeal.
        if (Long.valueOf(reviewer).equals(mapper.reopenedBy(submission)))
            throw new ServiceException("该版本申诉已通过，请由另一位审核员处理", REOPENED_BY_ME);
        if (mapper.reopened(reviewer, request)) throw conflict();
        verifyDocument(pending);
        List<StudioSubmissionReviewMapper.Note> anchored = anchor(pending.document(), notes);
        if ("APPROVED".equals(expected.status()))
            origins.requireSubmission(pending.owner(), UUID.fromString(pending.submissionId()));
        try {
            if (mapper.decide(reviewer, request, submission, expected.digest(), expected.status(), expected.feedback()) != 1) {
                throw conflict();
            }
            for (var note : anchored) {
                if (mapper.insertNote(pending.owner(), reviewer, request, submission, note) != 1) throw conflict();
            }
        } catch (DuplicateKeyException reusedRequest) {
            throw conflict();
        }
        return expected;
    }

    /**
     * Checks each note against the reviewed snapshot and copies the marked text. Only scene ids and text
     * fields that chein.studio/1 and /2 snapshots already have are used. Result is in scene order.
     */
    static List<StudioSubmissionReviewMapper.Note> anchor(String document, List<NoteInput> notes) {
        if (notes == null || notes.isEmpty()) return List.of();
        if (notes.size() > MAX_NOTES) throw badNote();
        var scenes = new java.util.LinkedHashMap<String, com.fasterxml.jackson.databind.JsonNode>();
        try {
            for (var scene : JSON.readTree(document).path("story").path("scenes")) {
                if (scene.path("id").isTextual())
                    scenes.putIfAbsent(scene.path("id").textValue().toLowerCase(java.util.Locale.ROOT), scene);
            }
        } catch (java.io.IOException malformed) {
            throw new ServiceException("送审副本校验失败", 409);
        }
        var byScene = new java.util.HashMap<String, StudioSubmissionReviewMapper.Note>();
        for (NoteInput input : notes) {
            if (input == null || input.start() == null || input.length() == null
                    || !NOTE_FIELDS.contains(input.field()) || input.start() < 0
                    || input.length() < 1 || input.length() > MAX_MARK) throw badNote();
            String scene = canonicalUuid(input.sceneId());
            String text = input.note() == null ? "" : input.note().strip();
            int size = text.codePointCount(0, text.length());
            if (scene == null || size < 1 || size > MAX_NOTE || byScene.containsKey(scene)
                    || text.codePoints().anyMatch(c -> Character.isISOControl(c) && c != '\n' && c != '\r'))
                throw badNote();
            var node = scenes.get(scene);
            if (node == null) throw new ServiceException("批注场景不存在于该版本", 400);
            var value = node.get(input.field());
            if (value == null || !value.isTextual()) throw outOfRange();
            String source = value.textValue();
            long end = (long) input.start() + input.length();
            if (end > source.codePointCount(0, source.length())) throw outOfRange();
            int from = source.offsetByCodePoints(0, input.start());
            int to = source.offsetByCodePoints(from, input.length());
            byScene.put(scene, new StudioSubmissionReviewMapper.Note(scene, input.field(), input.start(),
                    input.length(), source.substring(from, to), text));
        }
        return scenes.keySet().stream().filter(byScene::containsKey).map(byScene::get).toList();
    }

    private static boolean sameNotes(List<StudioSubmissionReviewMapper.Note> stored, List<NoteInput> requested) {
        if (stored == null || stored.size() != requested.size()) return false;
        var keys = new java.util.HashSet<String>();
        for (var n : stored) keys.add(n.sceneId() + "|" + n.field() + "|" + n.start() + "|" + n.length() + "|" + n.note());
        for (var n : requested) {
            if (n == null || !keys.contains(canonicalUuid(n.sceneId()) + "|" + n.field() + "|" + n.start() + "|"
                    + n.length() + "|" + (n.note() == null ? "" : n.note().strip()))) return false;
        }
        return true;
    }

    private static String canonicalUuid(String value) {
        if (value == null || value.length() != 36) return null;
        try {
            String canonical = UUID.fromString(value).toString();
            return canonical.equalsIgnoreCase(value) ? canonical : null;
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    private static ServiceException badNote() { return new ServiceException("审核批注无效", 400); }
    private static ServiceException outOfRange() { return new ServiceException("批注范围超出该段原文", 400); }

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
