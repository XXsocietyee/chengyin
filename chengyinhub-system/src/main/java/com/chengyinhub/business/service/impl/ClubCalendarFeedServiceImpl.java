package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.domain.clubloop.ClubCalendarFeed;
import com.chengyinhub.business.mapper.ClubCalendarFeedMapper;
import com.chengyinhub.business.service.IClubCalendarFeedService;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.service.support.ClubCalendarIcs;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Date;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/**
 * be-clubs 俱乐部日历订阅。
 *
 * <ul>
 *   <li>token 是 192 位随机 base64url,库里只存 SHA-256;明文只在首次订阅 / 换新时返回一次。</li>
 *   <li>撤销立刻生效(日历 App 下次拉取得到 404);换新 = 旧链接作废 + 新链接。</li>
 *   <li>ICS 只出订阅人此刻可见的活动(同俱乐部月历口径),已取消的标 STATUS:CANCELLED。</li>
 * </ul>
 */
@Service
public class ClubCalendarFeedServiceImpl implements IClubCalendarFeedService {
    private static final Logger log = LoggerFactory.getLogger(ClubCalendarFeedServiceImpl.class);

    static final long DAY_MS = 24L * 60 * 60 * 1000;
    static final long FEED_PAST_MS = 30 * DAY_MS;
    static final long FEED_FUTURE_MS = 180 * DAY_MS;
    static final int FEED_LIMIT = 500;
    static final long LIST_WINDOW_MS = 365 * DAY_MS;
    static final int LIST_DEFAULT = 20;
    static final int LIST_MAX = 50;
    static final long TOUCH_EVERY_MS = 60L * 60 * 1000;
    static final String FEED_PATH_PREFIX = "/api/club/calendar/feed/";

    private static final Pattern TOKEN = Pattern.compile("^[A-Za-z0-9_-]{32}$");
    private static final SecureRandom RANDOM = new SecureRandom();

    @Autowired
    private ClubCalendarFeedFeatureGate gate;
    @Autowired
    private ClubCalendarFeedMapper mapper;
    @Autowired
    private IClubService clubService;
    @Autowired
    private IClubMemberService clubMemberService;

    Supplier<Date> clock = Date::new;

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> subscribe(Long memberId, Long clubId, boolean rotate) {
        gate.requireEnabled();
        requireMember(memberId);
        Club club = clubId == null ? null : requireViewableClub(clubId, memberId);
        long clubKey = club == null ? 0L : club.getId();
        Date now = clock.get();
        ClubCalendarFeed feed = mapper.selectFeedByScope(memberId, clubKey);
        String token = null;
        if (feed == null) {
            token = newToken();
            feed = new ClubCalendarFeed();
            feed.setMemberId(memberId);
            feed.setClubKey(clubKey);
            feed.setTokenHash(sha256(token));
            feed.setCreateTime(now);
            try {
                mapper.insertFeed(feed);
            } catch (DuplicateKeyException concurrent) {
                // 并发双击:另一请求已建好。不覆盖它(那边的明文已经返回给客户端了)。
                feed = mapper.selectFeedByScope(memberId, clubKey);
                if (feed == null) throw concurrent;
                token = null;
            }
        } else if (rotate || feed.getRevokedAt() != null) {
            token = newToken();
            if (mapper.rotateFeed(feed.getId(), memberId, sha256(token), now) != 1) {
                throw fail(HttpStatus.CONFLICT, "FEED_CHANGED", "订阅刚被更新，请重试");
            }
            feed.setCreateTime(now);
            feed.setRevokedAt(null);
            feed.setLastFetchedAt(null);
        }
        Map<String, Object> out = statusOf(feed, club);
        out.put("issued", token != null);
        out.put("token", token);
        out.put("path", token == null ? null : FEED_PATH_PREFIX + token + ".ics");
        return out;
    }

