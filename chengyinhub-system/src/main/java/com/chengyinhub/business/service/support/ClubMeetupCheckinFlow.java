package com.chengyinhub.business.service.support;

import com.chengyinhub.business.access.club.ClubEventLeadResolver;
import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubLeadCheckin;
import com.chengyinhub.business.domain.ClubLeadState;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.mapper.ClubLeadMapper;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.common.constant.HttpStatus;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Date;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import static com.chengyinhub.business.service.support.ClubMeetupCheckinPolicy.iso;
import static com.chengyinhub.business.service.support.ClubMeetupCheckinPolicy.reject;

/**
 * 俱乐部聚会到场签到(原型 meetup-checkin:near/normal/checked/early/no-location/leader)。
 *
 * <p>到场事实只写 club_lead_checkin(uk activity+member,与旧 /api/club/lead/arrive 同一张表、同一资格口径:
 * 本场领队或本场已支付且报名成功者)。签到成功即「亲临现场」印章;重复签到返回同一枚印章,不重复发勋章。
 * 不懒建 club_lead_state —— 那会让带队主题进入「集合中」闸;只有领队主动签发团码时才按 /arrive 同口径建行。
 */
@Component
public class ClubMeetupCheckinFlow {
    static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    static final int CODE_LENGTH = 6;
    static final int STAMP_LIMIT = 50;

    private final ClubLeadMapper clubLeadMapper;
    private final ICmsActivityService cmsActivityService;
    private final ClubEventLeadResolver leadResolver;
    private final IClubService clubService;
    private final IClubMemberService clubMemberService;
    private final ClubMeetupCheckinPolicy policy;
    private final ClubAttendanceMedals medals;
    private final SecureRandom random = new SecureRandom();
    /** 可选:活动自己的时区(只做展示提示;所有时刻字段仍是 UTC,timezone 仍是 "UTC")。 */
    private ClubEventTimezoneResolver zoneResolver;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setZoneResolver(ClubEventTimezoneResolver zoneResolver) {
        this.zoneResolver = zoneResolver;
    }

    private String eventTimezone(CmsActivity activity) {
        return zoneResolver == null || activity == null ? null : zoneResolver.zoneIdOf(activity.getId());
    }

    public ClubMeetupCheckinFlow(ClubLeadMapper clubLeadMapper,
                                 ICmsActivityService cmsActivityService,
                                 ClubEventLeadResolver leadResolver,
                                 IClubService clubService,
                                 IClubMemberService clubMemberService,
                                 ClubMeetupCheckinPolicy policy,
                                 ClubAttendanceMedals medals) {
        this.clubLeadMapper = clubLeadMapper;
        this.cmsActivityService = cmsActivityService;
        this.leadResolver = leadResolver;
        this.clubService = clubService;
        this.clubMemberService = clubMemberService;
        this.policy = policy;
        this.medals = medals;
    }

    /**
     * 一次性定位签到:坐标只在内存里算距离,只落整数米数。
     *
     * <p>READ_COMMITTED 与 /api/club/lead/arrive 同口径:同一人并发两次签到时,后插入者撞 uk_arrive 后
     * 回读必须看得见先提交的那行;默认 REPEATABLE READ 下回读停在第一次读的快照里,读不到就会把
     * DuplicateKeyException 抛给客户端。
     */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Map<String, Object> checkInByLocation(Long memberId, Long activityId, Double lng, Double lat,
                                                 String coordSystem, Double accuracyM, Date now) {
        return checkIn(memberId, activityId, now, ClubMeetupCheckinPolicy.METHOD_GPS,
                activity -> policy.distanceMeters(activity, lng, lat, coordSystem, accuracyM));
    }

