package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioAdaptationMapper;
import com.chengyinhub.business.mapper.StudioAdaptationMapper.Event;
import com.chengyinhub.business.mapper.StudioAdaptationMapper.Source;
import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** TEST, free structure only. One original and at most one generation of derivatives. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
@Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
public class StudioAdaptationService {
    public record Status(UUID workId, Integer revision, String region) {}
    public record Change(UUID workId, Integer revision, UUID submissionId, String digest,
                         Integer expectedRevision, Boolean enabled, UUID requestId) {}
    public record Adopt(UUID workId, Integer revision, String region, Integer licenseRevision, UUID requestId) {}
    public record Lookup(UUID projectId) {}
    public record Credit(UUID workId, int revision, int version) {}
    public record Offer(UUID workId, int revision, int version, boolean enabled, int licenseRevision,
                        Credit credit, Credit source, boolean mayAdopt) {}
    public record Copy(UUID projectId, UUID requestId, Credit source, String style, List<String> layout) {}
    public record Origin(UUID projectId, Credit source) {}

    private static final ObjectMapper JSON = new ObjectMapper();
    private final StudioAdaptationMapper ledger;
    private final StudioAdaptationOrigin origins;
    private final StudioDirectoryMapper works;
    private final StudioDirectoryService directory;
    private final StudioPublicReviewService reviews;
    private final StudioSubmissionMapper submissions;
    private final StudioPreviewService preview;

    public StudioAdaptationService(StudioAdaptationMapper ledger, StudioAdaptationOrigin origins,
            StudioDirectoryMapper works, StudioDirectoryService directory, StudioPublicReviewService reviews,
            StudioSubmissionMapper submissions, StudioPreviewService preview) {
        this.ledger = ledger;
        this.origins = origins;
        this.works = works;
        this.directory = directory;
        this.reviews = reviews;
        this.submissions = submissions;
        this.preview = preview;
    }

    public Origin origin(long member, Lookup input) {
        requireMember(member);
        if (input == null || input.projectId() == null) throw invalid();
        Credit source = origins.requireProject(member,input.projectId());
        if (source == null) throw missing();
        return new Origin(input.projectId(),source);
    }

    public Offer status(long member, Status input) {
        requireMember(member);
        if (input == null || !region(input.region())) throw invalid();
        Source source = source(input.workId(),input.revision());
        if (source.owner() != member) available(source,member,input.region(),false);
        return offer(source,member);
    }

    public Offer change(long owner, Change input) {
        requireMember(owner);
        if (input == null || input.requestId() == null || input.submissionId() == null || input.enabled() == null
                || input.digest() == null || !input.digest().matches("[a-f0-9]{64}")
                || input.expectedRevision() == null || input.expectedRevision() < 0
                || input.expectedRevision() == Integer.MAX_VALUE) throw invalid();
        var source = source(input.workId(),input.revision());
        if (source.owner() != owner || !source.submissionId().equals(input.submissionId().toString())
                || !source.digest().equals(input.digest())) throw missing();
        if (submissions.lockOwner(owner) == null) throw missing();
        String hash = CanonicalDigest.sha256Hex("change|" + input.workId() + "|" + input.revision() + "|"
                + input.submissionId() + "|" + input.digest() + "|" + input.expectedRevision() + "|" + input.enabled());
        if (prior(owner,input.requestId(),hash) != null) return offer(source,owner);
        // A withdrawn or superseded public edition can still be closed by its author.
        if (input.enabled()) available(source,owner,null,true);
        else if (!source.equals(ledger.source(source.workId(),source.revision(),true))) throw missing();
        Offer before = offer(source,owner);
        if (before.source() != null || before.licenseRevision() != input.expectedRevision()
                || before.enabled() == input.enabled()) throw conflict();
        append(source,new Event(owner,input.requestId().toString(),hash,input.enabled() ? "ALLOW" : "WITHDRAW",
                source.workId(),source.revision(),source.version(),input.expectedRevision()+1,null,null,null));
        return offer(source,owner);
    }

