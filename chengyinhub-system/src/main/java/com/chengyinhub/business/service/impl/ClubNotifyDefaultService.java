package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.domain.ClubNotifyDefault;
import com.chengyinhub.business.domain.ClubNotifyDefaultRequest;
import com.chengyinhub.business.mapper.ClubNotifyDefaultMapper;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * GET/POST /api/club/settings/notify-level 的业务:俱乐部默认通知级别(所有消息 / 仅提及我)。
 *
 * <p>读:主理人或在册成员(status=1)。写:只有主理人(与「开放设置」同一口径),带版本号 CAS,
 * 以 (会员, request_id) 幂等 —— 同一请求重放返回原回执,不重复写。契约:docs/api/club-notify-level.md
 */
@Service
public class ClubNotifyDefaultService {

    public static final String FLAG_KEY = "feature.flag.clubNotifyLevel";
    public static final String VERSION_CONFLICT = "CLUB_DEFAULT_VERSION_CONFLICT";
    public static final String VERSION_EXHAUSTED = "CLUB_DEFAULT_VERSION_EXHAUSTED";
    /** 未配置时的默认级别:仅提及我(iOS 校验 configured=false 必须是 level=1、version=0)。 */
    public static final int UNCONFIGURED_LEVEL = 1;

    private static final Pattern REQUEST_ID = Pattern.compile("^[A-Za-z0-9_-]{16,96}$");

    @Autowired
    private ClubNotifyDefaultMapper mapper;

    @Autowired
    private IClubService clubService;

    @Autowired
    private IClubMemberService clubMemberService;

    @Autowired
    private ISysConfigService configService;

    private TransactionTemplate tx;

    @Autowired
    void setTransactionManager(PlatformTransactionManager transactions) {
        this.tx = new TransactionTemplate(transactions);
    }

    /** 业务拒绝(未写库):httpCode 进 AjaxResult.code,errorCode 原样给客户端。 */
    public static class Rejected extends RuntimeException {
        private final int code;
        private final String errorCode;

        public Rejected(int code, String errorCode, String message) {
            super(message);
            this.code = code;
            this.errorCode = errorCode;
        }

        public int getCode() { return code; }
        public String getErrorCode() { return errorCode; }
    }

    /** 已校验的写命令(与 iOS NativeChannelNotificationCommand(clubDefault:) 的请求体一一对应)。 */
    public static final class Command {
        final String requestId;
        final long clubId;
        final int level;
        final long version;

        Command(String requestId, long clubId, int level, long version) {
            this.requestId = requestId;
            this.clubId = clubId;
            this.level = level;
            this.version = version;
        }
    }

    public boolean enabled() {
        String v = configService.selectConfigByKey(FLAG_KEY);
        return v != null && ("true".equalsIgnoreCase(v.trim()) || "1".equals(v.trim()));
    }

    /** clubId 为十进制正整数串(无前导零)。 */
    public static Long parseClubId(Object raw) {
        if (!(raw instanceof String) || !((String) raw).matches("[1-9][0-9]{0,17}")) {
            return null;
        }
        return Long.parseLong((String) raw);
    }

    /** 请求体必须恰好是 request_id / clubId / level / version 四个键,类型与取值同 iOS 校验。 */
    public static Command parse(Map<String, Object> body) {
        if (body == null || body.size() != 4 || !body.keySet().containsAll(java.util.Arrays.asList("request_id", "clubId", "level", "version"))) {
            throw new Rejected(400, "INVALID_INPUT", "请求参数不合法");
        }
        Object rid = body.get("request_id");
        Long clubId = parseClubId(body.get("clubId"));
        Object level = body.get("level");
        Object version = body.get("version");
        if (!(rid instanceof String) || !REQUEST_ID.matcher((String) rid).matches() || clubId == null
                || !(level instanceof Integer) || ((Integer) level != 0 && (Integer) level != 1)
                || !(version instanceof Integer || version instanceof Long) || ((Number) version).longValue() < 0) {
            throw new Rejected(400, "INVALID_INPUT", "请求参数不合法");
        }
        return new Command((String) rid, clubId, (Integer) level, ((Number) version).longValue());
    }

    public Map<String, Object> read(Long memberId, long clubId) {
        requireReader(memberId, clubId);
        return view(clubId, mapper.selectByClubId(clubId));
    }

    public Map<String, Object> save(Long memberId, Command cmd) {
        Club club = requireOwner(memberId, cmd.clubId);
        ClubNotifyDefaultRequest replay = mapper.selectRequest(memberId, cmd.requestId);
        if (replay != null) {
            return replayReceipt(replay, cmd);
        }
        try {
            ClubNotifyDefaultRequest done = tx.execute(status -> apply(memberId, club.getId(), cmd));
            return receipt(done);
        } catch (DuplicateKeyException raced) {
            // 同一 request_id 并发重放:另一笔已落回执,本笔整体回滚,返回那一笔的回执。
            ClubNotifyDefaultRequest stored = mapper.selectRequest(memberId, cmd.requestId);
            if (stored == null) {
                throw new Rejected(409, VERSION_CONFLICT, "设置已被修改，请刷新后重试");
            }
            return replayReceipt(stored, cmd);
        }
    }