    @Override
    public Map<String, Object> status(Long memberId, Long clubId) {
        gate.requireEnabled();
        requireMember(memberId);
        Club club = clubId == null ? null : requireViewableClub(clubId, memberId);
        ClubCalendarFeed feed = mapper.selectFeedByScope(memberId, club == null ? 0L : club.getId());
        return statusOf(feed, club);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> revoke(Long memberId, Long clubId) {
        gate.requireEnabled();
        requireMember(memberId);
        long clubKey = clubId == null ? 0L : clubId;
        if (clubKey < 0) throw fail(422, "CLUB_INVALID", "俱乐部参数有误");
        int changed = mapper.revokeFeed(memberId, clubKey, clock.get());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("clubId", clubKey == 0 ? null : clubKey);
        out.put("revoked", changed > 0);
        out.put("subscribed", false);
        return out;
    }

    @Override
    public String feed(String token) {
        gate.requireEnabled();
        String t = token == null ? "" : token.trim();
        if (t.endsWith(".ics")) t = t.substring(0, t.length() - 4);
        if (!TOKEN.matcher(t).matches()) throw fail(HttpStatus.NOT_FOUND, "FEED_NOT_FOUND", "订阅已失效");
        ClubCalendarFeed feed = mapper.selectFeedByHash(sha256(t));
        // 订阅人已注销(注销会删订阅行;冷静期结束到清理之间、或旧数据残留时也按失效处理)
        if (feed == null || feed.getRevokedAt() != null || Boolean.TRUE.equals(feed.getSubscriberGone())) {
            throw fail(HttpStatus.NOT_FOUND, "FEED_NOT_FOUND", "订阅已失效");
        }
        Long memberId = feed.getMemberId();
        Long clubId = feed.getClubKey() == null || feed.getClubKey() == 0L ? null : feed.getClubKey();
        String name = "城瘾 · 我的俱乐部";
        if (clubId != null) {
            Club club = clubService.selectClubById(clubId);
            // 俱乐部被删、或订阅人已不再能看它(成员专属且已退出):按失效处理,不泄露后续排期。
            if (club == null || (club.getDelFlag() != null && club.getDelFlag() != 0) || !canView(club, memberId)) {
                throw fail(HttpStatus.NOT_FOUND, "FEED_NOT_FOUND", "订阅已失效");
            }
            name = club.getName() == null ? name : club.getName();
        }
        Date now = clock.get();
        List<Map<String, Object>> rows = mapper.selectCalendarEvents(memberId, memberId, clubId,
                new Date(now.getTime() - FEED_PAST_MS), new Date(now.getTime() + FEED_FUTURE_MS),
                false, false, FEED_LIMIT);
        List<ClubCalendarIcs.Event> events = new ArrayList<>();
        if (rows != null) {
            for (Map<String, Object> r : rows) {
                Long id = toLong(r.get("activity_id"));
                Date start = toDate(r.get("start_date"));
                if (id == null || start == null) continue;
                events.add(new ClubCalendarIcs.Event(id, str(r.get("name")), str(r.get("club_name")),
                        location(r), start, toDate(r.get("end_date")), toDate(r.get("updated_at")),
                        Long.valueOf(1L).equals(toLong(r.get("cancelled")))));
            }
        }
        try {
            mapper.touchFeed(feed.getId(), now, new Date(now.getTime() - TOUCH_EVERY_MS));
        } catch (RuntimeException e) {
            log.warn("日历订阅拉取时间回写失败 feedId={}", feed.getId(), e);
        }
        return ClubCalendarIcs.render(name, events, now);
    }

    @Override
    public Map<String, Object> events(Long memberId, Long clubId, String range, Integer limit) {
        gate.requireEnabled();
        requireMember(memberId);
        Club club = clubId == null ? null : requireViewableClub(clubId, memberId);
        String r = range == null ? "UPCOMING" : range.trim().toUpperCase(Locale.ROOT);
        if (!"UPCOMING".equals(r) && !"PAST".equals(r)) throw fail(422, "RANGE_INVALID", "range 只能是 UPCOMING 或 PAST");
        int size = limit == null ? LIST_DEFAULT : Math.max(1, Math.min(LIST_MAX, limit));
        Date now = clock.get();
        boolean past = "PAST".equals(r);
        Date from = past ? new Date(now.getTime() - LIST_WINDOW_MS) : now;
        Date to = past ? now : new Date(now.getTime() + LIST_WINDOW_MS);
        List<Map<String, Object>> rows = mapper.selectCalendarEvents(memberId, memberId,
                club == null ? null : club.getId(), from, to, past, past, size + 1);
        List<Map<String, Object>> items = new ArrayList<>();
        if (rows != null) {
            for (Map<String, Object> row : rows) {
                if (items.size() >= size) break;
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("activityId", toLong(row.get("activity_id")));
                item.put("title", str(row.get("name")));
                item.put("clubId", toLong(row.get("club_id")));
                item.put("clubName", str(row.get("club_name")));
                item.put("startAt", iso(toDate(row.get("start_date"))));
                item.put("endAt", iso(toDate(row.get("end_date"))));
                item.put("timezone", timezone(row.get("timezone")));
                item.put("placeName", str(row.get("address_name")));
                item.put("myResponse", str(row.get("my_response")));
                item.put("cancelled", Long.valueOf(1L).equals(toLong(row.get("cancelled"))));
                if (past) {
                    Long photos = toLong(row.get("photo_count"));
                    item.put("photoCount", photos == null ? 0L : photos);
                }
                items.add(item);
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("clubId", club == null ? null : club.getId());
        out.put("range", r);
        out.put("items", items);
        out.put("truncated", rows != null && rows.size() > size);
        return out;
    }

    // --------------------------------------------------------------- helpers

    private Map<String, Object> statusOf(ClubCalendarFeed feed, Club club) {
        Map<String, Object> out = new LinkedHashMap<>();
        boolean active = feed != null && feed.getRevokedAt() == null;
        out.put("clubId", club == null ? null : club.getId());
        out.put("scope", club == null ? "ALL" : "CLUB");
        out.put("subscribed", active);
        out.put("createdAt", active ? iso(feed.getCreateTime()) : null);
        out.put("lastFetchedAt", active ? iso(feed.getLastFetchedAt()) : null);
        return out;
    }

    private Club requireViewableClub(Long clubId, Long viewer) {
        if (clubId <= 0) throw fail(422, "CLUB_INVALID", "俱乐部参数有误");
        Club club = clubService.selectClubById(clubId);
        if (club == null || (club.getDelFlag() != null && club.getDelFlag() != 0)) {
            throw fail(HttpStatus.NOT_FOUND, "CLUB_NOT_FOUND", "俱乐部不存在");
        }
        if (!canView(club, viewer)) {
            throw fail(HttpStatus.FORBIDDEN, "MEMBERS_ONLY", "这个俱乐部只对成员开放");
        }
        return club;
    }

    private boolean canView(Club club, Long viewer) {
        if (club.getPublicVisible() == null || club.getPublicVisible() != 0) return true;
        if (viewer == null || viewer <= 0) return false;
        if (club.getMemberId() != null && club.getMemberId().equals(viewer)) return true;
        try {
            ClubMember m = clubMemberService.selectMembershipRecord(club.getId(), viewer);
            return m != null && Integer.valueOf(1).equals(m.getStatus());
        } catch (RuntimeException e) {
            log.warn("俱乐部成员身份读取失败，按不可见处理 clubId={}", club.getId(), e);
            return false;
        }
    }

    private static String location(Map<String, Object> row) {
        String place = str(row.get("address_name"));
        String address = str(row.get("address"));
        if (place == null || place.isBlank()) return address;
        if (address == null || address.isBlank()) return place;
        return place + ", " + address;
    }

    /**
     * 系列场次登记的 IANA 时区;没有或无效时返回 null(不猜):俱乐部/活动没有国家字段,猜 Asia/Shanghai
     * 会把海外活动显示错。客户端用设备时区显示 UTC 时间。
     */
    static String timezone(Object value) {
        String tz = value == null ? null : String.valueOf(value).trim();
        if (tz == null || tz.isEmpty()) return null;
        try {
            ZoneId.of(tz);
            return tz;
        } catch (RuntimeException invalid) {
            return null;
        }
    }

    static Date toDate(Object value) {
        if (value == null) return null;
        if (value instanceof Date) return (Date) value;
        if (value instanceof LocalDateTime) return Timestamp.valueOf((LocalDateTime) value);
        if (value instanceof Instant) return Date.from((Instant) value);
        return null;
    }

    private static Long toLong(Object value) {
        if (value == null) return null;
        if (value instanceof Number) return ((Number) value).longValue();
        try {
            return Long.valueOf(String.valueOf(value).trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String str(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    static String iso(Date date) {
        return date == null ? null : Instant.ofEpochMilli(date.getTime()).toString();
    }

    static String newToken() {
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static void requireMember(Long memberId) {
        if (memberId == null || memberId <= 0) throw fail(HttpStatus.UNAUTHORIZED, "LOGIN_REQUIRED", "请先登录");
    }

    static ServiceException fail(int code, String reason, String message) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("reason", reason);
        return new ServiceException(message, code).setData(data);
    }
}
