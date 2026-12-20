package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.domain.LocalLegendPerk;
import com.chengyinhub.business.domain.LocalLegendPreference;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.vo.LocalLegendBoardRow;
import com.chengyinhub.business.domain.vo.LocalLegendPlace;
import com.chengyinhub.business.mapper.LocalLegendMapper;
import com.chengyinhub.business.service.ILocalLegendService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 常客(Local Legend)。
 *
 * <ul>
 *   <li>到访真源:roam_shop_visit.source_type=1(服务端到点校验 + 位置授权),见 LocalLegendMapper.xml。</li>
 *   <li>到访日:Asia/Shanghai 日(库里 DATETIME 墙钟,连接串 GMT+8)。一天最多算一次。</li>
 *   <li>快照榜:截至昨天的 90 个整日 [forDate-90, forDate),夜间任务重算;「你自己」读时实时算
 *       [today-89, today],所以白天你的次数可能先于榜单更新。</li>
 *   <li>退出:立即从读榜结果里隐藏,下次重算时不再计入;重新加入只从加入当天起计。</li>
 *   <li>福利:商家提供和兑现,平台不结算;文本过内容安全且不得要求分享。</li>
 * </ul>
 */
@Service
public class LocalLegendServiceImpl implements ILocalLegendService {
    private static final Logger log = LoggerFactory.getLogger(LocalLegendServiceImpl.class);

    public static final ZoneId DAY_ZONE = ZoneId.of("Asia/Shanghai");
    public static final int WINDOW_DAYS = 90;
    public static final int WEEKS = 13;
    public static final int BOARD_SIZE = 20;
    static final int PERK_TEXT_MAX = 40;
    static final int PERK_MONTHLY_LIMIT_MAX = 10;
    /** 福利不得以分享、转发、好评、拉新为条件(平台不为分享给奖励)。 */
    static final String[] SHARING_TERMS = {
            "分享", "转发", "朋友圈", "晒图", "晒单", "好评", "点评", "评价", "小红书", "抖音", "微博",
            "邀请", "拉新", "集赞", "点赞", "关注", "share", "repost", "retweet", "review", "invite", "follow", "like"
    };

    @Autowired private LocalLegendMapper mapper;
    @Autowired private LocalLegendFeatureGate gate;
    @Autowired private IMerchantAccessService merchantAccessService;
    @Autowired private IUmsMemberService umsMemberService;
    @Autowired private IWxContentSecurityService wxSec;

    private Clock clock = Clock.system(DAY_ZONE);

    @Override
    public boolean isEnabled() {
        return gate.isEnabled();
    }

    @Override
    public LocalDate today() {
        return LocalDate.now(clock.withZone(DAY_ZONE));
    }

    // ───────────────────────────── 读 ─────────────────────────────