    public Copy adopt(long member, Adopt input) {
        requireMember(member);
        if (input == null || input.requestId() == null || !region(input.region())
                || input.workId() == null || input.revision() == null || input.revision() <= 0
                || input.licenseRevision() == null || input.licenseRevision() <= 0) throw invalid();
        String hash = CanonicalDigest.sha256Hex("adopt|" + input.workId() + "|" + input.revision() + "|"
                + input.region() + "|" + input.licenseRevision());
        Event saved = prior(member,input.requestId(),hash);
        if (saved != null) return copy(saved);
        Source source = source(input.workId(),input.revision());
        if (source.owner() == member) throw missing();
        available(source,member,input.region(),true);
        saved = prior(member,input.requestId(),hash);
        if (saved != null) return copy(saved);
        var offer = offer(source,member);
        if (!offer.mayAdopt() || offer.licenseRevision() != input.licenseRevision()) throw conflict();
        var frozen = submissions.layoutSource(source.owner(),source.submissionId());
        if (frozen == null || frozen.document() == null || !source.digest().equals(frozen.digest())
                || !source.digest().equals(CanonicalDigest.sha256Hex(frozen.document()))) throw conflict();
        byte[] document = frozen.document().getBytes(StandardCharsets.UTF_8);
        // The strict preview parser validates style, field and kit keys. Its layout intentionally
        // excludes every clue, option, answer, site, asset receipt and original scene identifier.
        var layout = preview.layout(document);
        String style;
        try {
            style = JSON.readTree(document).path("story").path("style").textValue();
        } catch (IOException invalid) {
            throw conflict();
        }
        var event = new Event(member,input.requestId().toString(),hash,"ADOPT",source.workId(),source.revision(),
                source.version(),offer.licenseRevision(),UUID.randomUUID().toString(),style,String.join("\n",layout));
        append(source,event);
        return copy(event);
    }

    private Source source(UUID work, Integer revision) {
        if (work == null || revision == null || revision <= 0) throw invalid();
        Source source = ledger.source(work.toString(),revision,false);
        if (source == null) throw missing();
        return source;
    }

    private void available(Source source, long member, String region, boolean lock) {
        var row = works.current(source.workId(),false);
        if (row == null || row.revision() != source.revision() || row.owner() != source.owner()
                || !row.submissionId().equals(source.submissionId()) || !row.digest().equals(source.digest())
                || row.reviewId() != source.reviewId() || row.grantId() != source.grantId()
                || (member != source.owner() && (!StudioDirectoryService.inBatch(row.workId(),member,row.rollout())
                    || !("CN".equals(row.region()) || row.region().equals(region))))) throw missing();
        // Same grant -> submission -> pointer lock order as public launch. Both the permission and
        // the adopted copy serialize on the source pointer, including an author withdrawal.
        if (lock && (reviews.requireApprovedForUpdate(row.owner(),UUID.fromString(row.submissionId()),
                row.digest(),row.grantId()) != row.reviewId() || !row.equals(works.current(row.workId(),true))))
            throw conflict();
        if (!directory.visible(row)) throw missing();
    }

    private Offer offer(Source source, long member) {
        Event last = ledger.latest(source.workId(),source.revision());
        var credit = new Credit(UUID.fromString(source.workId()),source.revision(),source.version());
        Credit parent = origins.requireProject(source.owner(),UUID.fromString(source.projectId()));
        boolean enabled = parent == null && last != null && "ALLOW".equals(last.operation());
        return new Offer(credit.workId(),credit.revision(),credit.version(),enabled,last == null ? 0 : last.licenseRevision(),
                credit,parent,enabled && member != source.owner());
    }

    private Event prior(long actor, UUID request, String hash) {
        Event event = ledger.prior(actor,request.toString());
        if (event != null && !hash.equals(event.requestHash())) throw conflict();
        return event;
    }

    private void append(Source source, Event event) {
        try {
            if (ledger.append(source,event) != 1) throw conflict();
        } catch (DuplicateKeyException concurrent) {
            throw conflict();
        }
    }

    private static Copy copy(Event saved) {
        if (!"ADOPT".equals(saved.operation())) throw conflict();
        return new Copy(UUID.fromString(saved.projectId()),UUID.fromString(saved.requestId()),
                new Credit(UUID.fromString(saved.workId()),saved.revision(),saved.version()),
                saved.style(),saved.layout().lines().toList());
    }

    private static boolean region(String region) { return region != null && region.matches("CN(?:-[0-9]{6})?"); }
    private static void requireMember(long member) {
        if (member <= 0) throw new ServiceException("请先登录",401);
    }
    private static ServiceException invalid() { return new ServiceException("请核对空结构采用参数",400); }
    private static ServiceException missing() { return new ServiceException("未找到可用的授权作品",404); }
    private static ServiceException conflict() { return new ServiceException("作品或授权已变化，请刷新后重试",409); }
}
