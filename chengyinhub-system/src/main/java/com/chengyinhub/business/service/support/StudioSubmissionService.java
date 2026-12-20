package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper.Row;
import com.chengyinhub.common.exception.ServiceException;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Private TEST review copies. A review decision never updates or publishes a CMS topic. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioSubmissionService {
    public record Receipt(UUID submissionId, UUID vaultId, UUID projectId, int version,
                          String status, String digest, String feedback) {}

    private final StudioVaultService vaults;
    private final StudioSubmissionMapper submissions;
    private final StudioPreviewService previews;

    public StudioSubmissionService(StudioVaultService vaults, StudioSubmissionMapper submissions, StudioPreviewService previews) {
        this.previews = previews;
        this.vaults = vaults;
        this.submissions = submissions;
    }

    /** The source version is immutable. A retry can only observe its current review state. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Receipt submit(Long member, UUID vaultId, UUID projectId, int version, UUID requestId) {
        requireSource(member, vaultId, projectId, version);
        if (requestId == null) throw bad();
        String vault = vaultId.toString(), project = projectId.toString(), request = requestId.toString();
        Row existing = previous(member, vault, project, version, request);
        if (existing != null) return receipt(existing);

        // read() checks owner, vault generation, deletion, exact version and current playability.
        // Preserve whitespace and Unicode exactly, including the final newline of an imported file.
        String document = vaults.read(member, vaultId, projectId, version).document();
        String digest = CanonicalDigest.sha256Hex(document);
        UUID submissionId = UUID.randomUUID();
        try {
            if (submissions.insert(member, submissionId.toString(), vault, project, version, document, digest, request) != 1)
                throw new ServiceException("送审副本保存失败", 500);
        } catch (DuplicateKeyException concurrent) {
            // A competing writer may have committed after the first read. Never overwrite its snapshot.
            Row winner = previous(member, vault, project, version, request);
            if (winner == null || !digest.equals(winner.digest())) throw conflict();
            return receipt(winner);
        }
        return new Receipt(submissionId, vaultId, projectId, version, "PENDING", digest, null);
    }

    public record HistoryPage(java.util.List<StudioSubmissionMapper.History> items, boolean hasMore) {}

    public HistoryPage history(Long member, Long before) {
        requireMember(member);
        if (before != null && before <= 0) throw bad();
        var rows = submissions.history(member, before);
        return new HistoryPage(java.util.List.copyOf(rows.subList(0, Math.min(20, rows.size()))), rows.size() > 20);
    }

    public record Comparison(UUID referenceId, UUID candidateId, int referenceScenes, int candidateScenes,
                             boolean sameLayout, boolean sameDocument, java.util.List<Integer> changedScenes) {}

    public Comparison compare(Long member, UUID referenceId, UUID candidateId) {
        requireMember(member);
        if (referenceId == null || candidateId == null || referenceId.equals(candidateId)) throw bad();
        var a = submissions.layoutSource(member, referenceId.toString());
        var b = submissions.layoutSource(member, candidateId.toString());
        if (a == null || b == null) throw new ServiceException("版本不可用", 404);
        var left = layout(a);
        var right = layout(b);
        var changes = new java.util.ArrayList<Integer>();
        for (int i = 0; i < Math.max(left.size(), right.size()); i++) {
            if (i >= Math.min(left.size(), right.size()) || !left.get(i).equals(right.get(i))) changes.add(i + 1);
        }
        return new Comparison(referenceId, candidateId, left.size(), right.size(),
                changes.isEmpty(), a.digest().equals(b.digest()), java.util.List.copyOf(changes));
    }

    private java.util.List<String> layout(StudioSubmissionMapper.LayoutSource source) {
        if (source.document() == null || !CanonicalDigest.sha256Hex(source.document()).equals(source.digest()))
            throw conflict();
        return previews.layout(source.document().getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    public Receipt status(Long member, UUID vaultId, UUID projectId, int version) {
        requireSource(member, vaultId, projectId, version);
        return receipt(submissions.bySource(member, vaultId.toString(), projectId.toString(), version));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Receipt withdraw(Long member, UUID submissionId, UUID requestId) {
        requireMember(member);
        if (submissionId == null || requestId == null) throw bad();
        String id = submissionId.toString(), request = requestId.toString();
        Receipt current = receipt(submissions.byId(member, id));
        String previous = submissions.withdrawn(member, request);
        if (previous != null && !id.equals(previous)) throw conflict();
        if ("WITHDRAWN".equals(current.status())) return current;
        if (!"PENDING".equals(current.status())) throw conflict();
        try {
            // The reviewer competes for the same PENDING row. Only one transition can win.
            submissions.withdraw(member, id, request);
        } catch (DuplicateKeyException reused) {
            throw conflict();
        }
        Receipt updated = receipt(submissions.byId(member, id));
        if (!"WITHDRAWN".equals(updated.status())) throw conflict();
        return updated;
    }

    private Row previous(long member, String vault, String project, int version, String request) {
        String consumed = submissions.submitted(member, request);
        Row row = submissions.bySource(member, vault, project, version);
        if (consumed != null && (row == null || !consumed.equals(row.submissionId()))) throw conflict();
        return row;
    }

    private static Receipt receipt(Row row) {
        if (row == null) throw new ServiceException("送审版本不可用", 404);
        return new Receipt(UUID.fromString(row.submissionId()), UUID.fromString(row.vaultId()),
                UUID.fromString(row.projectId()), row.version(), row.status(), row.digest(), row.feedback());
    }

    private static void requireSource(Long member, UUID vaultId, UUID projectId, int version) {
        requireMember(member);
        if (vaultId == null || projectId == null || version < 1) throw bad();
    }

    private static void requireMember(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
    }

    private static ServiceException bad() { return new ServiceException("请检查送审参数", 400); }
    private static ServiceException conflict() { return new ServiceException("送审状态或请求冲突，请刷新后重试", 409); }
}
