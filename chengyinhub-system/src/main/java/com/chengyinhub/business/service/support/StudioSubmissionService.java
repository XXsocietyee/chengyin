package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper.Row;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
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
    private static final ObjectMapper JSON = new ObjectMapper();
    public record Receipt(UUID submissionId, UUID vaultId, UUID projectId, int version,
                          String status, String digest, String feedback) {}
    public record Copy(UUID submissionId, UUID vaultId, UUID projectId, int version,
                       String digest, String document, StudioAdaptationService.Origin adaptation) {}
    public record Revise(UUID baseId, String baseDigest, UUID vaultId, UUID projectId,
                         int version, String digest, UUID requestId) {}

    private final StudioVaultService vaults;
    private final StudioSubmissionMapper submissions;
    private final StudioPreviewService previews;
    private final StudioClipBinding clips;
    private final StudioAdaptationOrigin origins;

    public StudioSubmissionService(StudioVaultService vaults, StudioSubmissionMapper submissions,
                                   StudioPreviewService previews, StudioClipBinding clips,
                                   StudioAdaptationOrigin origins) {
        this.origins = origins;
        this.clips = clips;
        this.previews = previews;
        this.vaults = vaults;
        this.submissions = submissions;
    }

    /** The source version is immutable. A retry can only observe its current review state. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Receipt submit(Long member, UUID vaultId, UUID projectId, int version, UUID requestId) {
        requireSource(member, vaultId, projectId, version);
        if (requestId == null || !StudioVaultService.temporaryVersion(version)) throw bad();
        lockOwner(member);
        String vault = vaultId.toString(), project = projectId.toString(), request = requestId.toString();
        var credit = origins.requireProject(member, projectId);
        Row existing = previous(member, vault, project, version, request);
        if (existing != null) return receipt(existing);

        // read() checks owner, vault generation, deletion, exact version and current playability.
        // Preserve whitespace and Unicode exactly, including the final newline of an imported file.
        var frozen = vaults.read(member, vaultId, projectId, version);
        if (!projectId.equals(frozen.projectId()) || frozen.version() != version
                || !new StudioAdaptationService.Origin(projectId,credit).equals(frozen.adaptation())) throw conflict();
        String document = frozen.document();
        String digest = CanonicalDigest.sha256Hex(document);
        clips.require(member, document);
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

    @Transactional(readOnly = true)
    public Copy copy(Long member, UUID submissionId) {
        requireMember(member);
        if (submissionId == null) throw bad();
        var stored = submissions.snapshot(member, submissionId.toString());
        if (stored == null) throw new ServiceException("送审版本不可用", 404);
        if (stored.document() == null || !CanonicalDigest.sha256Hex(stored.document()).equals(stored.digest())
                || !previews.inspect(stored.document().getBytes(StandardCharsets.UTF_8)).playable())
            throw new ServiceException("送审原稿校验失败，无法取回", 409);
        UUID project = UUID.fromString(stored.projectId());
        return new Copy(submissionId, UUID.fromString(stored.vaultId()), project,
                stored.version(), stored.digest(), stored.document(),
                new StudioAdaptationService.Origin(project, origins.requireProject(member, project)));
    }

    /** An explicit parent controls the durable identity. The temporary source supplies only the new bytes. */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Receipt revise(Long member, Revise input) {
        requireMember(member);
        if (input == null || input.baseId() == null || input.requestId() == null
                || input.vaultId() == null || input.projectId() == null
                || !StudioVaultService.temporaryVersion(input.version())
                || !validDigest(input.baseDigest()) || !validDigest(input.digest())) throw bad();
        lockOwner(member);
        String request = input.requestId().toString();
        String parent = input.baseId().toString();
        String fingerprint = CanonicalDigest.sha256Hex(CanonicalDigest.join("studio.revise.v1",
                parent, input.baseDigest(), input.vaultId().toString(), input.projectId().toString(),
                Integer.toString(input.version()), input.digest()));
        var prior = submissions.revision(member, request);
        String submitted = submissions.submitted(member, request);
        if (prior != null) {
            // Return the live review status without requiring either vault to survive or this to remain the head.
            if (!fingerprint.equals(prior.intentHash()) || !prior.submissionId().equals(submitted)) throw conflict();
            Receipt result = receipt(submissions.byId(member, submitted));
            if (!input.digest().equals(result.digest())) throw conflict();
            return result;
        }
        if (submitted != null || submissions.withdrawn(member, request) != null) throw conflict();
        Copy base = copy(member, input.baseId());
        String vault = base.vaultId().toString(), project = base.projectId().toString();
        if (!input.baseDigest().equals(base.digest()) || base.version() == Integer.MAX_VALUE
                || !parent.equals(submissions.newest(member, vault, project))) throw conflict();
        var source = vaults.readForRevision(member, input.vaultId(), input.projectId(), input.version(),
                base.vaultId(), base.projectId(), base.version());
        // Ordinary revisions can use a different temporary project. An adopted project is
        // stable across vault generations. Neither endpoint may trade or discard its origin.
        var credit = origins.requireProject(member, input.projectId());
        if (!input.projectId().equals(source.projectId()) || source.version() != input.version()
                || !new StudioAdaptationService.Origin(input.projectId(),credit).equals(source.adaptation())
                || ((credit != null || base.adaptation().source() != null)
                    && !base.adaptation().equals(source.adaptation()))) throw conflict();
        String document = source.document();
        String digest = CanonicalDigest.sha256Hex(document);
        if (!digest.equals(input.digest()) || digest.equals(base.digest()) || sameStory(base.document(), document))
            throw conflict();
        clips.require(member, document);
        UUID submission = UUID.randomUUID();
        int version = base.version() + 1;
        try {
            if (submissions.insert(member, submission.toString(), vault, project, version, document, digest, request) != 1
                    || submissions.recordRevision(member, request, parent, submission.toString(), fingerprint) != 1)
                throw conflict();
        } catch (DuplicateKeyException stale) {
            throw conflict();
        }
        return new Receipt(submission, base.vaultId(), base.projectId(), version, "PENDING", digest, null);
    }

    private static boolean validDigest(String digest) {
        return digest != null && digest.matches("[0-9a-f]{64}");
    }

    private static boolean sameStory(String first, String second) {
        try {
            return JSON.readTree(first).equals(JSON.readTree(second));
        } catch (IOException malformed) {
            throw conflict();
        }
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
        lockOwner(member);
        String id = submissionId.toString(), request = requestId.toString();
        Receipt current = receipt(submissions.byId(member, id));
        if (submissions.submitted(member, request) != null) throw conflict();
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
        if ((consumed != null && (row == null || !consumed.equals(row.submissionId())))
                || submissions.withdrawn(member, request) != null
                || (row != null && submissions.revised(member, row.submissionId()))) throw conflict();
        return row;
    }

    private void lockOwner(Long member) {
        if (!member.equals(submissions.lockOwner(member))) throw new ServiceException("会员不可用", 403);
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
