package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioFinishCardMapper;
import com.chengyinhub.business.mapper.StudioFinishCardMapper.Card;
import com.chengyinhub.business.mapper.StudioFinishCardMapper.Counts;
import com.chengyinhub.common.exception.ServiceException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
@Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
public class StudioFinishCardService {
    public record Save(Long teamId, UUID roomId, Integer revision, Boolean consent) {}
    public record Read(UUID beforeCardId, UUID cardId) {}
    public record Remove(UUID cardId) {}
    public record Change(UUID cardId, UUID expectedVersion) {}
    public record Page(List<Card> items, boolean hasMore, String removed, String token) {}

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int PAGE = 20;
    private final StudioMemoryService games;
    private final StudioFinishCardMapper cards;

    public StudioFinishCardService(StudioMemoryService games, StudioFinishCardMapper cards) {
        this.games = games;
        this.cards = cards;
    }

    public Page save(Long member, Save input) {
        requireMember(member);
        if (input == null || !Boolean.TRUE.equals(input.consent())) throw invalid();
        // The team row remains locked through insert. Only the signed server result supplies counts.
        var room = games.requireContribution(member, new StudioMemoryService.Read(
                input.teamId(), input.roomId(), input.revision()));
        var recap = room.recap();
        String key = CanonicalDigest.sha256Hex(member + ":" + room.roomId());
        String id = cards.prior(member, key);
        if (id == null) {
            id = UUID.randomUUID().toString();
            var counts = new Counts(recap.stages(), recap.partners().size(), recap.decisions().size());
            if (cards.insert(member, key, id, counts, UUID.randomUUID().toString()) != 1) throw conflict();
        }
        Card saved = cards.one(member, id);
        if (saved == null || saved.stages() != recap.stages() || saved.partners() != recap.partners().size()
                || saved.decisions() != recap.decisions().size()) throw conflict();
        return new Page(List.of(saved), false, null, null);
    }

    public Page read(Long member, Read input) {
        requireMember(member);
        if (input == null || input.cardId() != null && input.beforeCardId() != null) throw invalid();
        if (input.cardId() != null) {
            Card card = cards.one(member, input.cardId().toString());
            if (card == null) throw unavailable();
            return new Page(List.of(card), false, null, null);
        }
        var items = cards.list(member, input.beforeCardId() == null ? null : input.beforeCardId().toString());
        return new Page(items.subList(0, Math.min(PAGE, items.size())), items.size() > PAGE, null, null);
    }

    public Page remove(Long member, Remove input) {
        requireMember(member);
        if (input == null || input.cardId() == null) throw invalid();
        String id = input.cardId().toString();
        if (cards.erase(member, id) != 1 && !cards.removed(member, id)) throw unavailable();
        return new Page(List.of(), false, id, null);
    }

    public Page share(Long member, Change input) { return rotate(member, input, true); }
    public Page revoke(Long member, Change input) { return rotate(member, input, false); }

    private Page rotate(Long member, Change input, boolean share) {
        requireMember(member);
        if (input == null || input.cardId() == null || input.expectedVersion() == null) throw invalid();
        String id = input.cardId().toString();
        String version = UUID.randomUUID().toString();
        String token = null;
        if (share) {
            byte[] random = new byte[32];
            RANDOM.nextBytes(random);
            token = Base64.getUrlEncoder().withoutPadding().encodeToString(random);
        }
        // A stale retry after revocation must never create a new preview.
        if (cards.rotate(member, id, input.expectedVersion().toString(), version,
                token == null ? null : CanonicalDigest.sha256Hex(token)) != 1) {
            if (cards.one(member, id) == null) throw unavailable();
            throw conflict();
        }
        Card card = cards.one(member, id);
        if (card == null || !version.equals(card.shareVersion()) || share != (card.shareExpiresAt() != null))
            throw conflict();
        return new Page(List.of(card), false, null, token);
    }

    public Counts preview(String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) return null;
        return cards.preview(CanonicalDigest.sha256Hex(token));
    }

    private static void requireMember(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
    }
    private static ServiceException invalid() { return new ServiceException("请检查通关凭证参数", 400); }
    private static ServiceException unavailable() { return new ServiceException("通关凭证不可用", 404); }
    private static ServiceException conflict() { return new ServiceException("凭证已变更或移除，请重新查询", 409); }
}