    private ClubNotifyDefaultRequest apply(Long memberId, Long clubId, Command cmd) {
        ClubNotifyDefault current = mapper.selectByClubIdForUpdate(clubId);
        long currentVersion = current == null ? 0L : current.getVersion();
        ClubNotifyDefaultRequest r = new ClubNotifyDefaultRequest();
        r.setMemberId(memberId);
        r.setRequestId(cmd.requestId);
        r.setClubId(clubId);
        r.setLevel(cmd.level);
        r.setBaseVersion(cmd.version);
        if (cmd.version != currentVersion) {
            reject(r, VERSION_CONFLICT, currentVersion);
        } else if (currentVersion == Long.MAX_VALUE) {
            reject(r, VERSION_EXHAUSTED, currentVersion);
        } else {
            int written = current == null
                    ? mapper.insertFirst(clubId, cmd.level, memberId)
                    : mapper.updateIfVersion(clubId, cmd.level, currentVersion, memberId);
            if (written == 1) {
                r.setStatus("APPLIED");
                r.setResultVersion(currentVersion + 1);
            } else {
                reject(r, VERSION_CONFLICT, currentVersion);
            }
        }
        mapper.insertRequest(r);
        return r;
    }

    private static void reject(ClubNotifyDefaultRequest r, String code, long currentVersion) {
        r.setStatus("REJECTED");
        r.setRejectionCode(code);
        r.setResultVersion(currentVersion);
    }

    private static Map<String, Object> replayReceipt(ClubNotifyDefaultRequest stored, Command cmd) {
        if (!Objects.equals(stored.getClubId(), cmd.clubId) || !Objects.equals(stored.getLevel(), cmd.level)
                || !Objects.equals(stored.getBaseVersion(), cmd.version)) {
            throw new Rejected(409, "REQUEST_ID_REUSED", "请求标识已用于另一项设置");
        }
        return receipt(stored);
    }

    static Map<String, Object> receipt(ClubNotifyDefaultRequest r) {
        boolean applied = "APPLIED".equals(r.getStatus());
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("version", r.getResultVersion());
        if (!applied) {
            result.put("rejection_code", r.getRejectionCode());
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("request_id", r.getRequestId());
        m.put("status", applied ? "APPLIED" : "REJECTED");
        m.put("operation", "CLUB_DEFAULT");
        m.put("scope_type", 2);
        m.put("scope_id", String.valueOf(r.getClubId()));
        m.put("result_redacted", false);
        m.put("must_refresh_state", !applied);
        m.put("outcome", applied ? "APPLIED" : "REJECTED");
        m.put("result", result);
        return m;
    }

    static Map<String, Object> view(long clubId, ClubNotifyDefault row) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("club_id", String.valueOf(clubId));
        boolean configured = row != null && row.getVersion() != null && row.getVersion() > 0;
        m.put("level", configured ? row.getLevel() : UNCONFIGURED_LEVEL);
        m.put("version", configured ? row.getVersion() : 0L);
        m.put("configured", configured);
        m.put("updated_at", configured ? instant(row.getUpdateTime()) : null);
        return m;
    }

    private static String instant(Date d) {
        if (d == null) return null;
        return d.toInstant().truncatedTo(ChronoUnit.SECONDS).atZone(ZoneId.systemDefault())
                .format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
    }

    private Club requireClub(long clubId) {
        Club club = clubService.selectClubById(clubId);
        if (club == null) {
            throw new Rejected(404, "CLUB_NOT_FOUND", "俱乐部不存在");
        }
        return club;
    }

    private Club requireOwner(Long memberId, long clubId) {
        Club club = requireClub(clubId);
        if (memberId == null || !memberId.equals(club.getMemberId())) {
            throw new Rejected(403, "CLUB_DEFAULT_FORBIDDEN", "只有主理人可以修改默认通知");
        }
        return club;
    }

    private void requireReader(Long memberId, long clubId) {
        Club club = requireClub(clubId);
        if (memberId != null && memberId.equals(club.getMemberId())) {
            return;
        }
        ClubMember m = memberId == null ? null : clubMemberService.selectMembershipRecord(clubId, memberId);
        if (m == null || !Integer.valueOf(1).equals(m.getStatus())) {
            throw new Rejected(403, "CLUB_DEFAULT_FORBIDDEN", "仅俱乐部成员可查看");
        }
    }
}
