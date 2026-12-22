package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.clubloop.ClubEventPhoto;
import com.chengyinhub.business.domain.clubloop.ClubEventRsvp;
import com.chengyinhub.business.domain.clubloop.ClubEventShareLink;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.mapper.ClubEventRsvpMapper;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.IClubEventRsvpService;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.service.ISensitiveContentLibrary;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/**
 * be-clubs 俱乐部活动闭环。
 *
 * <ul>
 *   <li>回复是意向,不占名额、不出票;付费与名额仍走 cms_registration / oms_ticket / 候补。</li>
 *   <li>分享链接只给落地页读权限;不发任何奖励(分享无奖励护栏),只记录经哪条链接回复。</li>
 *   <li>只对成员开放的俱乐部:链接落地页不出头像、不收免登录回复;登录回复也要先是成员。</li>
 *   <li>照片墙引用本人上传的 app_media_asset,媒体审核通过(APPROVED)才出现在墙上。</li>
 * </ul>
 */
@Service
public class ClubEventRsvpServiceImpl implements IClubEventRsvpService {
    private static final Logger log = LoggerFactory.getLogger(ClubEventRsvpServiceImpl.class);

    static final int FACES_LIMIT = 8;
    static final int GUESTS_PAGE = 30;
    static final int WALL_PAGE = 30;
    static final int PHOTOS_PER_MEMBER = 20;
    /** 没有结束时间的活动按开始后 4 小时视为结束。 */
    static final long DEFAULT_DURATION_MS = 4L * 60 * 60 * 1000;
    /** 活动结束后 30 天内还能往照片墙上传。 */
    static final long PHOTO_UPLOAD_GRACE_MS = 30L * 24 * 60 * 60 * 1000;
    static final String DEFAULT_TIMEZONE = "Asia/Shanghai";
    static final String SHARE_PATH_PREFIX = "/e/";