    /** 没信号/没定位的人用领队出示的团码签到;仍要求本场资格与时间窗。隔离级别理由同上。 */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Map<String, Object> checkInByGroupCode(Long memberId, Long activityId, String code, Date now) {
        return checkIn(memberId, activityId, now, ClubMeetupCheckinPolicy.METHOD_GROUP_CODE, activity -> {
            Map<String, Object> row = clubLeadMapper.selectCheckinCode(activity.getId());
            String stored = row == null ? null : (String) row.get("codeHash");
            Date expiresAt = row == null ? null : toDate(row.get("expiresAt"));
            String normalized = normalizeCode(code);
            if (normalized == null || stored == null || expiresAt == null || !now.before(expiresAt)
                    || !MessageDigest.isEqual(codeHash(activity.getId(), normalized).getBytes(StandardCharsets.US_ASCII),
                    stored.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII))) {
                throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_CODE_INVALID", "团码不对或已过期，请向领队确认", null);
            }
            return null;
        });
    }

    /** 领队/俱乐部管理员视图:谁已签到、本场人数、团码状态与自己的领队勋章;issueCode=true 时换发团码。 */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> leaderView(Long actorId, Long activityId, boolean issueCode, Date now) {
        CmsActivity activity = load(activityId);
        Long leaderId = leadResolver.resolveLeaderMemberId(activity);
        boolean isLeader = actorId.equals(leaderId);
        if (!isLeader && !clubMemberService.canGovernClub(activity.getClubId(), actorId)) {
            throw reject(HttpStatus.FORBIDDEN, "CHECKIN_LEADER_ONLY", "只有本场领队或俱乐部管理员可查看签到", null);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("activityId", activity.getId());
        out.put("eventName", activity.getName());
        out.put("isLeader", isLeader);
        out.put("timezone", "UTC");
        out.put("eventTimezone", eventTimezone(activity));
        ClubMeetupCheckinPolicy.Window window = safeWindow(activity);
        out.put("opensAt", window == null ? null : iso(window.opensAt()));
        out.put("closesAt", window == null ? null : iso(window.closesAt()));
        if (issueCode) out.put("groupCode", issueCode(activity, leaderId == null ? actorId : leaderId, now));

        List<Map<String, Object>> roster = new ArrayList<>();
        List<Map<String, Object>> rows = clubLeadMapper.selectMeetupRoster(activity.getId());
        if (rows != null) for (Map<String, Object> r : rows) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("memberId", r.get("memberId"));
            item.put("nickname", r.get("nickname"));
            item.put("avatar", r.get("avatar"));
            item.put("method", r.get("method"));
            Date at = toDate(r.get("arrivedAt"));
            item.put("checkedInAt", iso(at));
            item.put("checkedInAtMs", at == null ? null : at.getTime());
            roster.add(item);
        }
        int others = leaderId == null ? roster.size() : clubLeadMapper.countOtherEffectiveCheckins(activity.getId(), leaderId);
        int registered = clubLeadMapper.countPaidRegistrations(activity.getId());
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("checkedIn", roster.size());
        counts.put("registered", registered);
        counts.put("notYet", Math.max(0, registered - others));
        counts.put("checkedInExcludingLeader", others);
        counts.put("countsTowardLeaderMedal", others >= ClubAttendanceMedals.LEADER_MIN_CHECKINS);
        out.put("counts", counts);
        out.put("roster", roster);

        Map<String, Object> code = new LinkedHashMap<>();
        Map<String, Object> codeRow = clubLeadMapper.selectCheckinCode(activity.getId());
        Date codeExpires = codeRow == null || codeRow.get("codeHash") == null ? null : toDate(codeRow.get("expiresAt"));
        boolean active = codeExpires != null && now.before(codeExpires);
        code.put("active", active);
        code.put("expiresAt", active ? iso(codeExpires) : null);
        out.put("groupCodeStatus", code);

        long led = clubLeadMapper.countLedEvents(actorId, ClubAttendanceMedals.LEADER_MIN_CHECKINS);
        List<String> unlocked = medals.sync(actorId, ClubAttendanceMedals.LEADER, led, now);
        Map<String, Object> leaderMedal = ClubAttendanceMedals.progress(ClubAttendanceMedals.LEADER, led, "场");
        leaderMedal.put("minCheckinsPerEvent", ClubAttendanceMedals.LEADER_MIN_CHECKINS);
        out.put("leaderMedal", leaderMedal);
        out.put("newlyUnlocked", unlocked);
        return out;
    }

    /** 本人的到场次数、两条勋章进度与最近印章;顺手把已达到未落库的等级补发(幂等)。 */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> myMedals(Long memberId, Date now) {
        long inPerson = clubLeadMapper.countEffectiveCheckins(memberId);
        long led = clubLeadMapper.countLedEvents(memberId, ClubAttendanceMedals.LEADER_MIN_CHECKINS);
        List<String> unlocked = new ArrayList<>(medals.sync(memberId, ClubAttendanceMedals.IN_PERSON, inPerson, now));
        unlocked.addAll(medals.sync(memberId, ClubAttendanceMedals.LEADER, led, now));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("inPerson", ClubAttendanceMedals.progress(ClubAttendanceMedals.IN_PERSON, inPerson, "次"));
        Map<String, Object> leader = ClubAttendanceMedals.progress(ClubAttendanceMedals.LEADER, led, "场");
        leader.put("minCheckinsPerEvent", ClubAttendanceMedals.LEADER_MIN_CHECKINS);
        out.put("leader", leader);
        out.put("newlyUnlocked", unlocked);
        List<Map<String, Object>> stamps = new ArrayList<>();
        List<Map<String, Object>> rows = clubLeadMapper.selectMemberStamps(memberId, STAMP_LIMIT);
        if (rows != null) for (Map<String, Object> r : rows) {
            Map<String, Object> stamp = new LinkedHashMap<>();
            stamp.put("activityId", r.get("activityId"));
            stamp.put("title", "亲临现场");
            stamp.put("titleEn", "Attended in person");
            stamp.put("eventName", r.get("eventName"));
            stamp.put("clubId", r.get("clubId"));
            stamp.put("clubName", r.get("clubName"));
            stamp.put("city", r.get("city"));
            stamp.put("method", r.get("method"));
            Date at = toDate(r.get("arrivedAt"));
            stamp.put("checkedInAt", iso(at));
            stamp.put("checkedInAtMs", at == null ? null : at.getTime());
            stamp.put("eventStartAt", iso(toDate(r.get("eventStartAt"))));
            Object stampActivity = r.get("activityId");
            stamp.put("eventTimezone", zoneResolver == null || !(stampActivity instanceof Number) ? null
                    : zoneResolver.zoneIdOf(((Number) stampActivity).longValue()));
            stamps.add(stamp);
        }
        out.put("stamps", stamps);
        out.put("timezone", "UTC");
        return out;
    }

    @FunctionalInterface
    interface Proof {
        /** 校验到场凭据;返回距集合点米数(团码签到为 null),不通过直接抛拒绝。 */
        Integer verify(CmsActivity activity);
    }

    private Map<String, Object> checkIn(Long memberId, Long activityId, Date now, String method, Proof proof) {
        CmsActivity activity = load(activityId);
        policy.requireAvailable(activity);
        ClubLeadCheckin existing = clubLeadMapper.selectMemberCheckin(activity.getId(), memberId);
        if (existing != null) return stampResponse(activity, existing, true, memberId, now);
        requireEligible(activity, memberId);
        ClubLeadState state = clubLeadMapper.selectByActivity(activity.getId());
        if (state != null && Integer.valueOf(3).equals(state.getStatus())) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_CLOSED", "该场次已结束", null);
        }
        policy.requireOpen(activity, now);
        Integer distance = proof.verify(activity);
        ClubLeadCheckin row = new ClubLeadCheckin();
        row.setActivityId(activity.getId());
        row.setMemberId(memberId);
        row.setArrivedAt(now);
        row.setMethod(method);
        row.setDistanceM(distance);
        try {
            if (clubLeadMapper.insertMeetupCheckin(row) != 1) {
                throw reject(HttpStatus.CONFLICT, "CHECKIN_NOT_RECORDED", "签到未完成，请重试", null);
            }
        } catch (DuplicateKeyException concurrent) {
            ClubLeadCheckin winner = clubLeadMapper.selectMemberCheckin(activity.getId(), memberId);
            if (winner == null) throw concurrent;
            return stampResponse(activity, winner, true, memberId, now);
        }
        // 本场领队的「带过一场」可能因这一人达到门槛;领队本人签到不算人数。
        Long leaderId = leadResolver.resolveLeaderMemberId(activity);
        if (leaderId != null && !leaderId.equals(memberId)) {
            medals.sync(leaderId, ClubAttendanceMedals.LEADER,
                    clubLeadMapper.countLedEvents(leaderId, ClubAttendanceMedals.LEADER_MIN_CHECKINS), now);
        }
        return stampResponse(activity, row, false, memberId, now);
    }

    private Map<String, Object> stampResponse(CmsActivity activity, ClubLeadCheckin row, boolean already,
                                              Long memberId, Date now) {
        long count = clubLeadMapper.countEffectiveCheckins(memberId);
        List<String> unlocked = medals.sync(memberId, ClubAttendanceMedals.IN_PERSON, count, now);
        Club club = clubService.selectClubById(activity.getClubId());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("activityId", activity.getId());
        out.put("checkedIn", true);
        out.put("alreadyCheckedIn", already);
        out.put("method", row.getMethod());
        out.put("distanceM", row.getDistanceM());
        out.put("radiusM", ClubMeetupCheckinPolicy.RADIUS_METERS);
        out.put("checkedInAt", iso(row.getArrivedAt()));
        out.put("checkedInAtMs", row.getArrivedAt() == null ? null : row.getArrivedAt().getTime());
        out.put("timezone", "UTC");
        Map<String, Object> stamp = new LinkedHashMap<>();
        stamp.put("title", "亲临现场");
        stamp.put("titleEn", "Attended in person");
        stamp.put("eventName", activity.getName());
        stamp.put("clubId", activity.getClubId());
        stamp.put("clubName", club == null ? null : club.getName());
        stamp.put("city", club == null ? null : club.getCity());
        stamp.put("eventStartAt", iso(activity.getStartDate()));
        stamp.put("eventTimezone", eventTimezone(activity));
        out.put("stamp", stamp);
        out.put("inPerson", ClubAttendanceMedals.progress(ClubAttendanceMedals.IN_PERSON, count, "次"));
        out.put("newlyUnlocked", unlocked);
        return out;
    }

    private Map<String, Object> issueCode(CmsActivity activity, Long leaderId, Date now) {
        policy.requireAvailable(activity);
        ClubMeetupCheckinPolicy.Window window = policy.window(activity);
        if (!now.before(window.closesAt())) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_CLOSED", "该场次签到已结束", null);
        }
        ClubLeadState state = clubLeadMapper.selectByActivity(activity.getId());
        if (state == null) {
            // 领队亲自开团码 = 本场在集合;与 /arrive、team-progress 懒建同一行同一初值。
            ClubLeadState created = new ClubLeadState();
            created.setActivityId(activity.getId());
            created.setLeaderMemberId(leaderId);
            created.setStatus(1);
            created.setCreateTime(now);
            try {
                clubLeadMapper.insertClubLeadState(created);
            } catch (DuplicateKeyException concurrent) {
                // 并发懒建,下面的条件 UPDATE 会落在已存在的行上
            }
        } else if (Integer.valueOf(3).equals(state.getStatus())) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_CLOSED", "该场次已结束", null);
        }
        String code = newCode();
        if (clubLeadMapper.updateCheckinCode(activity.getId(), codeHash(activity.getId(), code), window.closesAt()) != 1) {
            throw reject(HttpStatus.CONFLICT, "CHECKIN_CLOSED", "该场次已结束", null);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("code", code);
        out.put("expiresAt", iso(window.closesAt()));
        out.put("expiresAtMs", window.closesAt().getTime());
        return out;
    }

    private void requireEligible(CmsActivity activity, Long memberId) {
        if (memberId.equals(leadResolver.resolveLeaderMemberId(activity))) return;
        if (clubLeadMapper.countPaidRegistration(activity.getId(), memberId) > 0) return;
        throw reject(HttpStatus.FORBIDDEN, "CHECKIN_NOT_ELIGIBLE", "仅本场已报名成员或领队可签到", null);
    }

    private CmsActivity load(Long activityId) {
        CmsActivity activity = activityId == null || activityId <= 0 ? null : cmsActivityService.selectCmsActivityById(activityId);
        policy.requireClubEvent(activity);
        return activity;
    }

    private ClubMeetupCheckinPolicy.Window safeWindow(CmsActivity activity) {
        try {
            return policy.window(activity);
        } catch (RuntimeException misconfigured) {
            return null;
        }
    }

    String newCode() {
        StringBuilder sb = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) sb.append(CODE_ALPHABET.charAt(random.nextInt(CODE_ALPHABET.length())));
        return sb.toString();
    }

    static String normalizeCode(String raw) {
        if (raw == null) return null;
        String v = raw.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        if (v.length() != CODE_LENGTH) return null;
        for (int i = 0; i < v.length(); i++) {
            if (CODE_ALPHABET.indexOf(v.charAt(i)) < 0) return null;
        }
        return v;
    }

    static String codeHash(Long activityId, String code) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest((activityId + ":" + code).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static Date toDate(Object value) {
        if (value instanceof Date) return (Date) value;
        if (value instanceof LocalDateTime) return Date.from(((LocalDateTime) value).atZone(ZoneId.systemDefault()).toInstant());
        return null;
    }
}
