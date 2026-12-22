package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioTesterInviteMapper;
import com.chengyinhub.business.mapper.StudioTesterInviteMapper.Invite;
import com.chengyinhub.business.mapper.StudioTesterInviteMapper.Look;
import com.chengyinhub.business.mapper.StudioTesterInviteMapper.Target;
import com.chengyinhub.business.mapper.StudioTesterInviteMapper.Version;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.exception.ServiceException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Lazy;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Tester invites for the test run of one frozen version. Joining only records membership. It grants no
 * release, team seat, ticket, point or publication. Every author route is scoped to the session member.
 */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioTesterInviteService {
    /** Same as the largest trial sample in StudioTrialService: 24 roster slots, 36 distinct players. */
    public static final int MAX_TESTERS = 36;
    public static final int DEFAULT_DAYS = 7, MAX_DAYS = 30;
    static final String ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    private static final String CODE = "[" + ALPHABET + "]{6}";
    private static final int JOINED_PAGE = 50;
    /** How many current testers a preview shows. */
    public static final int PREVIEW_TESTERS = 3;
    private static final SecureRandom RANDOM = new SecureRandom();

    public record TesterView(String nickname, String avatar, long joinedAt) {}
    public record InviteView(UUID submissionId, int version, String state, String code, Long expiresAt,
                             int testerCount, int maxTesters, List<TesterView> testers) {}
    public record Joined(UUID submissionId, int version, long joinedAt) {}
    public record JoinedPage(List<Joined> items) {}
    public record Person(String nickname, String avatar) {}
    /**
     * What a code holder may see before joining. No member ids, story text, payoffs, answers or places.
     * cover, distanceMeters and durationMinutes stay null: the frozen studio format holds only a title, a style
     * and scenes, and the server keeps no route length or play time for a version.
     */
    public record Preview(String state, String title, String cover, Person author, int version, Integer chapterCount,
                          Integer distanceMeters, Integer durationMinutes, int testerCount, int maxTesters,
                          List<Person> testers, long expiresAt) {}

    private final StudioTesterInviteMapper invites;
    private final StudioTesterAttempts attempts;
    private final IImService channels;
    private final Clock clock;

    @Autowired
    public StudioTesterInviteService(StudioTesterInviteMapper invites, StudioTesterAttempts attempts,
                                     @Lazy IImService channels) {
        this(invites, attempts, channels, Clock.systemUTC());
    }

    StudioTesterInviteService(StudioTesterInviteMapper invites, StudioTesterAttempts attempts,
                              IImService channels, Clock clock) {
        this.invites = invites;
        this.attempts = attempts;
        this.channels = channels;
        this.clock = clock;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public InviteView create(Long member, UUID submissionId, UUID requestId, Integer days) {
        return write(member, submissionId, requestId, "create:" + days(days), days(days), true);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public InviteView renew(Long member, UUID submissionId, UUID requestId, Integer days) {
        return write(member, submissionId, requestId, "renew:" + days(days), days(days), false);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public InviteView withdraw(Long member, UUID submissionId, UUID requestId) {
        if (submissionId == null || requestId == null) throw invalid();
        lock(member);
        String id = submissionId.toString();
        Version version = own(member, id);
        if (replayed(member, requestId, id, "withdraw")) return view(version, invites.invite(id), true);
        Invite current = invites.invite(id);
        Date now = now();
        if (current != null && live(current, now) && invites.withdraw(member, id, now) != 1) throw changed();
        record(member, requestId, id, "withdraw");
        return view(version, invites.invite(id), true);
    }

    @Transactional(readOnly = true)
    public InviteView status(Long member, UUID submissionId) {
        requireMember(member);
        if (submissionId == null) throw invalid();
        String id = submissionId.toString();
        Version version = invites.ownVersion(member, id);
        if (version == null) throw missing();
        return view(version, invites.invite(id), true);
    }

    /**
     * Wrong, malformed, expired or withdrawn codes, an unavailable author and a block in either direction
     * all give the same answer and all count as a failed try.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Joined join(Long member, String input, String address) {
        lock(member);
        if (attempts.blocked(member, address)) throw tooMany();
        String code = normalize(input);
        Target target = code.matches(CODE) ? invites.byLiveCode(code) : null;
        if (target != null) {
            // Lock by primary key, the same row and index order as withdraw and renew, then read again.
            // Locking through the live_code index first deadlocks against a withdrawal clearing that index.
            Invite locked = invites.invite(target.submissionId());
            target = locked != null && code.equals(locked.liveCode()) ? invites.byLiveCode(code) : null;
            if (target != null && !target.submissionId().equals(locked.submissionId())) target = null;
        }
        Date now = now();
        if (target == null || !"ACTIVE".equals(target.status()) || target.expiresAt() == null
                || !target.expiresAt().after(now)) throw failed(member, address);
        if (member == target.ownerId()) throw new ServiceException("不能加入自己作品的试玩", 409);
        if (channels.isBlockedBetween(member, target.ownerId())) throw failed(member, address);
        String id = target.submissionId();
        Date previous = invites.joinedAt(id, member);
        if (previous != null) return new Joined(UUID.fromString(id), target.version(), previous.getTime());
        // The invite row is locked, so the count and the insert are one step for every joiner of this version.
        if (invites.countTesters(id) >= MAX_TESTERS) throw new ServiceException("试玩名额已满", 409);
        try {
            if (invites.join(id, member, now) != 1) throw changed();
        } catch (DuplicateKeyException concurrent) {
            throw changed();
        }
        return new Joined(UUID.fromString(id), target.version(), now.getTime());
    }

    /**
     * Looks at a code without joining. Never writes, never locks and never uses up the code. Refusals are the
     * join route's: the same 404 for every unusable code, counted in the same failed-try counter, and 429 once
     * that counter is over the limit. The order of the checks is the one join uses.
     */
    @Transactional(readOnly = true, isolation = Isolation.READ_COMMITTED)
    public Preview preview(Long member, String input, String address) {
        requireMember(member);
        if (!member.equals(invites.activeMember(member))) throw new ServiceException("请先登录", 401);
        if (attempts.blocked(member, address)) throw tooMany();
        String code = normalize(input);
        Look look = code.matches(CODE) ? invites.look(code, member) : null;
        Date now = now();
        if (look == null || !"ACTIVE".equals(look.status()) || look.expiresAt() == null
                || !look.expiresAt().after(now)) throw failed(member, address);
        boolean own = member == look.ownerId();
        if (!own && look.blocked() != 0) throw failed(member, address);
        String state = own ? "OWN" : look.joined() != 0 ? "JOINED" : look.testerCount() >= MAX_TESTERS ? "FULL" : "OPEN";
        List<Person> testers = invites.recentTesters(look.submissionId(), member, PREVIEW_TESTERS).stream()
                .limit(PREVIEW_TESTERS).map(t -> person(t.nickname(), t.avatar())).toList();
        return new Preview(state, text(look.title()), null, person(look.authorNickname(), look.authorAvatar()),
                look.version(), look.chapterCount(), null, null, look.testerCount(), MAX_TESTERS, testers,
                look.expiresAt().getTime());
    }

    @Transactional(readOnly = true)
    public JoinedPage joined(Long member) {
        requireMember(member);
        return new JoinedPage(invites.joined(member, JOINED_PAGE).stream()
                .map(j -> new Joined(UUID.fromString(j.submissionId()), j.version(), j.joinedAt().getTime()))
                .toList());
    }

    private InviteView write(Long member, UUID submissionId, UUID requestId, String intent, int days, boolean create) {
        if (submissionId == null || requestId == null) throw invalid();
        lock(member);
        String id = submissionId.toString();
        Version version = own(member, id);
        if (replayed(member, requestId, id, intent)) return view(version, invites.invite(id), true);
        if ("WITHDRAWN".equals(version.status())) throw changed();
        Invite current = invites.invite(id);
        Date now = now();
        Date expires = Date.from(clock.instant().plus(Duration.ofDays(days)).truncatedTo(ChronoUnit.SECONDS));
        if (current != null && live(current, now)) {
            if (create) throw new ServiceException("该版本已有有效邀请码，请续期或撤回", 409);
            if (invites.extend(member, id, current.liveCode(), expires, now) != 1) throw changed();
        } else {
            issue(member, id, current == null, expires, now);
        }
        record(member, requestId, id, intent);
        return view(version, invites.invite(id), true);
    }

    private void issue(long member, String id, boolean fresh, Date expires, Date now) {
        for (int attempt = 0; attempt < 6; attempt++) {
            String code = code();
            // An expired code from another version may still hold the unique slot. Free it, never a live one.
            invites.releaseExpiredCode(code, now);
            try {
                int rows = fresh ? invites.insertInvite(member, id, code, expires) : invites.reissue(member, id, code, expires);
                if (rows != 1) throw changed();
                return;
            } catch (DuplicateKeyException collision) {
                // Same code is live on another version. Draw again.
            }
        }
        throw changed();
    }

    private static String normalize(String input) {
        return input == null ? "" : input.strip().toUpperCase(Locale.ROOT);
    }

    /** The stored profile is what other people see: content safety clears a rejected avatar from the account row. */
    private static Person person(String nickname, String avatar) {
        String shown = text(avatar);
        // An unresolved media reference is not an address anyone can open. Show nothing rather than the reference.
        return new Person(text(nickname), shown == null || shown.startsWith("media-asset:") ? null : shown);
    }

    private static String text(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    static String code() {
        var builder = new StringBuilder(6);
        for (int i = 0; i < 6; i++) builder.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        return builder.toString();
    }

    private boolean replayed(long member, UUID request, String submission, String intent) {
        String stored = invites.requestIntent(member, request.toString());
        if (stored == null) return false;
        if (!stored.equals(submission + ":" + CanonicalDigest.sha256Hex(intent))) throw changed();
        return true;
    }

    private void record(long member, UUID request, String submission, String intent) {
        try {
            if (invites.recordRequest(member, request.toString(), submission, CanonicalDigest.sha256Hex(intent)) != 1)
                throw changed();
        } catch (DuplicateKeyException reused) {
            throw changed();
        }
    }

    private InviteView view(Version version, Invite invite, boolean withTesters) {
        UUID id = UUID.fromString(version.submissionId());
        if (invite == null) return new InviteView(id, version.version(), "NONE", null, null, 0, MAX_TESTERS, List.of());
        Date now = now();
        String state = "WITHDRAWN".equals(invite.status()) ? "WITHDRAWN" : live(invite, now) ? "LIVE" : "EXPIRED";
        List<TesterView> testers = withTesters ? invites.testers(invite.submissionId()).stream()
                .map(t -> new TesterView(t.nickname(), t.avatar(), t.joinedAt().getTime())).toList() : List.of();
        return new InviteView(id, version.version(), state, "LIVE".equals(state) ? invite.liveCode() : null,
                invite.expiresAt() == null ? null : invite.expiresAt().getTime(),
                invites.countTesters(invite.submissionId()), MAX_TESTERS, testers);
    }

    private static boolean live(Invite invite, Date now) {
        return "ACTIVE".equals(invite.status()) && invite.liveCode() != null
                && invite.expiresAt() != null && invite.expiresAt().after(now);
    }

    private Version own(long member, String id) {
        Version version = invites.ownVersion(member, id);
        if (version == null) throw missing();
        return version;
    }

    private Date now() {
        return Date.from(clock.instant());
    }

    private ServiceException failed(long member, String address) {
        attempts.fail(member, address);
        return new ServiceException("邀请码无效或已失效", 404);
    }

    private static int days(Integer days) {
        if (days == null) return DEFAULT_DAYS;
        if (days < 1 || days > MAX_DAYS) throw invalid();
        return days;
    }

    private void lock(Long member) {
        requireMember(member);
        if (!member.equals(invites.lockMember(member))) throw new ServiceException("请先登录", 401);
    }

    private static void requireMember(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
    }

    private static ServiceException invalid() { return new ServiceException("请核对邀请参数", 400); }
    private static ServiceException missing() { return new ServiceException("送审版本不可用", 404); }
    private static ServiceException changed() { return new ServiceException("邀请状态已变化，请刷新后重试", 409); }
    private static ServiceException tooMany() { return new ServiceException("尝试次数过多，请稍后再试", 429); }
}