    @Override
    public Map<String, Object> place(Long viewer, String placeType, Long placeId) {
        gate.requireEnabled();
        requireLogin(viewer);
        String type = normalizeType(placeType);
        requirePlaceId(placeId);
        LocalLegendPlace place = requirePlace(type, placeId);
        LocalDate today = today();

        List<LocalLegendBoardRow> board = rerank(mapper.selectVisibleBoard(type, placeId, BOARD_SIZE));
        LocalLegendBoardRow legend = board.isEmpty() ? null : board.get(0);
        LocalLegendPreference pref = mapper.selectPreference(viewer);
        boolean optedOut = pref != null && pref.isOptedOut();

        LocalDateTime weeksSince = today.minusDays(WEEKS * 7L - 1).atStartOfDay();
        LocalDateTime until = today.plusDays(1).atStartOfDay();
        List<LocalDate> myDays = countedDays(type, placeId, viewer, pref, weeksSince, until, true);
        int myCount = countInWindow(myDays, today);

        boolean viewerIsLegend = legend != null && viewer.equals(legend.getMemberId());
        LocalLegendBoardRow rival = viewerIsLegend ? (board.size() > 1 ? board.get(1) : null) : legend;
        List<LocalDate> rivalDays = rival == null ? Collections.emptyList()
                : countedDays(type, placeId, rival.getMemberId(), mapper.selectPreference(rival.getMemberId()),
                        weeksSince, until, false);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("placeType", type);
        data.put("placeId", placeId);
        data.put("name", place.getName());
        data.put("coverImg", place.getCoverImg());
        data.put("windowDays", WINDOW_DAYS);
        data.put("timezone", DAY_ZONE.getId());
        data.put("today", today.toString());
        data.put("state", legend == null ? "NO_LEGEND" : (viewerIsLegend ? "YOU_ARE_LEGEND" : "LEGEND"));
        int dataDays = dataDays(place.getOpenedAt(), today);
        data.put("dataDays", dataDays);
        data.put("newPlace", dataDays < WINDOW_DAYS);
        data.put("computedForDate", legend == null || legend.getComputedForDate() == null
                ? null : legend.getComputedForDate().toString());
        data.put("computedAt", legend == null || legend.getComputedAt() == null
                ? null : legend.getComputedAt().getTime());
        data.put("legend", legend == null ? null : boardEntry(legend, viewer));
        List<Map<String, Object>> rows = new ArrayList<>(board.size());
        Integer myRank = null;
        for (LocalLegendBoardRow r : board) {
            rows.add(boardEntry(r, viewer));
            if (viewer.equals(r.getMemberId())) myRank = r.getRankNo();
        }
        data.put("board", rows);
        data.put("visitorCount", mapper.countPlaceVisitors(type, placeId,
                today.minusDays(WINDOW_DAYS).atStartOfDay(), today.atStartOfDay()));

        Map<String, Object> me = new LinkedHashMap<>();
        me.put("visitDays", myCount);
        me.put("rank", myRank);
        me.put("isLegend", viewerIsLegend);
        me.put("optedOut", optedOut);
        me.put("visitsToBecomeLegend", optedOut || viewerIsLegend ? null
                : (legend == null ? 1 : Math.max(1, legend.getVisitDays() - myCount + 1)));
        data.put("me", me);

        Map<String, Object> weeks = new LinkedHashMap<>();
        weeks.put("me", weekBuckets(myDays, today));
        weeks.put("rival", rival == null ? null : weekBuckets(rivalDays, today));
        weeks.put("rivalRole", rival == null ? null : (viewerIsLegend ? "SECOND" : "LEGEND"));
        data.put("weeks", weeks);

        LocalLegendPerk perk = mapper.selectActivePerk(type, placeId);
        if (perk == null) {
            data.put("perk", null);
        } else {
            Map<String, Object> p = new LinkedHashMap<>();
            p.put("text", perk.getPerkText());
            p.put("monthlyLimit", perk.getMonthlyLimit());
            p.put("merchantName", perk.getMerchantName());
            p.put("eligible", viewerIsLegend && !optedOut);
            data.put("perk", p);
        }
        data.put("canManagePerk", canManagePerk(viewer, type, placeId));
        return data;
    }

    @Override
    public Map<String, Object> row(Long viewer, String placeType, Long placeId) {
        gate.requireEnabled();
        requireLogin(viewer);
        String type = normalizeType(placeType);
        requirePlaceId(placeId);
        requirePlace(type, placeId);
        LocalDate today = today();
        List<LocalLegendBoardRow> board = rerank(mapper.selectVisibleBoard(type, placeId, 1));
        LocalLegendBoardRow legend = board.isEmpty() ? null : board.get(0);
        LocalLegendPreference pref = mapper.selectPreference(viewer);
        List<LocalDate> myDays = countedDays(type, placeId, viewer, pref,
                today.minusDays(WINDOW_DAYS - 1L).atStartOfDay(), today.plusDays(1).atStartOfDay(), true);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("placeType", type);
        data.put("placeId", placeId);
        data.put("windowDays", WINDOW_DAYS);
        data.put("legendNickname", legend == null ? null : legend.getNickname());
        data.put("legendVisitDays", legend == null ? 0 : legend.getVisitDays());
        data.put("myVisitDays", myDays.size());
        data.put("isLegend", legend != null && viewer.equals(legend.getMemberId()));
        data.put("optedOut", pref != null && pref.isOptedOut());
        return data;
    }

