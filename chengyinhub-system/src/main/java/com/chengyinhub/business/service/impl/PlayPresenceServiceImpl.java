package com.chengyinhub.business.service.impl;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import com.chengyinhub.business.domain.PlayPresenceCandidate;
import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.domain.vo.PlayPresenceView;
import com.chengyinhub.business.mapper.PlayPresenceMapper;
import com.chengyinhub.business.service.IPlayInviteService;
import com.chengyinhub.business.service.IPlayPresenceService;
import com.chengyinhub.common.utils.StringUtils;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * 在场名单。每次心跳的固定成本(与在场人数无关):
 * <ul>
 *   <li>Redis:读开关走 sys_config 既有缓存;限流 1 条 EVAL;心跳 + 取名单 1 条 EVAL。</li>
 *   <li>SQL:游戏校验 0–1 条(CITY_GAME 0 条);回答 1 条(读或写);队友 1 条;候选人批量 1 条(无候选人时 0 条)。
 *       合计最多 4 条,候选人一律 IN (...) 批量,绝不按人查。</li>
 *   <li>最多看最新 {@link #CANDIDATE_LIMIT} 个在场的人 + 最多 {@link #TEAMMATE_LIMIT} 个队友;最多回 {@link #MAX_PEOPLE} 人。</li>
 * </ul>
 * 开关关着时:不碰在场 Redis、不碰表;唯一例外是 visible=false —— 照样存下并把本人从名单摘掉。
 */
@Service
public class PlayPresenceServiceImpl implements IPlayPresenceService
{
    public static final int NEXT_IN_SECONDS = 60;
    public static final int NEXT_IN_SECONDS_DEGRADED = 120;
    public static final int CANDIDATE_LIMIT = 200;
    public static final int TEAMMATE_LIMIT = 50;
    public static final int MAX_PEOPLE = 20;
    public static final String NICKNAME_FALLBACK = "城瘾玩家";
    private static final ZoneId EVENT_ZONE = ZoneId.of("Asia/Shanghai");

    @Autowired
    private PlayPresenceMapper mapper;
    @Autowired
    private PlayPresenceRedisStore store;
    @Autowired
    private PlayPresenceRefCodec refCodec;
    @Autowired
    private PlayTogetherFeatureGate featureGate;

    /** 邀请按钮与收到的邀请(docs/api/play-invites.md)。邀请服务反过来要用 resolvePersonRef,所以懒取。 */
    @Autowired(required = false)
    private ObjectProvider<IPlayInviteService> invites;

    @Value("${chengyin.age-policy.teen-access-enabled:false}")
    private boolean teenAccessEnabled;

    private Clock clock = Clock.systemUTC();

    public PlayPresenceServiceImpl()
    {
    }

    PlayPresenceServiceImpl(PlayPresenceMapper mapper, PlayPresenceRedisStore store, PlayPresenceRefCodec refCodec,
            PlayTogetherFeatureGate featureGate, boolean teenAccessEnabled, Clock clock)
    {
        this.mapper = mapper;
        this.store = store;
        this.refCodec = refCodec;
        this.featureGate = featureGate;
        this.teenAccessEnabled = teenAccessEnabled;
        this.clock = clock;
    }

    @Override
    public PlayPresenceView heartbeat(Long memberId, PlayPresenceScope scope, Boolean visible)
    {
        long viewer = requireMember(memberId);
        if (scope == null)
        {
            throw PlayPresenceException.badScope();
        }
        if (!featureGate.isEnabled())
        {
            if (Boolean.FALSE.equals(visible))
            {
                // 关着也必须能撤回:存下「不让看」,并把本人从这个游戏的所有名单里摘掉
                requireScope(viewer, scope);
                mapper.upsertChoice(viewer, scope.getKind().name(), scope.getId(), 0);
                store.removeFromGame(scope.gameKey(), viewer);
                throw PlayPresenceException.off(true);
            }
            throw PlayPresenceException.off(false);
        }
        Boolean allowed = store.tryAcquireRate(viewer);
        if (allowed == null)
        {
            return degraded(viewer, scope, visible);
        }
        if (!allowed)
        {
            throw PlayPresenceException.rateLimited();
        }
        requireScope(viewer, scope);
        Integer choice;
        if (visible != null)
        {
            mapper.upsertChoice(viewer, scope.getKind().name(), scope.getId(), visible ? 1 : 0);
            choice = visible ? 1 : 0;
        }
        else
        {
            choice = mapper.selectChoice(viewer, scope.getKind().name(), scope.getId());
        }
        List<Long> teammates = safe(mapper.selectLiveTeammateIds(viewer, new java.util.Date(clock.millis()), TEAMMATE_LIMIT));
        PlayPresenceRedisStore.Snapshot snapshot =
                store.heartbeat(scope.listKey(), viewer, teammates, CANDIDATE_LIMIT + 1);
        if (snapshot == null)
        {
            return PlayPresenceView.empty(choice != null, choice != null && choice == 1, NEXT_IN_SECONDS_DEGRADED);
        }
        List<PlayPresenceRules.Allowed> people = allowed(viewer, scope, snapshot);
        PlayPresenceView view = PlayPresenceView.empty(choice != null, choice != null && choice == 1, NEXT_IN_SECONDS);
        view.setCount(people.size());
        long window = PlayPresenceRefCodec.window(clock.millis());
        List<PlayPresenceView.Person> out = new ArrayList<>();
        List<Long> ids = new ArrayList<>();
        for (PlayPresenceRules.Allowed person : people)
        {
            if (out.size() >= MAX_PEOPLE)
            {
                break;
            }
            ids.add(person.row.getMemberId());
            out.add(new PlayPresenceView.Person(
                    refCodec.ref(viewer, person.row.getMemberId(), scope.listKey(), window),
                    StringUtils.isBlank(person.row.getNickname()) ? NICKNAME_FALLBACK : person.row.getNickname(),
                    StringUtils.isBlank(person.row.getAvatar()) ? null : person.row.getAvatar(),
                    person.relation));
        }
        view.setPeople(out);
        IPlayInviteService inviteService = inviteService();
        if (inviteService != null)
        {
            // 邀请按钮与收到的邀请:一条 SQL。失败只是按钮保持 UNAVAILABLE、invites 为空,名单照常回。
            try
            {
                inviteService.decorate(viewer, scope, ids, view);
            }
            catch (RuntimeException ignored)
            {
                // 不写会员 id 进日志
            }
        }
        return view;
    }

    private IPlayInviteService inviteService()
    {
        return invites == null ? null : invites.getIfAvailable();
    }

    /** Redis 不可用:不报错,回空名单,让 App 两分钟后再来。回答照常读写(只碰库,两条以内)。 */
    private PlayPresenceView degraded(long viewer, PlayPresenceScope scope, Boolean visible)
    {
        requireScope(viewer, scope);
        if (visible != null)
        {
            mapper.upsertChoice(viewer, scope.getKind().name(), scope.getId(), visible ? 1 : 0);
            return PlayPresenceView.empty(true, visible, NEXT_IN_SECONDS_DEGRADED);
        }
        Integer choice = mapper.selectChoice(viewer, scope.getKind().name(), scope.getId());
        return PlayPresenceView.empty(choice != null, choice != null && choice == 1, NEXT_IN_SECONDS_DEGRADED);
    }

    @Override
    public void leave(Long memberId, PlayPresenceScope scope)
    {
        long viewer = requireMember(memberId);
        if (scope == null)
        {
            throw PlayPresenceException.badScope();
        }
        if (!featureGate.isEnabled())
        {
            throw PlayPresenceException.off(false);
        }
        requireScope(viewer, scope);
        store.leave(scope.listKey(), viewer);
        IPlayInviteService inviteService = inviteService();
        if (inviteService != null)
        {
            // 发起人关掉了游戏 = 他在这个游戏里发出的邀请一起作废(接受时回 INVITE_GONE)
            inviteService.senderLeft(viewer, scope);
        }
    }

    @Override
    public Long resolvePersonRef(Long viewerId, PlayPresenceScope scope, String personRef)
    {
        if (viewerId == null || viewerId <= 0 || scope == null || StringUtils.isBlank(personRef)
                || !featureGate.isEnabled())
        {
            return null;
        }
        long viewer = viewerId;
        List<Long> teammates = safe(mapper.selectLiveTeammateIds(viewer, new java.util.Date(clock.millis()), TEAMMATE_LIMIT));
        PlayPresenceRedisStore.Snapshot snapshot = store.peek(scope.listKey(), teammates, CANDIDATE_LIMIT + 1);
        if (snapshot == null)
        {
            return null;
        }
        long window = PlayPresenceRefCodec.window(clock.millis());
        for (PlayPresenceRules.Allowed person : allowed(viewer, scope, snapshot))
        {
            long id = person.row.getMemberId();
            if (refCodec.matches(personRef, viewer, id, scope.listKey(), window)
                    || refCodec.matches(personRef, viewer, id, scope.listKey(), window - 1))
            {
                return id;
            }
        }
        return null;
    }

    @Override
    public Long resolveShownPersonRef(Long viewerId, PlayPresenceScope scope, String personRef)
    {
        if (viewerId == null || viewerId <= 0 || scope == null || StringUtils.isBlank(personRef))
        {
            return null;
        }
        long viewer = viewerId;
        List<Long> teammates = safe(mapper.selectLiveTeammateIds(viewer, new java.util.Date(clock.millis()), TEAMMATE_LIMIT));
        Set<Long> ids = new LinkedHashSet<>(teammates);
        PlayPresenceRedisStore.Snapshot snapshot = store.peek(scope.listKey(), Collections.emptyList(), CANDIDATE_LIMIT + 1);
        if (snapshot != null)
        {
            ids.addAll(snapshot.newest);
        }
        ids.remove(viewer);
        long window = PlayPresenceRefCodec.window(clock.millis());
        for (Long id : ids)
        {
            if (id != null && (refCodec.matches(personRef, viewer, id, scope.listKey(), window)
                    || refCodec.matches(personRef, viewer, id, scope.listKey(), window - 1)))
            {
                return id;
            }
        }
        return null;
    }

    @Override
    public void eraseMember(Long memberId)
    {
        if (memberId == null || memberId <= 0)
        {
            return;
        }
        mapper.deleteChoicesByMember(memberId);
        // Redis 尽力而为:不可用时名单条目 150 秒内自行过期,且注销中 / 已注销账号在读侧永不出现
        store.eraseMember(memberId);
    }

    private List<PlayPresenceRules.Allowed> allowed(long viewer, PlayPresenceScope scope,
            PlayPresenceRedisStore.Snapshot snapshot)
    {
        Set<Long> ids = new LinkedHashSet<>();
        for (Long id : snapshot.newest)
        {
            if (id != null && id != viewer && ids.size() < CANDIDATE_LIMIT)
            {
                ids.add(id);
            }
        }
        Set<Long> presentTeammates = new HashSet<>(snapshot.presentTeammates);
        presentTeammates.remove(viewer);
        ids.addAll(presentTeammates);
        if (ids.isEmpty())
        {
            return Collections.emptyList();
        }
        ids.add(viewer);
        boolean event = scope.getKind() == PlayPresenceScope.Kind.EVENT;
        List<PlayPresenceCandidate> rows = safe(mapper.selectCandidates(viewer, ids, scope.getKind().name(),
                scope.getId(), event ? scope.numericId() : null, LocalDate.now(clock.withZone(EVENT_ZONE)).toString()));
        PlayPresenceCandidate viewerRow = null;
        for (PlayPresenceCandidate row : rows)
        {
            if (row.getMemberId() != null && row.getMemberId() == viewer)
            {
                viewerRow = row;
            }
        }
        String gameKey = scope.gameKey();
        return PlayPresenceRules.allowed(viewer, viewerRow, rows, presentTeammates, event,
                LocalDate.now(clock.withZone(ZoneOffset.UTC)), teenAccessEnabled,
                person -> refCodec.orderKey(viewer, person, gameKey));
    }

    /** 不认识的游戏一律 404,不为它建名单。 */
    private void requireScope(long viewer, PlayPresenceScope scope)
    {
        switch (scope.getKind())
        {
            case TOPIC:
                if (mapper.countOpenTopic(scope.numericId()) <= 0)
                {
                    throw PlayPresenceException.notFound();
                }
                return;
            case EVENT:
                if (mapper.countValidEventEntry(scope.numericId(), viewer,
                        LocalDate.now(clock.withZone(EVENT_ZONE)).toString()) <= 0)
                {
                    throw PlayPresenceException.notFound();
                }
                return;
            case CITY_GAME:
                if (!PlayPresenceScope.CITY_GAMES.contains(scope.getId()))
                {
                    throw PlayPresenceException.notFound();
                }
                return;
            default:
                throw PlayPresenceException.badScope();
        }
    }

    private static long requireMember(Long memberId)
    {
        if (memberId == null || memberId <= 0)
        {
            throw new PlayPresenceException(401, "UNAUTHORIZED", "请先登录", false);
        }
        return memberId;
    }

    private static <T> List<T> safe(List<T> list)
    {
        return list == null ? Collections.emptyList() : list;
    }
}
