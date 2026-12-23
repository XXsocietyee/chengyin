package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CrewPhrase;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.PlayCrewOpen;
import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayCrewMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Predicate;
import org.springframework.context.annotation.Lazy;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 一起玩的队伍:不需要票、不绑定场次或主题的免费私密队,最多 4 人,建队 12 小时后结束。
 *
 * <p>成员、人数、到期与群聊都落在 play_team / play_team_member / team_&lt;id&gt; 会话上;
 * play_crew 只存建队幂等键与邀请码。活动队伍(owner_type=2)的任何入口都不认这种队。
 * 开关 feature.flag.playTogether 默认关:关着时只能查看与退出,不能新建或加入。
 */
@Service
public class PlayCrewService {
    public static final String SWITCH_KEY = "feature.flag.playTogether";
    public static final String TITLE = "一起玩的队伍";
    public static final int LIMIT = 4;
    public static final long LIFETIME_HOURS = 12;

    public static final String GONE = "CREW_GONE";
    public static final String FULL = "CREW_FULL";
    public static final String ALREADY_IN = "ALREADY_IN_CREW";
    public static final String CHANGED = "CREW_CHANGED";
    public static final String BAD_REQUEST = "CREW_BAD_REQUEST";
    public static final String OFF = "CREW_OFF";
    public static final String PHRASE_UNKNOWN = "PHRASE_UNKNOWN";
    public static final String PHRASE_TOO_FAST = "PHRASE_TOO_FAST";
    /** 一键短句:每人每分钟最多 20 条;同一句话在同一队里每人 5 秒内最多一次。 */
    public static final int PHRASES_PER_MINUTE = 20;
    public static final int SAME_PHRASE_SECONDS = 5;
    private static final List<String> PHRASE_MARKERS = Arrays.stream(CrewPhrase.values()).map(CrewPhrase::marker).toList();
    public static final String NOT_LEADER = "CREW_NOT_LEADER";

    private static final String ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final SecureRandom RANDOM = new SecureRandom();
    private final PlayCrewMapper crews;
    private final PlayTeamMapper teams;
    private final IImService channels;
    private final ISysConfigService config;

    public PlayCrewService(PlayCrewMapper crews, PlayTeamMapper teams, @Lazy IImService channels,
                           ISysConfigService config) {
        this.crews = crews;
        this.teams = teams;
        this.channels = channels;
        this.config = config;
    }

    /** JSON 字段名与 App 一致(app PR #763):text = 中文原文,textEn = 英文。 */
    public record Phrase(String phraseId, String text, String textEn) {}

    public record Sent(long messageId, long sentAt) {}

    /** open:这支队现在是否出现在游戏频道页的公开列表里(docs/api/play-open-teams.md)。 */
    public record View(long teamId, long conversationId, boolean leader, int count, String code, long expiresAt,
                       boolean open) {
        public View(long teamId, long conversationId, boolean leader, int count, String code, long expiresAt) {
            this(teamId, conversationId, leader, count, code, expiresAt, false);
        }
    }

