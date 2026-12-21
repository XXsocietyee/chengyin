package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioCrewPhraseMapper;
import com.chengyinhub.business.mapper.StudioCrewPhraseMapper.Item;
import com.chengyinhub.business.mapper.StudioCrewPhraseMapper.Review;
import com.chengyinhub.business.mapper.StudioCrewPhraseMapper.Ticket;
import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.service.ISensitiveContentLibrary;
import com.chengyinhub.common.exception.ServiceException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** TEST only. No user-supplied text enters IM. Pending and rejected text is private to the
 * author and independent reviewers. Removing an approval prevents all subsequent sends. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioCrewPhraseService {
    private static final List<Item> BUILTIN = List.of(
            new Item("compare-clues", "我们先对照两条线索。", "BUILTIN"),
            new Item("check-order", "请帮我确认一下先后顺序。", "BUILTIN"),
            new Item("need-hint", "这一步我需要一点提示。", "BUILTIN"),
            new Item("wait-for-me", "等我一下，我还在找线索。", "BUILTIN"),
            new Item("my-turn", "这次由我来试，你帮我核对。", "BUILTIN"),
            new Item("ready-next", "我准备好了，继续下一站吧！", "BUILTIN"));
    private static final Pattern TEXT = Pattern.compile("[\\p{IsHan}a-zA-Z0-9 ，。！？、；：,.!?;:‘’“”《》（）()…-]{1,40}");
    private static final Pattern CONTACT = Pattern.compile("(?i)[a-z0-9-]+\\.[a-z]{2,}|[0-9]{7}|微信号|手机号|身份证|银行卡|私信|加微信");
    private final StudioCrewPhraseMapper phrases;
    private final StudioPublisherMapper accounts;
    private final StudioCrewService crews;
    private final ISensitiveContentLibrary library;

    public StudioCrewPhraseService(StudioCrewPhraseMapper phrases, StudioPublisherMapper accounts,
                                   StudioCrewService crews, ISensitiveContentLibrary library) {
        this.phrases = phrases;
        this.accounts = accounts;
        this.crews = crews;
        this.library = library;
    }

    public record Suggest(String text, UUID requestId) {}
    public record Page(List<Item> items) {}
    public record Queue(List<Ticket> items, Long nextBeforeId) {}
    public record Decision(UUID phraseId, String digest, String status, String reason, UUID requestId) {}

    @Transactional(readOnly = true)
    public Page list(Long member) {
        active(member, false);
        return page(member);
    }

    private Page page(long member) {
        var items = new ArrayList<>(BUILTIN);
        items.addAll(phrases.mine(member, false));
        items.addAll(phrases.mine(member, true));
        return new Page(List.copyOf(items));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Page suggest(Long member, Suggest input) {
        if (input == null || input.requestId() == null || input.text() == null || input.text().length() > 160)
            throw invalid();
        String text = Normalizer.normalize(input.text().strip(), Normalizer.Form.NFC);
        if (!TEXT.matcher(text).matches() || text.codePoints().noneMatch(Character::isLetter)
                || StudioPreviewService.unsafe(text) || CONTACT.matcher(text.replaceAll("[ -]", "")).find()
                || BUILTIN.stream().anyMatch(i -> i.text().equals(text))) throw invalid();
        active(member, true);
        String hash = CanonicalDigest.sha256Hex(text);
        String request = input.requestId().toString();
        String prior = phrases.requested(member, request);
        if (prior != null) {
            if (!hash.equals(prior)) throw conflict();
            return page(member);
        }
        if (phrases.mine(member, false).size() >= 12) throw new ServiceException("候审和可用短句已达 12 条", 409);
        reviewedText(text);
        try {
            if (phrases.insert(member, UUID.randomUUID().toString(), text, hash, request) != 1) throw conflict();
        } catch (DuplicateKeyException duplicate) {
            throw new ServiceException("这条短句已提交，请刷新查看", 409);
        }
        return page(member);
    }

    /** Shares the IM write transaction. status locks the active account and its single live crew.
     * The IM layer separately checks its locked conversation, membership and current team binding. */
    @Transactional(propagation = Propagation.MANDATORY)
    public String resolve(Long member, Long team, Long conversation, String id) {
        if (member == null || member <= 0 || team == null || team <= 0 || conversation == null || conversation <= 0
                || id == null || id.length() > 36) throw invalid();
        var current = crews.status(member, team);
        if (current.teamId() != team || current.conversationId() != conversation) throw unavailable();
        for (var phrase : BUILTIN) if (phrase.id().equals(id)) return reviewedText(phrase.text());
        if (!id.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")) throw invalid();
        var row = phrases.approved(member, id);
        if (row == null || !id.equals(row.phraseId()) || !"APPROVED".equals(row.status())
                || !CanonicalDigest.sha256Hex(row.text()).equals(row.digest())) throw unavailable();
        return reviewedText(row.text());
    }

    private String reviewedText(String text) {
        String version = library.currentVersion();
        if (version == null || version.isBlank()) throw new ServiceException("短句安全检查暂不可用", 503);
        if (library.blockingCategory(text, "TEXT_CHECK", null) != null)
            throw new ServiceException(ISensitiveContentLibrary.VIOLATION_MESSAGE, 400);
        return text;
    }

    public Queue queue(Long reviewer, String status, Long before) {
        if (reviewer == null || reviewer <= 0) throw forbidden();
        if (status == null || !Set.of("PENDING", "APPROVED", "REJECTED").contains(status)
                || (before != null && before <= 0)) throw invalid();
        var rows = phrases.queue(reviewer, status, before);
        return new Queue(rows.stream().limit(20).toList(), rows.size() > 20 ? rows.get(19).id() : null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Ticket decide(Long reviewer, Decision input) {
        if (reviewer == null || reviewer <= 0) throw forbidden();
        if (input == null || input.requestId() == null || input.phraseId() == null || input.digest() == null
                || !input.digest().matches("[a-f0-9]{64}") || input.status() == null
                || !Set.of("APPROVED", "REJECTED").contains(input.status()) || input.reason() == null) throw invalid();
        String note = input.reason().strip();
        if (note.isBlank() || note.length() > 160 || StudioPreviewService.unsafe(note)
                || note.codePoints().anyMatch(Character::isISOControl)) throw invalid();
        String id = input.phraseId().toString(), request = input.requestId().toString();
        Long owner = phrases.owner(id);
        if (owner == null) throw unavailable();
        active(owner, true);
        if (!Objects.equals(accounts.independent(owner, reviewer), reviewer)) throw forbidden();
        var row = phrases.locked(owner, id);
        if (row == null || !input.digest().equals(row.digest())
                || !input.digest().equals(CanonicalDigest.sha256Hex(row.text()))) throw conflict();
        var decision = new Review(id, input.digest(), input.status(), note);
        var prior = phrases.receipt(reviewer, request);
        if (prior != null) {
            if (!decision.equals(prior)) throw conflict();
            return row;
        }
        if ("APPROVED".equals(input.status())) reviewedText(row.text());
        try {
            if (phrases.transition(owner, decision) != 1 || phrases.audit(owner, reviewer, decision, request) != 1)
                throw conflict();
        } catch (DuplicateKeyException duplicate) {
            throw conflict();
        }
        return new Ticket(row.id(), id, row.text(), row.digest(), input.status());
    }

    private void active(Long member, boolean lock) {
        if (member == null || member <= 0 || !member.equals(accounts.member(member, lock)))
            throw new ServiceException("请先登录", 401);
    }
    private static ServiceException invalid() { return new ServiceException("请核对短句及请求参数", 400); }
    private static ServiceException forbidden() { return new ServiceException("需要独立审核人员处理", 403); }
    private static ServiceException unavailable() { return new ServiceException("短句或试玩队不可用", 404); }
    private static ServiceException conflict() { return new ServiceException("短句状态已变化，请刷新查看", 409); }
}
