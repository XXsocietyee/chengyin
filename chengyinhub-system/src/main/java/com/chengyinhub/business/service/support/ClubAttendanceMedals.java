package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 亲临现场勋章(铜 1 / 银 10 / 金 25 / 铂金 50 次到场)与领队勋章(铜 3 / 银 10 / 金 30 场,每场至少 3 人到场)。
 *
 * <p>等级完全由计数派生;达到的等级幂等落到 player_badge(徽章墙读的就是这张表;
 * uk = member_id + badge_code + source_id,source_id 固定 0,重复发放撞键即忽略)。
 * 勋章只能自己挣:没有转赠/交易入口,也不因分享发放任何东西。
 */
@Component
public class ClubAttendanceMedals {
    /** player_badge.source_type:6 = 俱乐部(同 ApiClubController 颁发俱乐部勋章)。 */
    static final int SOURCE_TYPE_CLUB = 6;
    /** 等级勋章是全平台一枚,不挂具体场次/俱乐部,source_id 固定 0 才能靠唯一键幂等。 */
    static final long SOURCE_ID_LEVEL = 0L;
    /** 一场至少几人(领队本人除外)有效到场才算「带过一场」。 */
    public static final int LEADER_MIN_CHECKINS = 3;

    public static final class Level {
        private final String code;
        private final String name;
        private final String tier;
        private final int threshold;

        Level(String code, String name, String tier, int threshold) {
            this.code = code;
            this.name = name;
            this.tier = tier;
            this.threshold = threshold;
        }

        public String code() { return code; }

        public String name() { return name; }

        public String tier() { return tier; }

        public int threshold() { return threshold; }
    }

    public static final List<Level> IN_PERSON = Collections.unmodifiableList(Arrays.asList(
            new Level("CLUB_INPERSON_BRONZE", "亲临现场 · 铜章", "BRONZE", 1),
            new Level("CLUB_INPERSON_SILVER", "亲临现场 · 银章", "SILVER", 10),
            new Level("CLUB_INPERSON_GOLD", "亲临现场 · 金章", "GOLD", 25),
            new Level("CLUB_INPERSON_PLATINUM", "亲临现场 · 铂金章", "PLATINUM", 50)));

    public static final List<Level> LEADER = Collections.unmodifiableList(Arrays.asList(
            new Level("CLUB_LEADER_BRONZE", "领队 · 铜章", "BRONZE", 3),
            new Level("CLUB_LEADER_SILVER", "领队 · 银章", "SILVER", 10),
            new Level("CLUB_LEADER_GOLD", "领队 · 金章", "GOLD", 30)));

    private final PlayerBadgeMapper playerBadgeMapper;

    public ClubAttendanceMedals(PlayerBadgeMapper playerBadgeMapper) {
        this.playerBadgeMapper = playerBadgeMapper;
    }

    /** 计数达到的全部等级(按阈值升序)。 */
    public static List<Level> reached(List<Level> ladder, long count) {
        List<Level> out = new ArrayList<>();
        for (Level level : ladder) {
            if (count >= level.threshold()) out.add(level);
        }
        return out;
    }

    /** 下一档;已满级返回 null。 */
    public static Level next(List<Level> ladder, long count) {
        for (Level level : ladder) {
            if (count < level.threshold()) return level;
        }
        return null;
    }

    /**
     * 把计数已达到、但还没落库的等级补发到 player_badge。
     *
     * @return 本次新落库的 badge code(重放/并发撞键不算新发)
     */
    public List<String> sync(Long memberId, List<Level> ladder, long count, Date now) {
        List<String> unlocked = new ArrayList<>();
        if (memberId == null || memberId <= 0) return unlocked;
        for (Level level : reached(ladder, count)) {
            if (playerBadgeMapper.countByMemberAndCode(memberId, level.code()) > 0) continue;
            PlayerBadge badge = new PlayerBadge();
            badge.setMemberId(memberId);
            badge.setBadgeCode(level.code());
            badge.setBadgeName(level.name());
            badge.setIconUrl("");
            badge.setSourceType(SOURCE_TYPE_CLUB);
            badge.setSourceId(SOURCE_ID_LEVEL);
            badge.setObtainTime(now);
            badge.setCreateTime(now);
            badge.setDelFlag(0);
            try {
                if (playerBadgeMapper.insertPlayerBadge(badge) == 1) unlocked.add(level.code());
            } catch (DuplicateKeyException alreadyAwarded) {
                // 并发或已撤回(del_flag=1)的同一枚:不重发,保持幂等。
            }
        }
        return unlocked;
    }

    /** 给客户端的进度投影:各档是否达成、当前档、下一档与还差多少。 */
    public static Map<String, Object> progress(List<Level> ladder, long count, String unit) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("count", count);
        out.put("unit", unit);
        List<Map<String, Object>> levels = new ArrayList<>();
        Level current = null;
        for (Level level : ladder) {
            boolean on = count >= level.threshold();
            if (on) current = level;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("code", level.code());
            row.put("name", level.name());
            row.put("tier", level.tier());
            row.put("threshold", level.threshold());
            row.put("unlocked", on);
            levels.add(row);
        }
        out.put("levels", levels);
        out.put("currentCode", current == null ? null : current.code());
        Level next = next(ladder, count);
        out.put("nextCode", next == null ? null : next.code());
        out.put("remainingToNext", next == null ? 0 : next.threshold() - count);
        return out;
    }
}
