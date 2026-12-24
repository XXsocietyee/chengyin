package com.chengyinhub.business.service.impl;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.Date;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import com.chengyinhub.business.domain.PlayInvite;
import com.chengyinhub.business.domain.PlayPresenceCandidate;
import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.dto.CommunityReportSubmitRequest;
import com.chengyinhub.business.domain.vo.PlayPresenceView;
import com.chengyinhub.business.mapper.PlayInviteMapper;
import com.chengyinhub.business.mapper.PlayPresenceMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.CommunityTrustService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IPlayInviteService;
import com.chengyinhub.business.service.IPlayPresenceService;
import com.chengyinhub.business.service.IPlayTeamService;
import com.chengyinhub.business.service.support.CanonicalDigest;
import com.chengyinhub.business.service.support.CommunityReportPolicy;
import com.chengyinhub.business.service.support.PlayCrewService;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.StringUtils;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 一起玩·邀请、拉黑、举报。合同见 docs/api/play-invites.md。
 *
 * <p>锁顺序(防死锁,与账号注销一致):先两个人的账号行按 id 升序,再邀请行,最后队伍行
 * (PlayCrewService / PlayTeamServiceImpl 内部)。accept 先不加锁读邀请拿到两人 id,锁账号后再锁邀请行重查;
 * decline / cancel 只锁邀请行。发送只锁两个账号行:同一发起人、同一对人的发送因此串行,
 * READ_COMMITTED 让等锁的一方读到先到者已提交的行 —— 同一 requestId 的并发重试拿回同一条邀请。
 *
 * <p>队伍只在接受时建:免费队走 {@link PlayCrewService#admit},活动队走既有 {@link IPlayTeamService#join}
 * (票、审核、拉黑、满员都按它原来的检查)。
 */
@Service
public class PlayInviteServiceImpl implements IPlayInviteService
{
    public static final int RECEIVED_IN_PRESENCE = 10;
    public static final int RECEIVED_IN_LIST = 20;
    public static final int SENT_IN_LIST = PlayInviteRules.RATE_MAX;
    public static final int CLEANUP_BATCH = 20;
    public static final int NOTE_MAX = 200;
    public static final String TITLE_FALLBACK = "一起玩";
    /** 城市玩法没有库里的名字,用固定中文名。 */
    static final Map<String, String> CITY_GAME_TITLES = Map.of(
            "monopoly", "城市大富翁", "mist", "迷雾探索", "orienteering", "城市定向");
    private static final Pattern INVITE_REF = Pattern.compile("^[A-Za-z0-9_-]{22}$");
    private static final ZoneId EVENT_ZONE = ZoneId.of("Asia/Shanghai");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final PlayInviteMapper invites;
    private final PlayPresenceMapper facts;
    private final PlayTeamMapper teams;
    private final IPlayPresenceService presence;
    private final PlayTogetherFeatureGate gate;
    private final PlayCrewService crews;
    private final IPlayTeamService events;
    private final IImService im;
    private final CommunityTrustService reports;
    private final boolean teenAccessEnabled;
    private Clock clock = Clock.systemUTC();

    public PlayInviteServiceImpl(PlayInviteMapper invites, PlayPresenceMapper facts, PlayTeamMapper teams,
            @Lazy IPlayPresenceService presence, PlayTogetherFeatureGate gate, @Lazy PlayCrewService crews,
            @Lazy IPlayTeamService events, @Lazy IImService im, @Lazy CommunityTrustService reports,
            @Value("${chengyin.age-policy.teen-access-enabled:false}") boolean teenAccessEnabled)
    {
        this.invites = invites;
        this.facts = facts;
        this.teams = teams;
        this.presence = presence;
        this.gate = gate;
        this.crews = crews;
        this.events = events;
        this.im = im;
        this.reports = reports;
        this.teenAccessEnabled = teenAccessEnabled;
    }

    /** 测试拨钟用。 */
    void setClock(Clock clock)
    {
        this.clock = clock;
    }

    // ------------------------------------------------------------------ send

    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Map<String, Object> send(Long memberId, String requestId, PlayPresenceScope scope, String personRef)
    {
        long me = requireMember(memberId);
        requireOn();
        UUID request = parseRequest(requestId);
        if (scope == null)
        {
            throw PlayInviteException.badRequest();
        }
        String key = requestKey(me, request);
        // 已提交的重试:不看对方现在还在不在,直接回同一条
        PlayInvite replay = invites.selectByRequestKey(key);
        if (replay != null)
        {
            return sentAnswer(replay, me);
        }
        if (StringUtils.isBlank(personRef))
        {
            throw PlayInviteException.personUnavailable();
        }
        // 在场名单的同一套规则(在场、让看、账号正常、拉黑、EVENT 报名、年龄):认不出 = 不能邀请
        Long target = presence.resolvePersonRef(me, scope, personRef.trim());
        if (target == null || target == me)
        {
            throw PlayInviteException.personUnavailable();
        }
        long other = target;
        lockPair(me, other, true);
        // 等锁期间先到的同一 requestId 已提交:READ_COMMITTED 读得到
        replay = invites.selectByRequestKey(key);
        if (replay != null)
        {
            return sentAnswer(replay, me);
        }
        long now = clock.millis();
        PlayInvite open = invites.selectOpenBetween(me, other, now);
        if (open != null)
        {
            // 一对人同时只有一条开着的邀请。我发过的(被拒了也一样)→ 回那一条 SENT;对方发给我的 → RECEIVED,可以直接接受
            return sentAnswer(open, me);
        }
        if (invites.countSentSince(me, now - PlayInviteRules.RATE_WINDOW_MS) >= PlayInviteRules.RATE_MAX)
        {
            throw PlayInviteException.limit();
        }
        if (invites.countDeclinedSince(me, other, now - PlayInviteRules.DECLINE_COOLDOWN_MS) > 0)
        {
            throw PlayInviteException.personUnavailable();
        }
        if (scope.getKind() == PlayPresenceScope.Kind.EVENT)
        {
            requireEventSeat(me, other, scope, now);
        }
        invites.deleteOlderThan(now - PlayInviteRules.RETENTION_MS, CLEANUP_BATCH);
        PlayInvite row = new PlayInvite();
        row.setInviteRef(newRef());
        row.setRequestKey(key);
        row.setSenderMemberId(me);
        row.setReceiverMemberId(other);
        row.setScopeKind(scope.getKind().name());
        row.setScopeId(scope.getId());
        row.setScopeCity(scope.getCity());
        row.setTitle(title(scope));
        row.setState(PlayInvite.SENT);
        row.setCreatedMs(now);
        row.setExpiresMs(now + PlayInviteRules.LIFETIME_MS);
        try
        {
            if (invites.insert(row) != 1)
            {
                throw PlayInviteException.gone();
            }
        }
        catch (DuplicateKeyException raced)
        {
            PlayInvite winner = invites.selectByRequestKey(key);
            if (winner == null)
            {
                throw PlayInviteException.gone();
            }
            return sentAnswer(winner, me);
        }
        notifyReceiver(row);
        return sentAnswer(row, me);
    }

    /**
     * 推送接入点(#474)。本 PR 不发推送、不发聊天消息。接推送时在这里注册 afterCommit,
     * 只带 inviteRef,不带发起人 id;收的人打开 App 后用 GET /api/play/invites 取详情。
     */
    void notifyReceiver(PlayInvite invite)
    {
        // 故意留空,见 #474
    }

    private void requireEventSeat(long me, long other, PlayPresenceScope scope, long now)
    {
        String today = LocalDate.now(clock.withZone(EVENT_ZONE)).toString();
        Long eventId = scope.numericId();
        if (facts.countValidEventEntry(eventId, me, today) <= 0 || facts.countValidEventEntry(eventId, other, today) <= 0)
        {
            throw PlayInviteException.personUnavailable();
        }
        Long team = invites.selectEventSeat(me, eventId, new Date(now));
        if (team == null || teams.selectActiveMember(team, other) != null)
        {
            throw PlayInviteException.personUnavailable();
        }
    }

    private Map<String, Object> sentAnswer(PlayInvite invite, long me)
    {
        boolean sender = invite.getSenderMemberId() != null && invite.getSenderMemberId() == me;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("inviteId", invite.getInviteRef());
        long now = clock.millis();
        out.put("state", sender ? PlayInviteRules.visibleState(invite, true, now)
                : PlayInviteRules.openFor(invite, false, now) ? "RECEIVED" : PlayInviteRules.visibleState(invite, false, now));
        out.put("expiresAt", invite.getExpiresMs());
        return out;
    }

    // ------------------------------------------------------------------ lists

    @Override
    public Map<String, Object> open(Long memberId)
    {
        long me = requireMember(memberId);
        Map<String, Object> out = new LinkedHashMap<>();
        if (!gate.isEnabled())
        {
            out.put("received", Collections.emptyList());
            out.put("sent", Collections.emptyList());
            return out;
        }
        long now = clock.millis();
        List<Map<String, Object>> received = new ArrayList<>();
        List<Map<String, Object>> sent = new ArrayList<>();
        for (PlayInvite row : safe(invites.selectOpen(me, now, RECEIVED_IN_LIST, SENT_IN_LIST, null, null)))
        {
            if ("RECEIVED".equals(row.getDirection()))
            {
                received.add(body(row, false, now));
            }
            else if ("SENT".equals(row.getDirection()))
            {
                sent.add(body(row, true, now));
            }
        }
        out.put("received", received);
        out.put("sent", sent);
        return out;
    }

    /** 列表里的一条邀请。没有会员 id、位置、距离、进度。 */
    static Map<String, Object> body(PlayInvite row, boolean sender, long now)
    {
        Map<String, Object> person = new LinkedHashMap<>();
        person.put("nickname", StringUtils.isBlank(row.getOtherNickname())
                ? PlayPresenceServiceImpl.NICKNAME_FALLBACK : row.getOtherNickname());
        person.put("avatar", StringUtils.isBlank(row.getOtherAvatar()) ? null : row.getOtherAvatar());
        Map<String, Object> scope = new LinkedHashMap<>();
        scope.put("kind", row.getScopeKind());
        scope.put("id", row.getScopeId());
        if (row.getScopeCity() != null)
        {
            scope.put("city", row.getScopeCity());
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("inviteId", row.getInviteRef());
        out.put(sender ? "to" : "from", person);
        out.put("scope", scope);
        out.put("title", row.getTitle());
        out.put("state", PlayInviteRules.visibleState(row, sender, now));
        out.put("expiresAt", row.getExpiresMs());
        return out;
    }

    @Override
    public void decorate(long viewerId, PlayPresenceScope scope, List<Long> personIds, PlayPresenceView view)
    {
        if (view == null || scope == null)
        {
            return;
        }
        long now = clock.millis();
        boolean event = scope.getKind() == PlayPresenceScope.Kind.EVENT;
        // 唯一一条 SQL:收到的(最多 10)+ 发出的 + EVENT 时我有没有空位的活动队
        List<PlayInvite> rows = safe(invites.selectOpen(viewerId, now, RECEIVED_IN_PRESENCE, SENT_IN_LIST,
                event ? scope.numericId() : null, new Date(now)));
        Set<Long> sentTo = new HashSet<>();
        boolean seat = false;
        List<Object> received = new ArrayList<>();
        for (PlayInvite row : rows)
        {
            if ("SEAT".equals(row.getDirection()))
            {
                seat = true;
            }
            else if ("SENT".equals(row.getDirection()))
            {
                sentTo.add(row.getReceiverMemberId());
            }
            else if ("RECEIVED".equals(row.getDirection()) && received.size() < RECEIVED_IN_PRESENCE)
            {
                received.add(body(row, false, now));
            }
        }
        List<PlayPresenceView.Person> people = view.getPeople();
        for (int i = 0; people != null && i < people.size() && i < personIds.size(); i++)
        {
            PlayPresenceView.Person person = people.get(i);
            person.setInvite(PlayInviteRules.personState(PlayPresenceRules.TEAM.equals(person.getRelation()),
                    sentTo.contains(personIds.get(i)), event && !seat));
        }
        view.setInvites(received);
    }

    // ------------------------------------------------------------------ accept

    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public PlayCrewService.View accept(Long memberId, String inviteId)
    {
        long me = requireMember(memberId);
        requireOn();
        // 锁序与账号注销一致:先两个账号行(升序),再邀请行。注销先锁账号再删邀请行,反过来会互等成死锁。
        // 所以这里先不加锁读一次,只为拿到两人的 id。
        PlayInvite seen = readInvite(inviteId, false);
        if (seen.getReceiverMemberId() == null || seen.getReceiverMemberId() != me || seen.getSenderMemberId() == null)
        {
            throw PlayInviteException.gone();
        }
        if (PlayInvite.ACCEPTED.equals(seen.getState()))
        {
            // 连点 / 两台设备:第二次拿回同一支队
            return alreadyAccepted(seen, me);
        }
        long sender = seen.getSenderMemberId();
        boolean accountsOk = lockPair(sender, me, false);
        // 锁住账号后再锁邀请行,在这一行上重查状态、收件人与到期(等锁期间可能被撤回、接受或随注销删掉)
        PlayInvite invite = readInvite(inviteId, true);
        if (invite.getReceiverMemberId() == null || invite.getReceiverMemberId() != me
                || !Long.valueOf(sender).equals(invite.getSenderMemberId()))
        {
            throw PlayInviteException.gone();
        }
        if (PlayInvite.ACCEPTED.equals(invite.getState()))
        {
            return alreadyAccepted(invite, me);
        }
        long now = clock.millis();
        if (!accountsOk || !PlayInviteRules.openFor(invite, false, now))
        {
            throw PlayInviteException.gone();
        }
        PlayPresenceScope scope = scopeOf(invite);
        boolean event = scope.getKind() == PlayPresenceScope.Kind.EVENT;
        if (!pairAllowedNow(sender, me, scope, now))
        {
            throw PlayInviteException.gone();
        }
        PlayCrewService.View view = event ? joinEventTeam(sender, me, scope, now) : joinFreeTeam(invite, sender, me);
        if (invites.close(invite.getId(), List.of(PlayInvite.SENT), PlayInvite.ACCEPTED, now, view.teamId()) != 1)
        {
            throw PlayInviteException.gone();
        }
        return view;
    }

    /** 接受时重查:任一方向拉黑、两个账号都正常、EVENT 两人都有今天的有效报名、年龄(陌生人之间都要确认成年)。 */
    private boolean pairAllowedNow(long sender, long receiver, PlayPresenceScope scope, long now)
    {
        boolean event = scope.getKind() == PlayPresenceScope.Kind.EVENT;
        String today = LocalDate.now(clock.withZone(EVENT_ZONE)).toString();
        List<PlayPresenceCandidate> rows = safe(facts.selectCandidates(sender, List.of(sender, receiver),
                scope.getKind().name(), scope.getId(), event ? scope.numericId() : null, today));
        PlayPresenceCandidate senderRow = null;
        PlayPresenceCandidate receiverRow = null;
        for (PlayPresenceCandidate row : rows)
        {
            if (row.getMemberId() != null && row.getMemberId() == sender)
            {
                senderRow = row;
            }
            else if (row.getMemberId() != null && row.getMemberId() == receiver)
            {
                receiverRow = row;
            }
        }
        boolean teammates = safe(facts.selectLiveTeammateIds(sender, new Date(now),
                PlayPresenceServiceImpl.TEAMMATE_LIMIT)).contains(receiver);
        return PlayInviteRules.pairAllowed(senderRow, receiverRow, teammates, event,
                LocalDate.now(clock.withZone(ZoneOffset.UTC)), teenAccessEnabled);
    }

    private PlayCrewService.View joinFreeTeam(PlayInvite invite, long sender, long receiver)
    {
        UUID request = UUID.nameUUIDFromBytes(("play-invite:" + invite.getInviteRef()).getBytes(StandardCharsets.UTF_8));
        try
        {
            return crews.admit(sender, receiver, request);
        }
        catch (ServiceException refused)
        {
            String code = refused.getDetailMessage();
            if (PlayCrewService.FULL.equals(code))
            {
                throw PlayInviteException.teamFull();
            }
            if (PlayCrewService.ALREADY_IN.equals(code))
            {
                throw PlayInviteException.alreadyInTeam();
            }
            throw PlayInviteException.gone();
        }
    }

    /** 活动队:发起人所在、这一场、还在招募的队;入队走既有 join(票、审核、拉黑、满员都按它原来的检查)。 */
    private PlayCrewService.View joinEventTeam(long sender, long receiver, PlayPresenceScope scope, long now)
    {
        Long teamId = invites.selectEventSeat(sender, scope.numericId(), new Date(now));
        if (teamId == null)
        {
            if (senderInFullEventTeam(sender, scope, now))
            {
                throw PlayInviteException.teamFull();
            }
            throw PlayInviteException.gone();
        }
        if (teams.selectActiveMember(teamId, receiver) != null)
        {
            throw PlayInviteException.alreadyInTeam();
        }
        PlayTeam team = teams.selectPlayTeamById(teamId);
        if (team == null || PlayTeam.isCrew(team) || StringUtils.isBlank(team.getInviteCode()))
        {
            throw PlayInviteException.gone();
        }
        try
        {
            events.join(team.getInviteCode(), receiver);
        }
        catch (IPlayTeamService.TeamRejection refused)
        {
            if ("TEAM_FULL".equals(refused.getErrorCode()))
            {
                throw PlayInviteException.teamFull();
            }
            if ("ALREADY_JOINED".equals(refused.getErrorCode()))
            {
                throw PlayInviteException.alreadyInTeam();
            }
            throw PlayInviteException.gone();
        }
        catch (IllegalStateException | IllegalArgumentException refused)
        {
            throw PlayInviteException.gone();
        }
        return teamView(receiver, teamId);
    }

    private boolean senderInFullEventTeam(long sender, PlayPresenceScope scope, long now)
    {
        return Boolean.TRUE.equals(invites.inFullEventTeam(sender, scope.numericId(), new Date(now)));
    }

    private PlayCrewService.View alreadyAccepted(PlayInvite invite, long me)
    {
        if (invite.getTeamId() == null)
        {
            throw PlayInviteException.gone();
        }
        return teamView(me, invite.getTeamId());
    }

    private PlayCrewService.View teamView(long member, long teamId)
    {
        try
        {
            return crews.anyTeamView(member, teamId);
        }
        catch (ServiceException gone)
        {
            throw PlayInviteException.gone();
        }
    }

    // ------------------------------------------------------------------ decline / cancel

    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Map<String, Object> decline(Long memberId, String inviteId)
    {
        long me = requireMember(memberId);
        PlayInvite invite = lockInvite(inviteId);
        if (invite.getReceiverMemberId() == null || invite.getReceiverMemberId() != me)
        {
            throw PlayInviteException.gone();
        }
        long now = clock.millis();
        if (PlayInviteRules.openFor(invite, false, now))
        {
            if (invites.decline(invite.getId(), now) != 1)
            {
                throw PlayInviteException.gone();
            }
            return Map.of("state", PlayInvite.DECLINED);
        }
        return Map.of("state", PlayInviteRules.visibleState(invite, false, now));
    }

    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Map<String, Object> cancel(Long memberId, String inviteId)
    {
        long me = requireMember(memberId);
        PlayInvite invite = lockInvite(inviteId);
        if (invite.getSenderMemberId() == null || invite.getSenderMemberId() != me)
        {
            throw PlayInviteException.gone();
        }
        long now = clock.millis();
        if (PlayInviteRules.openFor(invite, true, now))
        {
            // 被拒过的也照样「取消成功」:发起人看不出被拒;declined_ms 保留,24 小时规则照算
            if (invites.close(invite.getId(), List.of(PlayInvite.SENT, PlayInvite.DECLINED), PlayInvite.CANCELLED,
                    now, null) != 1)
            {
                throw PlayInviteException.gone();
            }
            return Map.of("state", PlayInvite.CANCELLED);
        }
        return Map.of("state", PlayInviteRules.visibleState(invite, true, now));
    }

    // ------------------------------------------------------------------ block / report

    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Map<String, Object> block(Long memberId, PlayPresenceScope scope, String personRef)
    {
        long me = requireMember(memberId);
        long target = shownPerson(me, scope, personRef);
        im.block(me, target);
        // 两人之间开着的邀请(任一方向)一起作废;下次在场名单回答里两人互相消失(名单规则本来就排除拉黑)
        invites.cancelBetween(me, target, clock.millis());
        return Map.of("blocked", true);
    }

    @Override
    public Map<String, Object> report(Long memberId, PlayPresenceScope scope, String personRef, String reason,
            String note)
    {
        long me = requireMember(memberId);
        String code = reason == null ? "" : reason.trim().toUpperCase(java.util.Locale.ROOT);
        if (!CommunityReportPolicy.codes().contains(code))
        {
            throw PlayInviteException.badRequest();
        }
        String text = note == null ? "" : note.trim();
        if (text.length() > NOTE_MAX)
        {
            throw PlayInviteException.badRequest();
        }
        long target = shownPerson(me, scope, personRef);
        String game = scope.getKind().name() + ":" + scope.getId() + (scope.getCity() == null ? "" : ":" + scope.getCity());
        // 审核台看得到:被举报的会员(targetId)+ 在哪个游戏里(说明第一行)。举报人只拿到 {reported:true}。
        String description = "一起玩名单举报 · 游戏 " + game + " 《" + title(scope) + "》"
                + (text.isEmpty() ? "" : "\n" + text);
        CommunityReportSubmitRequest request = new CommunityReportSubmitRequest();
        request.setTargetType("MEMBER");
        request.setTargetId(target);
        request.setReasonCode(code);
        request.setPolicyVersion(CommunityReportPolicy.VERSION);
        request.setDescription(description);
        // 同一个人、同一个游戏、同一原因与说明重复提交 → 同一条举报(既有幂等),不刷审核台
        request.setRequestId("play-" + CanonicalDigest.sha256Hex(CanonicalDigest.join("play-report",
                Long.toString(me), Long.toString(target), game, code, text)).substring(0, 48));
        reports.submitReport(me, request);
        return Map.of("reported", true);
    }

    private long shownPerson(long me, PlayPresenceScope scope, String personRef)
    {
        if (scope == null)
        {
            throw PlayInviteException.badRequest();
        }
        if (StringUtils.isBlank(personRef))
        {
            throw PlayInviteException.personUnavailable();
        }
        Long target = presence.resolveShownPersonRef(me, scope, personRef.trim());
        if (target == null || target == me)
        {
            throw PlayInviteException.personUnavailable();
        }
        return target;
    }

    // ------------------------------------------------------------------ hooks

    @Override
    public void senderLeft(long memberId, PlayPresenceScope scope)
    {
        if (memberId <= 0 || scope == null)
        {
            return;
        }
        invites.cancelSentInScope(memberId, scope.getKind().name(), scope.getId(), clock.millis());
    }

    @Override
    public void eraseMember(Long memberId)
    {
        if (memberId == null || memberId <= 0)
        {
            return;
        }
        invites.deleteByMember(memberId);
    }

    // ------------------------------------------------------------------ helpers

    private void requireOn()
    {
        if (!gate.isEnabled())
        {
            throw PlayInviteException.off();
        }
    }

    /**
     * 两个账号行按 id 升序加锁。发送时被邀请人账号不正常 → PERSON_UNAVAILABLE;接受时任何一方不正常 → false。
     * 本人账号不正常 → 401。
     */
    private boolean lockPair(long me, long other, boolean sending)
    {
        long first = Math.min(me, other);
        long second = Math.max(me, other);
        Long a = invites.lockActiveAccount(first);
        Long b = invites.lockActiveAccount(second);
        boolean meOk = (first == me ? a : b) != null;
        boolean otherOk = (first == other ? a : b) != null;
        if (sending)
        {
            if (!meOk)
            {
                throw new PlayInviteException(401, "UNAUTHORIZED", "请先登录");
            }
            if (!otherOk)
            {
                throw PlayInviteException.personUnavailable();
            }
            return true;
        }
        return meOk && otherOk;
    }

    private PlayInvite lockInvite(String inviteId)
    {
        return readInvite(inviteId, true);
    }

    private PlayInvite readInvite(String inviteId, boolean lock)
    {
        if (inviteId == null || !INVITE_REF.matcher(inviteId.trim()).matches())
        {
            throw PlayInviteException.badRequest();
        }
        PlayInvite invite = lock ? invites.selectByRefForUpdate(inviteId.trim()) : invites.selectByRef(inviteId.trim());
        if (invite == null)
        {
            throw PlayInviteException.gone();
        }
        return invite;
    }

    private static PlayPresenceScope scopeOf(PlayInvite invite)
    {
        return PlayPresenceScope.of(PlayPresenceScope.Kind.valueOf(invite.getScopeKind()), invite.getScopeId(),
                invite.getScopeCity());
    }

    private String title(PlayPresenceScope scope)
    {
        String title = scope.getKind() == PlayPresenceScope.Kind.CITY_GAME ? CITY_GAME_TITLES.get(scope.getId())
                : invites.selectTitle(scope.getKind().name(), scope.numericId());
        if (StringUtils.isBlank(title))
        {
            return TITLE_FALLBACK;
        }
        title = title.trim();
        return title.length() > 100 ? title.substring(0, 100) : title;
    }

    static String requestKey(long member, UUID request)
    {
        return CanonicalDigest.sha256Hex(CanonicalDigest.join("play-invite", Long.toString(member), request.toString()));
    }

    private static UUID parseRequest(String requestId)
    {
        if (requestId == null)
        {
            throw PlayInviteException.badRequest();
        }
        try
        {
            return UUID.fromString(requestId.trim());
        }
        catch (IllegalArgumentException malformed)
        {
            throw PlayInviteException.badRequest();
        }
    }

    /** 16 字节随机数的 base64url(22 位),不是计数器,猜不到别人的邀请。 */
    static String newRef()
    {
        byte[] bytes = new byte[16];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static long requireMember(Long memberId)
    {
        if (memberId == null || memberId <= 0)
        {
            throw new PlayInviteException(401, "UNAUTHORIZED", "请先登录");
        }
        return memberId;
    }

    private static <T> List<T> safe(List<T> list)
    {
        return list == null ? Collections.emptyList() : list;
    }
}