    // ───────────────────────────── 退出 / 重新加入 ─────────────────────────────

    @Override
    public Map<String, Object> optOut(Long viewer) {
        gate.requireEnabled();
        requireLogin(viewer);
        mapper.upsertOptOut(viewer, new Date());
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("optedOut", true);
        return data;
    }

    @Override
    public Map<String, Object> optIn(Long viewer) {
        gate.requireEnabled();
        requireLogin(viewer);
        LocalDate today = today();
        // 只有之前退出过的人才有行;没退出过的人本来就在榜里,不写行、不截断历史。
        mapper.optIn(viewer, today.atStartOfDay(), new Date());
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("optedOut", false);
        LocalLegendPreference pref = mapper.selectPreference(viewer);
        data.put("countedFrom", pref == null || pref.getCountedFrom() == null
                ? null : pref.getCountedFrom().toLocalDate().toString());
        data.put("timezone", DAY_ZONE.getId());
        return data;
    }

    // ───────────────────────────── 商家福利 ─────────────────────────────

    @Override
    public Map<String, Object> savePerk(Long viewer, String placeType, Long placeId, String text, Integer monthlyLimit) {
        gate.requireEnabled();
        requireLogin(viewer);
        String type = normalizeType(placeType);
        requirePlaceId(placeId);
        MerchantAccessContext access = requireOwnedPlace(viewer, type, placeId);
        String perkText = validatePerkText(text);
        if (monthlyLimit != null && (monthlyLimit < 1 || monthlyLimit > PERK_MONTHLY_LIMIT_MAX)) {
            throw new ServiceException("每月可领次数应为 1–" + PERK_MONTHLY_LIMIT_MAX + " 次或不限", HttpStatus.BAD_REQUEST);
        }
        String verdict = wxSec.checkText(perkText, openidOf(viewer));
        if (verdict != null) throw new ServiceException(verdict, HttpStatus.BAD_REQUEST);

        Date now = new Date();
        LocalLegendPerk perk = new LocalLegendPerk();
        perk.setPlaceType(type);
        perk.setPlaceId(placeId);
        perk.setMerchantId(access.getMerchantId());
        perk.setPerkText(perkText);
        perk.setMonthlyLimit(monthlyLimit);
        perk.setUpdatedByMemberId(viewer);
        perk.setCreateTime(now);
        perk.setUpdateTime(now);
        mapper.upsertPerk(perk);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("placeType", type);
        data.put("placeId", placeId);
        data.put("text", perkText);
        data.put("monthlyLimit", monthlyLimit);
        return data;
    }

    @Override
    public Map<String, Object> removePerk(Long viewer, String placeType, Long placeId) {
        gate.requireEnabled();
        requireLogin(viewer);
        String type = normalizeType(placeType);
        requirePlaceId(placeId);
        MerchantAccessContext access = requireOwnedPlace(viewer, type, placeId);
        int removed = mapper.removePerk(type, placeId, access.getMerchantId(), new Date());
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("removed", removed > 0);
        return data;
    }

    // ───────────────────────────── 夜间重算 ─────────────────────────────