    /** 配置缺失、读失败或不是 true/1 时都算关。 */
    public boolean enabled() {
        try {
            String value = config.selectConfigByKey(SWITCH_KEY);
            return value != null && ("true".equalsIgnoreCase(value.trim()) || "1".equals(value.trim()));
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    public static boolean live(PlayTeam team) {
        return PlayTeam.isCrew(team) && team.getExpireTime() != null && team.getExpireTime().after(new Date())
                && team.getLeaderMemberId() != null && team.getLeaderMemberId() > 0
                && Long.valueOf(-team.getLeaderMemberId()).equals(team.getOwnerId())
                && Integer.valueOf(1).equals(team.getJoinMode())
                && (Integer.valueOf(PlayTeam.STATUS_RECRUITING).equals(team.getStatus())
                    || Integer.valueOf(PlayTeam.STATUS_LOCKED).equals(team.getStatus()));
    }

    /** 群聊读写与提醒的实时闸:队还在、本人还在队里、本人与队长账号都正常。群成员行不能单独授权。 */
    public boolean permits(PlayTeam team, Long member) {
        return member != null && member > 0 && live(team) && team.getId() != null
                && crews.allowed(team.getId(), member, new Date());
    }

    // 每个写操作都先锁本人账号行,再锁队伍行。同一个人不能同时进两个队;READ_COMMITTED 让等锁之后读到最新名单。
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public View create(Long member, UUID request) {
        return create(member, request, null, false);
    }

    /**
     * scope 为空 = 与原来完全一样。带 scope 时记下这支队属于哪个游戏;open=true 时出现在这个游戏的公开列表里。
     * 游戏是否存在由调用方(PlayOpenTeamService)先查。同一 requestId 重试回原来那支队,不改它的 scope / open。
     */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public View create(Long member, UUID request, PlayPresenceScope scope, boolean open) {
        requireOn();
        if (request == null || (open && scope == null)) throw invalid();
        lock(member);
        String key = createKey(member, request);
        Long existing = crews.created(key);
        if (existing != null) return view(locked(existing), member);
        if (crews.currentTeam(member, new Date()) != null) throw alreadyInCrew();

        PlayTeam team = new PlayTeam();
        team.setOwnerType(PlayTeam.OWNER_TYPE_CREW);
        team.setOwnerId(-member);
        team.setLeaderMemberId(member);
        team.setJoinMode(1);
        team.setTitle(TITLE);
        team.setStatus(PlayTeam.STATUS_RECRUITING);
        team.setMaxMembers(LIMIT);
        team.setJoinedCount(1);
        team.setExpireTime(Date.from(Instant.now().plus(LIFETIME_HOURS, ChronoUnit.HOURS)
                .truncatedTo(ChronoUnit.SECONDS)));
        // 旧列 invite_code 不能为空,填一个兑换不了的随机值;只有 play_crew.join_code 能加入。
        team.setInviteCode(UUID.randomUUID().toString().replace("-", ""));
        if (teams.insertPlayTeam(team) != 1 || team.getId() == null || team.getId() <= 0) throw changed();
        bind(team.getId(), member, key);
        enroll(team.getId(), member, 1);
        if (scope != null && crews.insertOpen(team.getId(), scope.getKind().name(), scope.getId(),
                scope.getCity() == null ? "" : scope.getCity(), open ? 1 : 0, System.currentTimeMillis()) != 1)
            throw changed();
        return view(locked(team.getId()), member);
    }

    /** 本人 id 与 requestId 的 SHA-256;表里因此不存成员 id。 */
    static String createKey(long member, UUID request) {
        return CanonicalDigest.sha256Hex(CanonicalDigest.join("play-crew", Long.toString(member), request.toString()));
    }

    private void bind(Long team, Long member, String key) {
        for (int attempt = 0; attempt < 4; attempt++) {
            StringBuilder code = new StringBuilder(10);
            for (int i = 0; i < 10; i++) code.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
            try {
                if (crews.bind(team, member, key, code.toString()) != 1) throw changed();
                return;
            } catch (DuplicateKeyException collision) {
                if (attempt == 3) throw changed();
            }
        }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public View join(Long member, String input) {
        requireOn();
        if (input == null || !input.trim().matches("[2-9A-HJ-NP-Za-hj-np-z]{10}")) throw invalid();
        lock(member);
        Long id = crews.lookup(input.trim().toUpperCase(Locale.ROOT));
        return seat(member, id, null, null);
    }

    /**
     * 从公开列表加入(PlayOpenTeamService.joinOpen,teamRef 已认出 id)。与 join 同一套检查、同一锁序(先本人账号,再队伍行),
     * 另外在锁住的队伍行上重查:队仍公开、仍是这个游戏(listKey),以及调用方给的可见规则(年龄、与任一队员的拉黑)。
     * 不公开、不是这个游戏、看不到 —— 都与「队不存在」同一句话。
     */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public View joinListed(Long member, Long id, String listKey, Predicate<List<Long>> visible) {
        requireOn();
        if (listKey == null || visible == null) throw invalid();
        lock(member);
        return seat(member, id, listKey, visible);
    }

    private View seat(Long member, Long id, String listKey, Predicate<List<Long>> visible) {
        PlayTeam team = locked(id);
        if (!permits(team, team.getLeaderMemberId())) throw unavailable();
        if (listKey != null) {
            PlayCrewOpen row = crews.openRow(id);
            if (row == null || !row.open() || !listKey.equals(row.listKey())) throw unavailable();
        }
        Long current = crews.currentTeam(member, new Date());
        if (id.equals(current)) return view(team, member);
        if (current != null) throw alreadyInCrew();
        // 退出过、被移出过的人不能拿旧码回来;被举报的队不再收人。
        if (teams.selectMemberRow(id, member) != null || teams.countOpenReports(id) > 0) throw unavailable();
        // 任一方拉黑了对方:与「队不存在」同一句话,不暴露拉黑关系。
        var actives = teams.selectActiveMembers(id);
        for (var active : actives) {
            if (channels.isBlockedBetween(member, active.getMemberId())) throw unavailable();
        }
        if (visible != null && !visible.test(actives.stream().map(PlayTeamMember::getMemberId).toList()))
            throw unavailable();
        if (!Integer.valueOf(LIMIT).equals(team.getMaxMembers()) || teams.reserveSlot(id) != 1) throw full();
        enroll(id, member, 0);
        return view(locked(id), member);
    }

    /** 队长打开 / 关上公开列表。重复发同一个值没关系。关(open=false)在开关关着时也能做。 */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public View setOpen(Long member, Long id, Boolean open) {
        if (open == null || id == null || id <= 0) throw invalid();
        if (open) requireOn();
        lock(member);
        PlayTeam team = locked(id);
        if (!permits(team, member)) throw unavailable();
        if (!member.equals(team.getLeaderMemberId())) throw notLeader();
        PlayCrewOpen row = crews.openRow(id);
        // 建队时没带游戏的队不能公开:不知道该出现在哪个游戏里。
        if (row == null) throw invalid();
        if (row.open() != open && crews.updateOpen(id, open ? 1 : 0, System.currentTimeMillis()) != 1) throw changed();
        return view(team, member);
    }

    /**
     * 队长把一个人移出队。锁序同邀请:两个账号行按 id 升序,再队伍行。被移出的人成员行留着(status=3),
     * 所以这支队活着的时候他从列表、邀请码、邀请都回不来(都查 selectMemberRow)。重复移出回同样结果。
     * 开关关着也能移出,免得队长没法处理捣乱的人。
     */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Map<String, Boolean> remove(Long leader, Long id, Long target) {
        if (id == null || id <= 0 || target == null || target <= 0) throw invalid();
        if (leader == null || leader <= 0) throw new ServiceException("请先登录", 401);
        if (leader.equals(target)) throw invalid();
        if (leader < target) { lock(leader); crews.lockAccount(target); }
        else { crews.lockAccount(target); lock(leader); }
        PlayTeam team = locked(id);
        if (!permits(team, leader)) throw unavailable();
        if (!leader.equals(team.getLeaderMemberId())) throw notLeader();
        PlayTeamMember row = teams.selectMemberRow(id, target);
        if (row == null) throw unavailable();
        if (Integer.valueOf(PlayTeamMember.STATUS_JOINED).equals(row.getStatus())) {
            if (teams.markMemberStatus(id, target, PlayTeamMember.STATUS_JOINED, PlayTeamMember.STATUS_KICKED) != 1
                    || teams.releaseSlot(id) != 1) throw changed();
            channels.leaveTeamGroup(id, target);
        }
        return Map.of("removed", true);
    }

    /** 账号注销:此人当队长的队不再出现在任何公开列表里(这些队本来也已不算活着)。 */
    public void eraseMember(Long member) {
        if (member != null && member > 0) crews.eraseLeader(member);
    }

    /**
     * 邀请被接受(PlayInviteServiceImpl.accept):guest 进 host 现在的免费队;host 没有队就以他为队长新建一个。
     * 与 join 同一套检查(队还活着、退出过不能回来、被举报的队不收人、与任一队员有拉黑、满员)。
     * request 由邀请编号推出,重放不会多建队。调用方已按 id 升序锁好两人账号行。
     */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public View admit(Long host, Long guest, UUID request) {
        requireOn();
        if (host == null || guest == null || host.equals(guest) || request == null) throw invalid();
        lock(host);
        lock(guest);
        Date now = new Date();
        Long hostTeam = crews.currentTeam(host, now);
        Long guestTeam = crews.currentTeam(guest, now);
        if (guestTeam != null) {
            if (guestTeam.equals(hostTeam)) return view(locked(guestTeam), guest);
            throw alreadyInCrew();
        }
        Long id = hostTeam != null ? hostTeam : create(host, request).teamId();
        PlayTeam team = locked(id);
        if (!permits(team, team.getLeaderMemberId())) throw unavailable();
        if (teams.selectMemberRow(id, guest) != null || teams.countOpenReports(id) > 0) throw unavailable();
        for (var active : teams.selectActiveMembers(id)) {
            if (channels.isBlockedBetween(guest, active.getMemberId())) throw unavailable();
        }
        if (!Integer.valueOf(LIMIT).equals(team.getMaxMembers()) || teams.reserveSlot(id) != 1) throw full();
        enroll(id, guest, 0);
        return view(locked(id), guest);
    }

    /** 任意队伍(免费队或活动队)里本人的队伍视图;不是在队成员 → CREW_GONE。只给邀请接受后回显用。 */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public View anyTeamView(Long member, Long id) {
        if (member == null || id == null || id <= 0) throw unavailable();
        PlayTeam team = teams.selectPlayTeamById(id);
        if (team == null || !id.equals(team.getId())) throw unavailable();
        if (PlayTeam.isCrew(team)) return view(locked(id), member);
        var row = teams.selectActiveMember(id, member);
        Long conversation = crews.conversation(id, member);
        if (row == null || conversation == null || conversation <= 0) throw unavailable();
        boolean leader = member.equals(team.getLeaderMemberId());
        long expires = team.getExpireTime() == null ? 0L : team.getExpireTime().getTime();
        return new View(id, conversation, leader, teams.countActiveMembers(id), null, expires);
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

    /** 开关关着也能查,免得有人困在队里。teamId=0 表示「我现在的队」。 */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public View status(Long member, Long id) {
        if (id == null || id < 0) throw invalid();
        lock(member);
        Long current = crews.currentTeam(member, new Date());
        if (current == null || (id > 0 && !id.equals(current))) throw unavailable();
        return view(locked(current), member);
    }

    /** 开关关着也能退。队长退出 = 整队结束,群聊随之关闭。重复退出返回同样结果。 */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Map<String, Boolean> leave(Long member, Long id) {
        if (id == null || id <= 0) throw invalid();
        lock(member);
        PlayTeam team = teams.selectPlayTeamByIdForUpdate(id);
        if (!PlayTeam.isCrew(team) || !id.equals(team.getId())) throw unavailable();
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

    /** 四句固定话,顺序固定。开关关着时与 create/join 一样回 404 CREW_OFF。 */
    public Map<String, List<Phrase>> phrases() {
        requireOn();
        return Map.of("phrases", Arrays.stream(CrewPhrase.values())
                .map(phrase -> new Phrase(phrase.name(), phrase.zh(), phrase.en())).toList());
    }

    /**
     * 一键发送固定短句。客户端只给 phraseId,文本由服务端写;走 IImService.sendCrewPhrase,即与普通发送同一条路径
     * (平台禁言、会话关闭、成员闸 permits、未读与已读都照常),只免文本内容审核。
     *
     * <p>先锁本人账号行再锁队伍行(与建队/加入同序)。同一人的并发重试因此排队,READ_COMMITTED 让后到的一方
     * 在拿到锁后读到先到者已提交的消息,直接回同一条,不会撞唯一键,也不会被 5 秒限流误伤。
     */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Sent sendPhrase(Long member, Long teamId, Long conversationId, String phraseId, UUID request) {
        requireOn();
        if (teamId == null || teamId <= 0 || conversationId == null || conversationId <= 0 || request == null)
            throw invalid();
        CrewPhrase phrase = CrewPhrase.of(phraseId);
        if (phrase == null) throw new ServiceException("没有这句话", 400).setDetailMessage(PHRASE_UNKNOWN);
        lock(member);
        PlayTeam team = locked(teamId);
        if (!permits(team, member) || !conversationId.equals(crews.conversation(teamId, member))) throw unavailable();
        String clientMessageId = request.toString();
        if (crews.sentMessage(conversationId, member, clientMessageId) == null) {
            if (crews.recentPhrases(member, conversationId, null, PHRASE_MARKERS, 60) >= PHRASES_PER_MINUTE
                    || crews.recentPhrases(member, conversationId, phrase.marker(), null, SAME_PHRASE_SECONDS) > 0)
                throw new ServiceException("发得太快了，请稍后再试", 429).setDetailMessage(PHRASE_TOO_FAST);
        }
        ImMessage message;
        try {
            message = channels.sendCrewPhrase(member, conversationId, phrase, clientMessageId);
        } catch (DuplicateKeyException race) {
            // 只会来自同一 requestId 走普通 /api/im/send 的并发;本事务已不可用,让客户端用同一 requestId 重试。
            throw changed();
        }
        if (message == null || message.getId() == null) throw changed();
        Date sentAt = crews.sentAt(message.getId());
        if (sentAt == null) throw changed();
        return new Sent(message.getId(), sentAt.getTime());
    }

    public void requireOn() {
        if (!enabled()) throw new ServiceException("一起玩暂未开放", 404).setDetailMessage(OFF);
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
        Long conversation = crews.conversation(id, member);
        if (conversation == null || conversation <= 0) throw unavailable();
        String code = leader ? crews.leaderCode(id, member) : null;
        int count = teams.countActiveMembers(id);
        if ((leader && code == null) || count < 1 || count > LIMIT
                || !Integer.valueOf(count).equals(team.getJoinedCount())) throw changed();
        PlayCrewOpen open = crews.openRow(id);
        return new View(id, conversation, leader, count, code, team.getExpireTime().getTime(),
                open != null && open.open());
    }

    private static ServiceException invalid() {
        return new ServiceException("请检查邀请码或队伍编号", 400).setDetailMessage(BAD_REQUEST);
    }

    private static ServiceException unavailable() {
        return new ServiceException("队伍不存在或已结束", 404).setDetailMessage(GONE);
    }

    private static ServiceException full() {
        return new ServiceException("队伍已满", 409).setDetailMessage(FULL);
    }

    private static ServiceException notLeader() {
        return new ServiceException("只有队长可以这样做", 403).setDetailMessage(NOT_LEADER);
    }

    private static ServiceException alreadyInCrew() {
        return new ServiceException("你已经在一个队伍里，请先退出", 409).setDetailMessage(ALREADY_IN);
    }

    private static ServiceException changed() {
        return new ServiceException("队伍刚有变化，请重试", 409).setDetailMessage(CHANGED);
    }
}
