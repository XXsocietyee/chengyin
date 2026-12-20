package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioCrewMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.exception.ServiceException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Lazy;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** TEST-only private rehearsals. No CMS owner, event, registration, seat entitlement or payment. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioCrewService {
    private static final int OWNER_TYPE = 90;
    private static final int LIMIT = 4;
    private static final String ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final SecureRandom RANDOM = new SecureRandom();
    private final StudioCrewMapper crews;
    private final PlayTeamMapper teams;
    private final IImService channels;

    public StudioCrewService(StudioCrewMapper crews, PlayTeamMapper teams, @Lazy IImService channels) {
        this.crews = crews;
        this.teams = teams;
        this.channels = channels;
    }

    public record View(long teamId, long conversationId, boolean leader, int count, String code, long expiresAt) {}

    public static boolean isCrew(PlayTeam team) {
        return team != null && Integer.valueOf(OWNER_TYPE).equals(team.getOwnerType());
    }

    public static boolean live(PlayTeam team) {
        return isCrew(team) && team.getExpireTime() != null && team.getExpireTime().after(new Date())
                && team.getLeaderMemberId() != null && team.getLeaderMemberId() > 0
                && Long.valueOf(-team.getLeaderMemberId()).equals(team.getOwnerId())
                && Integer.valueOf(1).equals(team.getJoinMode())
                && (Integer.valueOf(PlayTeam.STATUS_RECRUITING).equals(team.getStatus())
                    || Integer.valueOf(PlayTeam.STATUS_LOCKED).equals(team.getStatus()));
    }

    /** IM membership alone cannot keep a departed user, disabled account or expired team active. */
    public boolean permits(PlayTeam team, Long member) {
        return member != null && member > 0 && live(team) && team.getId() != null
                && crews.allowed(team.getId(), member, new Date());
    }

    // Lock the caller before the team in every mutation. The same account cannot join two
    // different teams concurrently. READ_COMMITTED avoids an old roster after waiting for a team.
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public View create(Long member, UUID request) {
        if (request == null) throw invalid();
        lock(member);
        Long existing = crews.created(member, request.toString());
        if (existing != null) return view(locked(existing), member);
        if (crews.currentTeam(member, new Date()) != null) throw alreadyInCrew();

        PlayTeam team = new PlayTeam();
        team.setOwnerType(OWNER_TYPE);
        team.setOwnerId(-member);
        team.setLeaderMemberId(member);
        team.setJoinMode(1);
        team.setTitle("工作室试玩队");
        team.setStatus(PlayTeam.STATUS_RECRUITING);
        team.setMaxMembers(LIMIT);
        team.setJoinedCount(1);
        team.setExpireTime(Date.from(Instant.now().plus(2, ChronoUnit.HOURS).truncatedTo(ChronoUnit.SECONDS)));
        // The non-null legacy column has no redeemable crew credential. Only studio_crew accepts a code.
        team.setInviteCode(UUID.randomUUID().toString().replace("-", ""));
        if (teams.insertPlayTeam(team) != 1 || team.getId() == null || team.getId() <= 0) throw changed();
        bind(team.getId(), member, request);
        enroll(team.getId(), member, 1);
        return view(locked(team.getId()), member);
    }

    private void bind(Long team, Long member, UUID request) {
        for (int attempt = 0; attempt < 4; attempt++) {
            StringBuilder code = new StringBuilder(10);
            for (int i = 0; i < 10; i++) code.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
            try {
                if (crews.bind(team, member, request.toString(), code.toString()) != 1) throw changed();
                return;
            } catch (DuplicateKeyException collision) {
                if (attempt == 3) throw changed();
            }
        }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public View join(Long member, String input) {
        if (input == null || !input.trim().matches("[2-9A-HJ-NP-Za-hj-np-z]{10}")) throw invalid();
        lock(member);
        Long id = crews.lookup(input.trim().toUpperCase(Locale.ROOT));
        PlayTeam team = locked(id);
        if (!permits(team, team.getLeaderMemberId())) throw unavailable();
        Long current = crews.currentTeam(member, new Date());
        if (id.equals(current)) return view(team, member);
        if (current != null) throw alreadyInCrew();
        // A delayed retry after leave must never reinstate chat or room access.
        if (teams.selectMemberRow(id, member) != null || teams.countOpenReports(id) > 0) throw unavailable();
        for (var active : teams.selectActiveMembers(id)) {
            if (channels.isBlockedBetween(member, active.getMemberId())) throw unavailable();
        }
        if (!Integer.valueOf(LIMIT).equals(team.getMaxMembers()) || teams.reserveSlot(id) != 1)
            throw new ServiceException("试玩队已满", 409);
        enroll(id, member, 0);
        return view(locked(id), member);
    }

    private void enroll(Long team, Long member, int role) {
        PlayTeamMember seat = new PlayTeamMember();
        seat.setTeamId(team);
        seat.setMemberId(member);
        seat.setRole(role);
        seat.setStatus(PlayTeamMember.STATUS_JOINED);
        if (teams.insertPlayTeamMember(seat) != 1) throw changed();
        Long conversation = channels.getOrCreateTeamGroup(team, member);
        if (conversation == null || conversation <= 0) throw changed();
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public View status(Long member, Long id) {
        if (id == null || id < 0) throw invalid();
        lock(member);
        Long current = crews.currentTeam(member, new Date());
        if (current == null || (id > 0 && !id.equals(current))) throw unavailable();
        return view(locked(current), member);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Map<String, Boolean> leave(Long member, Long id) {
        if (id == null || id <= 0) throw invalid();
        lock(member);
        PlayTeam team = teams.selectPlayTeamByIdForUpdate(id);
        if (!isCrew(team) || !id.equals(team.getId())) throw unavailable();
        PlayTeamMember row = teams.selectMemberRow(id, member);
        if (row == null) throw unavailable();
        if (Integer.valueOf(PlayTeamMember.STATUS_QUIT).equals(row.getStatus())) return Map.of("left", true);
        if (!Integer.valueOf(PlayTeamMember.STATUS_JOINED).equals(row.getStatus())) throw unavailable();
        if (Integer.valueOf(PlayTeam.STATUS_ENDED).equals(team.getStatus())
                || Integer.valueOf(PlayTeam.STATUS_DISBANDED).equals(team.getStatus())) return Map.of("left", true);
        Date now = new Date();
        if (team.getExpireTime() != null && !team.getExpireTime().after(now)) {
            if (teams.endExpiredTeam(id, now) != 1) throw changed();
            teams.markActiveMembersExited(id);
            channels.closeTeamGroup(id);
            return Map.of("left", true);
        }
        if (!live(team)) throw unavailable();
        if (member.equals(team.getLeaderMemberId())) {
            if (teams.disbandTeam(id, member) != 1 || teams.markActiveMembersExited(id) < 1) throw changed();
            channels.closeTeamGroup(id);
        } else {
            if (teams.markMemberStatus(id, member, PlayTeamMember.STATUS_JOINED, PlayTeamMember.STATUS_QUIT) != 1
                    || teams.releaseSlot(id) != 1) throw changed();
            channels.leaveTeamGroup(id, member);
        }
        return Map.of("left", true);
    }

    private void lock(Long member) {
        if (member == null || member <= 0 || !member.equals(crews.lockActiveAccount(member)))
            throw new ServiceException("请先登录", 401);
    }

    private PlayTeam locked(Long id) {
        if (id == null || id <= 0) throw unavailable();
        PlayTeam team = teams.selectPlayTeamByIdForUpdate(id);
        if (!live(team) || !id.equals(team.getId())) throw unavailable();
        return team;
    }

    private View view(PlayTeam team, Long member) {
        if (!permits(team, member)) throw unavailable();
        Long id = team.getId();
        boolean leader = member.equals(team.getLeaderMemberId());
        var channel = channels.readTeamChannel(member, id);
        Long conversation = Boolean.TRUE.equals(channel.get("exists"))
                && channel.get("conversationId") instanceof Number number
                ? Long.valueOf(number.longValue()) : crews.hiddenConversation(id, member);
        if (conversation == null || conversation <= 0) throw unavailable();
        String code = leader ? crews.leaderCode(id, member) : null;
        int count = teams.countActiveMembers(id);
        if ((leader && code == null) || count < 1 || count > LIMIT
                || !Integer.valueOf(count).equals(team.getJoinedCount())) throw changed();
        return new View(id, conversation, leader, count, code, team.getExpireTime().getTime());
    }

    private static ServiceException invalid() { return new ServiceException("请核对试玩队参数", 400); }
    private static ServiceException unavailable() { return new ServiceException("试玩队不存在或已失效", 404); }
    private static ServiceException alreadyInCrew() { return new ServiceException("请先退出当前试玩队", 409); }
    private static ServiceException changed() { return new ServiceException("试玩队状态已变化，请重试", 409); }
}