    @Override
    public List<Long> candidatePlaces(String placeType, LocalDate forDate, long afterId, int limit) {
        String type = normalizeType(placeType);
        LocalDateTime windowStart = forDate.minusDays(WINDOW_DAYS).atStartOfDay();
        LocalDateTime windowEnd = forDate.atStartOfDay();
        return MERCHANT.equals(type)
                ? mapper.selectMerchantCandidates(windowStart, windowEnd, forDate, afterId, limit)
                : mapper.selectStationCandidates(windowStart, windowEnd, forDate, afterId, limit);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public int recomputePlace(String placeType, Long placeId, LocalDate forDate) {
        String type = normalizeType(placeType);
        List<LocalLegendBoardRow> rows = mapper.selectPlaceAggregates(type, placeId,
                forDate.minusDays(WINDOW_DAYS).atStartOfDay(), forDate.atStartOfDay(), BOARD_SIZE);
        mapper.deleteBoard(type, placeId);
        if (rows == null || rows.isEmpty()) return 0;
        Date computedAt = new Date();
        int rank = 0;
        for (LocalLegendBoardRow r : rows) {
            r.setPlaceType(type);
            r.setPlaceId(placeId);
            r.setRankNo(++rank);
            r.setComputedForDate(forDate);
            r.setComputedAt(computedAt);
        }
        mapper.insertBoardRows(rows);
        return rows.size();
    }

    // ───────────────────────────── helpers ─────────────────────────────

    static String normalizeType(String placeType) {
        String t = placeType == null ? "" : placeType.trim().toUpperCase(Locale.ROOT);
        if (STATION.equals(t) || MERCHANT.equals(t)) return t;
        throw new ServiceException("地点类型应为 STATION 或 MERCHANT", HttpStatus.BAD_REQUEST);
    }

    private static void requireLogin(Long viewer) {
        if (viewer == null || viewer <= 0) throw new ServiceException("请先登录", HttpStatus.UNAUTHORIZED);
    }

    private static void requirePlaceId(Long placeId) {
        if (placeId == null || placeId <= 0) throw new ServiceException("缺少地点", HttpStatus.BAD_REQUEST);
    }

    private LocalLegendPlace requirePlace(String type, Long placeId) {
        LocalLegendPlace place = MERCHANT.equals(type)
                ? mapper.selectMerchantPlace(placeId) : mapper.selectStationPlace(placeId);
        if (place == null) throw new ServiceException("地点不存在或已下线", HttpStatus.NOT_FOUND);
        return place;
    }

    /** 商家身份(含店员,需营销写权限)+ 地点归属;任何一项不满足都是 403,不泄露地点是否存在。 */
    private MerchantAccessContext requireOwnedPlace(Long viewer, String type, Long placeId) {
        MerchantAccessContext access = merchantAccessService.require(viewer, MerchantPermission.MARKETING_WRITE);
        if (!ownsPlace(access, type, placeId)) {
            throw new ServiceException("只能给自己的店设置常客福利", HttpStatus.FORBIDDEN);
        }
        return access;
    }

    private boolean ownsPlace(MerchantAccessContext access, String type, Long placeId) {
        if (access == null || access.getMerchantId() == null) return false;
        if (MERCHANT.equals(type)) return access.getMerchantId().equals(placeId);
        return mapper.countOwnedStation(placeId, access.getMerchantId()) > 0;
    }

    private boolean canManagePerk(Long viewer, String type, Long placeId) {
        try {
            MerchantAccessContext access = merchantAccessService.resolve(viewer);
            return access != null && access.hasPermission(MerchantPermission.MARKETING_WRITE)
                    && ownsPlace(access, type, placeId);
        } catch (ServiceException notMerchant) {
            return false;
        }
    }

    static String validatePerkText(String text) {
        String t = text == null ? "" : text.trim();
        if (t.isEmpty()) throw new ServiceException("请填写福利内容", HttpStatus.BAD_REQUEST);
        if (t.codePointCount(0, t.length()) > PERK_TEXT_MAX) {
            throw new ServiceException("福利内容最多 " + PERK_TEXT_MAX + " 个字", HttpStatus.BAD_REQUEST);
        }
        String lower = t.toLowerCase(Locale.ROOT);
        for (String term : SHARING_TERMS) {
            if (lower.contains(term)) {
                throw new ServiceException("常客福利不能要求分享、转发、好评或拉新", HttpStatus.BAD_REQUEST);
            }
        }
        return t;
    }

    private String openidOf(Long memberId) {
        try {
            UmsMember m = umsMemberService.selectUmsMemberById(memberId);
            return m == null ? null : m.getWxOpenId();
        } catch (RuntimeException e) {
            log.warn("读取会员 openid 失败，按无 openid 送审 memberId={}", memberId, e);
            return null;
        }
    }

    /**
     * 某人在 [since, until) 的计入到访日。退出者:对自己(self=true)仍返回原始到访日,方便「你:N 次」展示;
     * 对他人返回空。重新加入者只从 countedFrom 起计。
     */
    private List<LocalDate> countedDays(String type, Long placeId, Long memberId, LocalLegendPreference pref,
                                        LocalDateTime since, LocalDateTime until, boolean self) {
        if (pref != null && pref.isOptedOut() && !self) return Collections.emptyList();
        List<LocalDate> days = mapper.selectMemberVisitDays(type, placeId, memberId, since, until);
        if (days == null) return Collections.emptyList();
        if (pref == null || pref.isOptedOut() || pref.getCountedFrom() == null) return days;
        LocalDate from = pref.getCountedFrom().toLocalDate();
        List<LocalDate> kept = new ArrayList<>(days.size());
        for (LocalDate d : days) if (d != null && !d.isBefore(from)) kept.add(d);
        return kept;
    }

    /** 90 天窗口(含今天)内的到访日数。 */
    static int countInWindow(List<LocalDate> days, LocalDate today) {
        LocalDate first = today.minusDays(WINDOW_DAYS - 1L);
        int n = 0;
        for (LocalDate d : days) if (d != null && !d.isBefore(first) && !d.isAfter(today)) n++;
        return n;
    }

    /** 13 周柱:下标 0 = 最早一周,12 = 含今天的这一周(以今天为周尾的滚动 7 天)。 */
    public static int[] weekBuckets(List<LocalDate> days, LocalDate today) {
        int[] buckets = new int[WEEKS];
        for (LocalDate d : days) {
            if (d == null || d.isAfter(today)) continue;
            long ago = ChronoUnit.DAYS.between(d, today);
            int idx = WEEKS - 1 - (int) (ago / 7);
            if (idx >= 0 && idx < WEEKS) buckets[idx]++;
        }
        return buckets;
    }

    /** 数据天数:开放日到今天(含两端);未知开放日按已满窗口处理。 */
    static int dataDays(Date openedAt, LocalDate today) {
        if (openedAt == null) return WINDOW_DAYS;
        LocalDate opened = openedAt.toInstant().atZone(DAY_ZONE).toLocalDate();
        long days = ChronoUnit.DAYS.between(opened, today) + 1;
        if (days >= WINDOW_DAYS) return WINDOW_DAYS;
        return (int) Math.max(1, days);
    }

    /** 读时滤掉退出者后名次要重排,否则会出现「第 2 名」上面没有第 1 名。 */
    static List<LocalLegendBoardRow> rerank(List<LocalLegendBoardRow> rows) {
        if (rows == null) return Collections.emptyList();
        int rank = 0;
        for (LocalLegendBoardRow r : rows) r.setRankNo(++rank);
        return rows;
    }

    private static Map<String, Object> boardEntry(LocalLegendBoardRow r, Long viewer) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("rank", r.getRankNo());
        m.put("memberId", r.getMemberId());
        m.put("nickname", r.getNickname());
        m.put("avatar", r.getAvatar());
        m.put("visitDays", r.getVisitDays());
        m.put("lastVisitDay", r.getLastVisitDay() == null ? null : r.getLastVisitDay().toString());
        m.put("me", viewer != null && viewer.equals(r.getMemberId()));
        return m;
    }
}