    private static final Pattern TOKEN = Pattern.compile("^[A-Za-z0-9_-]{22}$");
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]{1,64}@[^@\\s]{1,63}\\.[^@\\s]{2,24}$");
    private static final Pattern PHONE = Pattern.compile("^\\+?[0-9]{6,20}$");
    private static final SecureRandom RANDOM = new SecureRandom();

    @Autowired
    private ClubRsvpFeatureGate gate;
    @Autowired
    private ClubEventRsvpMapper mapper;
    @Autowired
    private CmsActivityMapper activityMapper;
    @Autowired
    private IClubService clubService;
    @Autowired
    private IClubMemberService clubMemberService;
    @Autowired
    private IUmsMemberService memberService;
    @Autowired
    private AppMediaAssetMapper mediaAssetMapper;
    @Autowired
    private AppMediaAssetService mediaAssetService;
    @Autowired(required = false)
    private ISensitiveContentLibrary sensitiveLibrary;
    @Autowired
    private PiiCryptoService pii;

    /** 可替换的时钟,测试用。 */
    Supplier<Date> clock = Date::new;

    // ------------------------------------------------------------------ RSVP

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> rsvp(Long memberId, Long activityId, String response, String shareToken) {
        gate.requireEnabled();
        requireMember(memberId);
        String normalized = normalizeResponse(response);
        EventContext ev = loadPublishedEvent(activityId, memberId);
        if (!canView(ev.club, memberId)) {
            throw fail(HttpStatus.FORBIDDEN, "MEMBERS_ONLY", "这场活动只对俱乐部成员开放");
        }
        requireOpenForReplies(ev);
        Date now = clock.get();
        ClubEventRsvp row = new ClubEventRsvp();
        row.setActivityId(ev.activity.getId());
        row.setClubId(ev.club.getId());
        row.setMemberId(memberId);
        row.setResponse(normalized);
        row.setShareLinkId(shareLinkIdFor(shareToken, ev.activity.getId()));
        row.setCreateTime(now);
        row.setUpdateTime(now);
        mapper.upsertMemberRsvp(row);
        return summaryOf(ev, memberId);
    }

    @Override
    public Map<String, Object> summary(Long memberId, Long activityId, String shareToken) {
        gate.requireEnabled();
        requireMember(memberId);
        EventContext ev = loadVisibleEvent(activityId, memberId);
        if (!canView(ev.club, memberId)) {
            throw fail(HttpStatus.FORBIDDEN, "MEMBERS_ONLY", "这场活动只对俱乐部成员开放");
        }
        return summaryOf(ev, memberId);
    }

    @Override
    public Map<String, Object> guests(Long memberId, Long activityId, String response, Long beforeId) {
        gate.requireEnabled();
        requireMember(memberId);
        String normalized = normalizeResponse(response);
        EventContext ev = loadVisibleEvent(activityId, memberId);
        if (!canView(ev.club, memberId)) {
            throw fail(HttpStatus.FORBIDDEN, "MEMBERS_ONLY", "这场活动只对俱乐部成员开放");
        }
        boolean governor = governs(ev.club, memberId);
        if (!governor && mapper.selectMemberRsvp(ev.activity.getId(), memberId) == null) {
            throw fail(HttpStatus.FORBIDDEN, "GUESTS_HIDDEN", "回复后才能看到谁会去");
        }
        // 与社区广场同一拉黑规则(im_block 双向);主理人要掌握到场名单,不过滤
        List<ClubEventRsvp> rows = mapper.selectGuests(ev.activity.getId(), normalized,
                beforeId != null && beforeId > 0 ? beforeId : null, GUESTS_PAGE, governor ? null : memberId);
        List<Map<String, Object>> items = new ArrayList<>();
        Long next = null;
        if (rows != null) {
            for (ClubEventRsvp r : rows) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("rsvpId", r.getId());
                boolean guest = r.getMemberId() == null;
                item.put("guest", guest);
                if (guest) {
                    // 活动结束 30 天后来宾称呼已清空(guest_erased_at),只显示「来宾」
                    String guestName = r.getGuestName();
                    item.put("nickname", guestName == null ? "来宾" : governor ? guestName : maskName(guestName));
                    item.put("avatar", null);
                } else {
                    item.put("nickname", r.getNickname());
                    item.put("avatar", r.getAvatar());
                    item.put("host", ev.activity.getMemberId() != null && ev.activity.getMemberId().equals(r.getMemberId()));
                }
                item.put("repliedAt", iso(r.getUpdateTime()));
                items.add(item);
                next = r.getId();
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("response", normalized);
        out.put("items", items);
        out.put("nextBeforeId", rows != null && rows.size() == GUESTS_PAGE ? next : null);
        return out;
    }

    // ------------------------------------------------------------ share link

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> shareLink(Long memberId, Long activityId, boolean rotate) {
        gate.requireEnabled();
        requireMember(memberId);
        EventContext ev = loadPublishedEvent(activityId, memberId);
        if (!canView(ev.club, memberId)) {
            throw fail(HttpStatus.FORBIDDEN, "MEMBERS_ONLY", "这场活动只对俱乐部成员开放");
        }
        if (ev.activity.getCancelTime() != null) {
            throw fail(HttpStatus.CONFLICT, "EVENT_CANCELLED", "活动已取消");
        }
        ClubEventShareLink link = mapper.selectShareLinkByOwner(ev.activity.getId(), memberId);
        Date now = clock.get();
        if (link == null) {
            link = new ClubEventShareLink();
            link.setActivityId(ev.activity.getId());
            link.setCreatedByMemberId(memberId);
            link.setToken(newToken());
            link.setCreateTime(now);
            try {
                mapper.insertShareLink(link);
            } catch (DuplicateKeyException concurrent) {
                // 同一人同一场只有一条链接;并发双击时读回先落库的那条。
                link = mapper.selectShareLinkByOwner(ev.activity.getId(), memberId);
                if (link == null) throw concurrent;
            }
        } else if (rotate || link.getRevokedAt() != null) {
            String token = newToken();
            if (mapper.rotateShareLink(link.getId(), memberId, token, now) != 1) {
                throw fail(HttpStatus.CONFLICT, "LINK_CHANGED", "链接刚被更新，请重试");
            }
            link.setToken(token);
            link.setCreateTime(now);
            link.setRevokedAt(null);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("activityId", ev.activity.getId());
        out.put("token", link.getToken());
        out.put("path", SHARE_PATH_PREFIX + link.getToken());
        out.put("createdAt", iso(link.getCreateTime()));
        out.put("rewarded", false);
        return out;
    }

    @Override
    public Map<String, Object> invite(String token) {
        gate.requireEnabled();
        ClubEventShareLink link = requireLink(token);
        EventContext ev = loadPublishedEvent(link.getActivityId(), null);
        boolean membersOnly = membersOnly(ev.club);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("token", link.getToken());
        out.put("event", eventCard(ev));
        out.put("club", clubCard(ev.club));
        out.put("host", hostCard(ev.activity.getMemberId()));
        Map<String, Integer> counts = counts(ev.activity.getId());
        Map<String, Object> visibleCounts = new LinkedHashMap<>();
        visibleCounts.put("going", counts.get("going"));
        visibleCounts.put("interested", counts.get("interested"));
        out.put("counts", visibleCounts);
        out.put("faces", membersOnly ? new ArrayList<>() : faces(ev.activity.getId(), null));
        out.put("membersOnly", membersOnly);
        out.put("guestReplyAllowed", !membersOnly && openForReplies(ev) && guestReplyOn());
        out.put("contactTypes", List.of("PHONE", "EMAIL"));
        return out;
    }

    @Override
    public void requireGuestReplyOpen() {
        gate.requireEnabled();
        if (!guestReplyOn()) {
            throw fail(HttpStatus.CONFLICT, "GUEST_REPLY_OFF", "暂不支持免登录回复，请登录后回复");
        }
    }

    /** 来宾开关打开且 PII 密钥已配置;没有密钥就不收联系方式(不落明文)。 */
    private boolean guestReplyOn() {
        if (!gate.guestReplyEnabled()) return false;
        if (pii == null || !pii.isEnabled()) {
            log.warn("feature.flag.clubGuestReply 已打开但 chengyin.pii.key 未配置，来宾回复保持关闭");
            return false;
        }
        return true;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> guestRsvp(String token, String response, String name, String contactType,
                                         String contact) {
        requireGuestReplyOpen();
        ClubEventShareLink link = requireLink(token);
        String normalized = normalizeResponse(response);
        EventContext ev = loadPublishedEvent(link.getActivityId(), null);
        if (membersOnly(ev.club)) {
            throw fail(HttpStatus.FORBIDDEN, "LOGIN_REQUIRED", "这场活动只对俱乐部成员开放，请登录后回复");
        }
        requireOpenForReplies(ev);
        String guestName = name == null ? "" : name.trim();
        if (guestName.isEmpty() || guestName.codePointCount(0, guestName.length()) > 32) {
            throw fail(422, "NAME_INVALID", "请填写 1–32 个字的称呼");
        }
        if (sensitiveLibrary != null && sensitiveLibrary.blockingCategory(guestName, "TEXT_CHECK", null) != null) {
            throw fail(422, "NAME_REJECTED", ISensitiveContentLibrary.VIOLATION_MESSAGE);
        }
        String type = contactType == null ? "" : contactType.trim().toUpperCase(Locale.ROOT);
        String normalizedContact = normalizeContact(type, contact);
        Date now = clock.get();
        ClubEventRsvp row = new ClubEventRsvp();
        row.setActivityId(ev.activity.getId());
        row.setClubId(ev.club.getId());
        row.setResponse(normalized);
        row.setShareLinkId(link.getId());
        row.setGuestName(guestName);
        row.setGuestContactType(type);
        row.setGuestContactEnc(pii.encrypt(normalizedContact));
        row.setGuestKey(pii.blindIndex(type + ":" + normalizedContact));
        row.setCreateTime(now);
        row.setUpdateTime(now);
        mapper.upsertGuestRsvp(row);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("activityId", ev.activity.getId());
        out.put("myResponse", normalized);
        Map<String, Integer> counts = counts(ev.activity.getId());
        Map<String, Object> visibleCounts = new LinkedHashMap<>();
        visibleCounts.put("going", counts.get("going"));
        visibleCounts.put("interested", counts.get("interested"));
        out.put("counts", visibleCounts);
        return out;
    }

    // ------------------------------------------------------------ photo wall

    @Override
    public Map<String, Object> photos(Long memberId, Long activityId, Long beforeId) {
        gate.requireEnabled();
        requireMember(memberId);
        EventContext ev = loadVisibleEvent(activityId, memberId);
        if (!canSeeWall(ev, memberId)) {
            throw fail(HttpStatus.FORBIDDEN, "WALL_HIDDEN", "照片墙只对来过的人和俱乐部成员可见");
        }
        // 与社区广场同一拉黑规则(im_block 双向);主理人要能隐藏任何照片,不过滤
        Long blockViewer = governs(ev.club, memberId) ? null : memberId;
        List<ClubEventPhoto> rows = mapper.selectWall(ev.activity.getId(), blockViewer,
                beforeId != null && beforeId > 0 ? beforeId : null, WALL_PAGE);
        List<Map<String, Object>> items = new ArrayList<>();
        Long next = null;
        if (rows != null) {
            for (ClubEventPhoto p : rows) {
                next = p.getId();
                String url;
                try {
                    url = mediaAssetService.approvedUrl(p.getMediaAssetId());
                } catch (RuntimeException unavailable) {
                    log.warn("照片墙媒体地址不可用，跳过 photoId={} mediaAssetId={}", p.getId(), p.getMediaAssetId());
                    continue;
                }
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("photoId", p.getId());
                item.put("url", url);
                item.put("nickname", p.getNickname());
                item.put("avatar", p.getAvatar());
                item.put("mine", memberId.equals(p.getMemberId()));
                item.put("createdAt", iso(p.getCreateTime()));
                items.add(item);
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("activityId", ev.activity.getId());
        out.put("total", mapper.countWall(ev.activity.getId(), blockViewer));
        out.put("items", items);
        out.put("nextBeforeId", rows != null && rows.size() == WALL_PAGE ? next : null);
        out.put("canUpload", uploadWindowOpen(ev) && canSeeWall(ev, memberId));
        out.put("canModerate", governs(ev.club, memberId));
        return out;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> addPhoto(Long memberId, Long activityId, Long mediaAssetId) {
        gate.requireEnabled();
        requireMember(memberId);
        if (mediaAssetId == null || mediaAssetId <= 0) {
            throw fail(422, "MEDIA_REQUIRED", "请先上传照片");
        }
        EventContext ev = loadPublishedEvent(activityId, memberId);
        if (!canSeeWall(ev, memberId)) {
            throw fail(HttpStatus.FORBIDDEN, "WALL_HIDDEN", "照片墙只对来过的人和俱乐部成员可见");
        }
        if (!uploadWindowOpen(ev)) {
            throw fail(HttpStatus.CONFLICT, "UPLOAD_CLOSED", "活动开始后到结束后 30 天内可以上传照片");
        }
        Map<String, Object> asset = mediaAssetMapper.select(mediaAssetId);
        if (asset == null || !(asset.get("memberId") instanceof Number)
                || ((Number) asset.get("memberId")).longValue() != memberId
                || (asset.get("ownerType") != null && !"APP".equals(String.valueOf(asset.get("ownerType"))))) {
            throw fail(HttpStatus.FORBIDDEN, "MEDIA_NOT_OWNED", "媒体不属于当前账号，请重新上传");
        }
        if (!"IMAGE".equals(asset.get("mediaType"))) {
            throw fail(422, "MEDIA_TYPE", "照片墙只收图片");
        }
        String reviewState = asset.get("reviewState") == null ? "" : String.valueOf(asset.get("reviewState"));
        if (!"APPROVED".equals(reviewState) && !"HOLD".equals(reviewState)) {
            throw fail(422, "MEDIA_REJECTED", "这张照片没有通过审核");
        }
        if (mapper.countMemberPhotos(ev.activity.getId(), memberId) >= PHOTOS_PER_MEMBER) {
            throw fail(HttpStatus.CONFLICT, "PHOTO_LIMIT", "每人每场最多上传 " + PHOTOS_PER_MEMBER + " 张");
        }
        Date now = clock.get();
        ClubEventPhoto photo = new ClubEventPhoto();
        photo.setActivityId(ev.activity.getId());
        photo.setClubId(ev.club.getId());
        photo.setMemberId(memberId);
        photo.setMediaAssetId(mediaAssetId);
        photo.setCreateTime(now);
        photo.setUpdateTime(now);
        try {
            mapper.insertPhoto(photo);
        } catch (DuplicateKeyException duplicate) {
            throw fail(HttpStatus.CONFLICT, "PHOTO_ALREADY_POSTED", "这张照片已经在墙上了");
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("photoId", photo.getId());
        out.put("reviewState", reviewState);
        out.put("visible", "APPROVED".equals(reviewState));
        return out;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> removePhoto(Long memberId, Long photoId) {
        gate.requireEnabled();
        requireMember(memberId);
        ClubEventPhoto photo = photoId == null ? null : mapper.selectPhoto(photoId);
        if (photo == null || ClubEventPhoto.DELETED.equals(photo.getState())) {
            throw fail(HttpStatus.NOT_FOUND, "PHOTO_NOT_FOUND", "照片不存在");
        }
        Date now = clock.get();
        String outcome;
        if (memberId.equals(photo.getMemberId())) {
            if (mapper.deleteOwnPhoto(photo.getId(), memberId, now) != 1) {
                throw fail(HttpStatus.NOT_FOUND, "PHOTO_NOT_FOUND", "照片不存在");
            }
            outcome = ClubEventPhoto.DELETED;
        } else {
            Club club = clubService.selectClubById(photo.getClubId());
            if (club == null || !governs(club, memberId)) {
                throw fail(HttpStatus.FORBIDDEN, "NOT_ALLOWED", "只能删除自己的照片");
            }
            if (mapper.hidePhoto(photo.getId(), photo.getActivityId(), memberId, now) != 1) {
                throw fail(HttpStatus.CONFLICT, "PHOTO_NOT_VISIBLE", "照片已不在墙上");
            }
            outcome = ClubEventPhoto.HIDDEN;
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("photoId", photo.getId());
        out.put("state", outcome);
        return out;
    }

    // --------------------------------------------------------------- helpers

    static final class EventContext {
        final CmsActivity activity;
        final Club club;
        final String timezone;

        EventContext(CmsActivity activity, Club club, String timezone) {
            this.activity = activity;
            this.club = club;
            this.timezone = timezone;
        }
    }

    private EventContext loadEvent(Long activityId) {
        if (activityId == null || activityId <= 0) {
            throw fail(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "活动不存在");
        }
        CmsActivity activity = activityMapper.selectCmsActivityById(activityId);
        if (activity == null || activity.getClubId() == null
                || (activity.getDelFlag() != null && activity.getDelFlag() != 0)) {
            throw fail(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "活动不存在");
        }
        Club club = clubService.selectClubById(activity.getClubId());
        if (club == null || (club.getDelFlag() != null && club.getDelFlag() != 0)) {
            throw fail(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "活动不存在");
        }
        return new EventContext(activity, club, timezoneOf(activity.getId()));
    }

    /**
     * 已审核通过且已上架、父主题对 viewer 可见的俱乐部活动(取消的也返回,由调用方决定能做什么)。
     * viewer 为空 = 免登录访客(分享落地页)。
     */
    private EventContext loadPublishedEvent(Long activityId, Long viewer) {
        EventContext ev = loadEvent(activityId);
        if (!published(ev.activity) || mapper.countVisibleActivity(ev.activity.getId(), viewer) <= 0) {
            throw fail(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "活动不存在");
        }
        return ev;
    }

    /** 读接口:已上架且可见的对所有可见者开放;其余只给治理者(主理人/管理员)看。 */
    private EventContext loadVisibleEvent(Long activityId, Long viewer) {
        EventContext ev = loadEvent(activityId);
        if (governs(ev.club, viewer)) return ev;
        if (!published(ev.activity) || mapper.countVisibleActivity(ev.activity.getId(), viewer) <= 0) {
            throw fail(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "活动不存在");
        }
        return ev;
    }

    private static boolean published(CmsActivity a) {
        return a.getStatus() != null && a.getStatus() == 1L
                && a.getPublishStatus() != null && a.getPublishStatus() == 1L;
    }

    private String timezoneOf(Long activityId) {
        try {
            String tz = mapper.selectEventTimezone(activityId);
            if (tz != null && !tz.isBlank()) {
                ZoneId.of(tz.trim());
                return tz.trim();
            }
        } catch (RuntimeException invalid) {
            log.warn("活动时区读取失败，按默认时区 activityId={}", activityId);
        }
        return DEFAULT_TIMEZONE;
    }

    private Date endOf(CmsActivity a) {
        if (a.getEndDate() != null) return a.getEndDate();
        if (a.getStartDate() != null) return new Date(a.getStartDate().getTime() + DEFAULT_DURATION_MS);
        return null;
    }

    private boolean openForReplies(EventContext ev) {
        if (ev.activity.getCancelTime() != null) return false;
        Date end = endOf(ev.activity);
        return end == null || clock.get().before(end);
    }

    private void requireOpenForReplies(EventContext ev) {
        if (ev.activity.getCancelTime() != null) {
            throw fail(HttpStatus.CONFLICT, "EVENT_CANCELLED", "活动已取消");
        }
        if (!openForReplies(ev)) {
            throw fail(HttpStatus.CONFLICT, "EVENT_ENDED", "活动已结束");
        }
    }

    private boolean uploadWindowOpen(EventContext ev) {
        if (ev.activity.getCancelTime() != null || ev.activity.getStartDate() == null) return false;
        Date now = clock.get();
        if (now.before(ev.activity.getStartDate())) return false;
        Date end = endOf(ev.activity);
        return end == null || now.getTime() <= end.getTime() + PHOTO_UPLOAD_GRACE_MS;
    }

    private static boolean membersOnly(Club club) {
        return club.getPublicVisible() != null && club.getPublicVisible() == 0;
    }

    private boolean isActiveMember(Club club, Long viewer) {
        if (viewer == null || viewer <= 0) return false;
        if (club.getMemberId() != null && club.getMemberId().equals(viewer)) return true;
        try {
            ClubMember m = clubMemberService.selectMembershipRecord(club.getId(), viewer);
            return m != null && Integer.valueOf(1).equals(m.getStatus());
        } catch (RuntimeException e) {
            log.warn("俱乐部成员身份读取失败，按非成员处理 clubId={}", club.getId(), e);
            return false;
        }
    }

    private boolean canView(Club club, Long viewer) {
        return !membersOnly(club) || isActiveMember(club, viewer);
    }

    private boolean governs(Club club, Long viewer) {
        if (viewer == null || viewer <= 0) return false;
        try {
            return clubMemberService.canGovernClub(club, viewer);
        } catch (RuntimeException e) {
            log.warn("俱乐部治理权读取失败，按无权处理 clubId={}", club.getId(), e);
            return false;
        }
    }

    /** 「来过的人和俱乐部成员」:成员/主理人,或回复了「我去」,或已签到。 */
    private boolean canSeeWall(EventContext ev, Long viewer) {
        if (!canView(ev.club, viewer)) return false;
        if (isActiveMember(ev.club, viewer) || governs(ev.club, viewer)) return true;
        ClubEventRsvp mine = mapper.selectMemberRsvp(ev.activity.getId(), viewer);
        if (mine != null && ClubEventRsvp.GOING.equals(mine.getResponse())) return true;
        return mapper.countCheckin(ev.activity.getId(), viewer) > 0;
    }

    private Map<String, Object> summaryOf(EventContext ev, Long viewer) {
        ClubEventRsvp mine = mapper.selectMemberRsvp(ev.activity.getId(), viewer);
        boolean governor = governs(ev.club, viewer);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("activityId", ev.activity.getId());
        out.put("myResponse", mine == null ? null : mine.getResponse());
        out.put("counts", counts(ev.activity.getId()));
        out.put("faces", faces(ev.activity.getId(), viewer));
        out.put("canSeeGuests", governor || mine != null);
        out.put("host", governor);
        out.put("checkedIn", mapper.countCheckin(ev.activity.getId(), viewer) > 0);
        out.put("openForReplies", openForReplies(ev));
        out.put("event", eventCard(ev));
        return out;
    }

    /** 出参只有 going / interested / cant 三键。 */
    private Map<String, Integer> counts(Long activityId) {
        Map<String, Integer> counts = new LinkedHashMap<>();
        counts.put("going", 0);
        counts.put("interested", 0);
        counts.put("cant", 0);
        List<Map<String, Object>> rows = mapper.countByResponse(activityId);
        if (rows != null) {
            for (Map<String, Object> r : rows) {
                Object key = r.get("response");
                Object total = r.get("total");
                if (key == null || !(total instanceof Number)) continue;
                String k = String.valueOf(key).toLowerCase(Locale.ROOT);
                if (counts.containsKey(k)) counts.put(k, ((Number) total).intValue());
            }
        }
        return counts;
    }

    /** viewer 非空时去掉与 viewer 互相拉黑的人;落地页(免登录)传 null。 */
    private List<Map<String, Object>> faces(Long activityId, Long viewer) {
        List<ClubEventRsvp> rows = mapper.selectGoingFaces(activityId, viewer, FACES_LIMIT);
        List<Map<String, Object>> faces = new ArrayList<>();
        if (rows != null) {
            for (ClubEventRsvp r : rows) {
                Map<String, Object> f = new LinkedHashMap<>();
                f.put("nickname", r.getNickname());
                f.put("avatar", r.getAvatar());
                faces.add(f);
            }
        }
        return faces;
    }

    private Map<String, Object> eventCard(EventContext ev) {
        CmsActivity a = ev.activity;
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("id", a.getId());
        e.put("title", a.getName());
        e.put("coverUrl", a.getImgUrl());
        e.put("startAt", iso(a.getStartDate()));
        e.put("endAt", iso(a.getEndDate()));
        e.put("timezone", ev.timezone);
        e.put("placeName", a.getAddressName());
        e.put("address", a.getAddress());
        e.put("cancelled", a.getCancelTime() != null);
        Date end = endOf(a);
        e.put("ended", end != null && !clock.get().before(end));
        return e;
    }

    private static Map<String, Object> clubCard(Club club) {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("id", club.getId());
        c.put("name", club.getName());
        c.put("logo", club.getLogo());
        c.put("city", club.getCity());
        return c;
    }

    private Map<String, Object> hostCard(Long hostMemberId) {
        Map<String, Object> h = new LinkedHashMap<>();
        UmsMember host = null;
        if (hostMemberId != null) {
            try {
                host = memberService.selectUmsMemberById(hostMemberId);
            } catch (RuntimeException e) {
                log.warn("主理人资料读取失败 memberId={}", hostMemberId);
            }
        }
        h.put("nickname", host == null ? null : host.getNickname());
        h.put("avatar", host == null ? null : host.getAvatar());
        return h;
    }

    private ClubEventShareLink requireLink(String token) {
        String t = token == null ? "" : token.trim();
        if (!TOKEN.matcher(t).matches()) {
            throw fail(HttpStatus.NOT_FOUND, "LINK_NOT_FOUND", "链接已失效");
        }
        ClubEventShareLink link = mapper.selectShareLinkByToken(t);
        if (link == null || link.getRevokedAt() != null) {
            throw fail(HttpStatus.NOT_FOUND, "LINK_NOT_FOUND", "链接已失效");
        }
        return link;
    }

    private Long shareLinkIdFor(String shareToken, Long activityId) {
        if (shareToken == null || !TOKEN.matcher(shareToken.trim()).matches()) return null;
        ClubEventShareLink link = mapper.selectShareLinkByToken(shareToken.trim());
        return link != null && link.getRevokedAt() == null && activityId.equals(link.getActivityId())
                ? link.getId() : null;
    }

    static String normalizeResponse(String response) {
        String r = response == null ? "" : response.trim().toUpperCase(Locale.ROOT);
        if (!ClubEventRsvp.validResponse(r)) {
            throw fail(422, "RESPONSE_INVALID", "回复只能是 GOING / INTERESTED / CANT");
        }
        return r;
    }

    static String normalizeContact(String type, String contact) {
        String raw = contact == null ? "" : contact.trim();
        if ("EMAIL".equals(type)) {
            String email = raw.toLowerCase(Locale.ROOT);
            if (email.length() > 128 || !EMAIL.matcher(email).matches()) {
                throw fail(422, "CONTACT_INVALID", "邮箱格式不对");
            }
            return email;
        }
        if ("PHONE".equals(type)) {
            String phone = raw.replaceAll("[\\s()-]", "");
            if (!PHONE.matcher(phone).matches()) {
                throw fail(422, "CONTACT_INVALID", "手机号格式不对");
            }
            return phone;
        }
        throw fail(422, "CONTACT_TYPE_INVALID", "联系方式只能是 PHONE 或 EMAIL");
    }

    /** 非主理人看免登录来宾只见首字 + *。 */
    static String maskName(String name) {
        if (name == null || name.isEmpty()) return "*";
        int first = name.codePointAt(0);
        return new String(Character.toChars(first)) + "*";
    }

    static String newToken() {
        byte[] bytes = new byte[16];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String iso(Date date) {
        return date == null ? null : Instant.ofEpochMilli(date.getTime()).toString();
    }

    private static void requireMember(Long memberId) {
        if (memberId == null || memberId <= 0) {
            throw fail(HttpStatus.UNAUTHORIZED, "LOGIN_REQUIRED", "请先登录");
        }
    }

    static ServiceException fail(int code, String reason, String message) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("reason", reason);
        return new ServiceException(message, code).setData(data);
    }
}
