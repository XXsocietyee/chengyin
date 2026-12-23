package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.AccountMediaErasure;
import com.chengyinhub.business.mapper.AccountMediaErasureMapper;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.service.AccountMediaStorage;
import com.chengyinhub.business.service.compliance.ComplianceFeatureSwitches;
import com.chengyinhub.business.service.support.FileAddressColumns;
import com.chengyinhub.business.service.support.FileAddresses;
import com.chengyinhub.common.config.RestoreDispatchGuard;
import com.chengyinhub.system.service.ISysConfigService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/**
 * 会员照片文件删除,删会员文件的唯一出口。分两半:
 * <ul>
 *   <li>排队,不碰对象存储:{@link #collect} 在注销事务里、清行之前,写入将被清掉的文件地址和本人上传过的文件;
 *       {@link #collectPostMedia} 写入到期的广场媒体,上传者通常还是正常会员;
 *       {@link #collectChatRevisionMedia} 写入群消息修改记录里到期(或发送者注销)的原文中的文件,归消息发送者。</li>
 *   <li>{@link #runOnce}:定时任务在事务外小批删除。开关默认关,关着时只报数。</li>
 * </ul>
 *
 * <p>删错无法撤回,所以一个文件要全部满足才会删:
 * <ol>
 *   <li>键是服务端随机命名的上传对象(upload/ + 32 位);</li>
 *   <li>对象元数据里由服务端写的会员号就是队列行的会员,或并入他的账号({@link JoinedAccounts},处理时现查);
 *       登记表有行的话,那一行也必须是其中之一。
 *       某列里写着这个地址不算证明,谁都能把别人的地址填进自己的资料。
 *       元数据没写会员号时,只认广场登记时验过的上传回执(upload_receipt_proven);写着别人的一律保留;</li>
 *   <li>{@link FileAddressColumns} 登记的每一列里都没有任何一行还在用它,不分是谁的行;</li>
 *   <li>先封口(登记表改成不可引用),隔 {@link #SEAL_MINUTES} 分钟再把 1~3 重查一遍。</li>
 * </ol>
 * 任何一条不满足就保留并记原因。广场帖文媒体何时到期由 CommunityPostServiceImpl.runMaintenance 决定,到期才交来;
 * 没到期的行(普通删帖 30 天、注销后 7 天、版权移除 30 天、法律保全)在这里就是「仍在使用」。没挂在帖上的广场媒体在注销时就排队并匿名化。
 *
 * <p>公示承诺注销冷静期后 15 个工作日内删完,所以排队后前 {@link #DAILY_RECHECK_DAYS} 天每晚复查一次,之后每
 * {@link #RECHECK_DAYS} 天一次;已注销账号的文件超过 {@link #OVERDUE_DAYS} 天还没有结论的每天告警一次。
 * 正常会员删了帖、照片还用作头像之类是常态,不计入告警;他日后注销时重新计时、马上重查。
 */
@Service
public class AccountMediaErasureService {
    private static final Logger log = LoggerFactory.getLogger(AccountMediaErasureService.class);

    public static final String SWITCH = "account.media.erasure.enabled";
    static final String QUEUE = "account_media_erasure";
    private static final String ASSETS = "app_media_asset";
    static final int BATCH = 50;
    static final int MAX_ATTEMPTS = 8;
    static final int SEAL_MINUTES = 15;
    private static final int LEASE_MINUTES = 30;
    private static final int RECHECK_DAYS = 30;
    private static final int DAILY_RECHECK_DAYS = 15;
    private static final int OVERDUE_DAYS = 14;
    /** 复查要扫很多张没有索引的表:统一排在夜里同一时刻,同一天的文件合在一轮里查。 */
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final LocalTime RECHECK_AT = LocalTime.of(3, 47);
    private static final int NO_PRIOR_ROW_ID = 0;
    private static final String NO_PRIOR_ROW = "NONE";

    static final String STILL_USED = "STILL_USED";
    static final String NOT_OWNER = "NOT_OWNER";
    static final String OWNER_UNKNOWN = "OWNER_UNKNOWN";
    static final String NOT_ERASABLE = "NOT_ERASABLE";
    static final String UNDER_REVIEW = "UNDER_REVIEW";
    static final String FILE_MISSING = "FILE_MISSING";
    /** 不会再查的保留原因;其余都算没有结论。 */
    private static final List<String> FINAL_REASONS = List.of(NOT_OWNER, OWNER_UNKNOWN, NOT_ERASABLE, FILE_MISSING);

    /**
     * 注销会删行或清空的、可能带本人照片的列。与 AccountDeregistrationMapper.anonymizeMember、AccountFootprintEraser
     * 对应;存量脚本 _deploy_deregister_footprint_cleanup_20261222.sql 用同一份。官方徽章图不在内,不是个人上传。
     */
    public static final List<Source> SOURCES = List.of(
            new Source("ums_member", "id", null, "avatar", "hero_bg", "case_pics", "wechat"),
            new Source("ums_member_profile_version", "member_id", null, "avatar_ref"),
            new Source("roam_stamp", "member_id", null, "pic_url"),
            new Source("roam_poi_reward_log", "member_id", null, "photo_url"),
            new Source("roam_share_snapshot", "member_id", null, "snapshot_json"),
            new Source("track_draft", "member_id", null, "raw_oss_url"),
            new Source("play_attempt_log", "member_id", null, "result_json"),
            new Source("play_note", "member_id", null, "content"),
            new Source("play_run_feedback", "member_id", null, "content"),
            new Source("player_object_card", "member_id", null, "source_url", "cutout_url", "model_url"),
            new Source("member_collectible", "member_id", null, "content"),
            new Source("content_draft", "owner_member_id", null, "payload_json"),
            new Source("photo_check_intent", "member_id", null, "image_reference", "context_json"),
            new Source("player_node_progress", "member_id", null, "pic_url"),
            new Source("topic_route_session", "member_id", null, "state_json"),
            new Source("topic_route_action", "session_id", "topic_route_session", "response_json"),
            new Source("orient_task_attempt", "member_id", null, "pic_url"),
            new Source("game_task_submission", "member_id", null, "evidence_json"),
            new Source("cms_registration_scan", "registration_id", "cms_registration", "question_answer", "feedback_text"),
            new Source("roam_hangout", "member_id", null, "cover_url"),
            new Source("ums_creative_square", "member_id", null, "route_preview_img"));

    /** via 非空:ownerColumn 指向 via.id,由 via.member_id 认人。 */
    public record Source(String table, String ownerColumn, String via, String... columns) {
    }

    @Autowired private AccountMediaErasureMapper mapper;
    @Autowired private AppMediaAssetMapper assets;
    @Autowired private AccountMediaStorage storage;
    @Autowired private ISysConfigService configService;
    @Autowired private AlarmService alarmService;
    @Autowired private JoinedAccounts joinedAccounts;
    @Autowired private PlatformTransactionManager transactionManager;
    private Supplier<Date> clock = Date::new;

    // ==================== 注销事务内:排队 ====================

    /** 必须在注销事务内、清任何一行之前调用;事务回滚则队列行一起消失。可重复调用,已保留或最终失败的文件重新查一遍。 */
    public void collect(Long memberId) {
        Map<String, Map<String, String>> live = liveColumns();
        if (!live.containsKey(QUEUE)) {
            log.warn("注销照片文件:当前库没有删除队列表,本次注销不排队,文件会留在对象存储 table={}", QUEUE);
            return;
        }
        Map<String, String> found = new LinkedHashMap<>();
        Map<Long, String> foundAssets = new LinkedHashMap<>();
        for (Source source : SOURCES) {
            Map<String, String> columns = live.get(source.table());
            if (columns == null || source.via() != null && !live.containsKey(source.via())) continue;
            for (String column : source.columns()) {
                if (!columns.containsKey(column)) continue;
                String name = source.table() + "." + column;
                for (String value : mapper.selectMemberValues(source.table(), column, source.ownerColumn(), source.via(), memberId)) {
                    FileAddresses.objectKeys(value).forEach(key -> found.putIfAbsent(key, name));
                    FileAddresses.assetIds(value).forEach(id -> foundAssets.putIfAbsent(id, name));
                }
            }
        }
        if (live.containsKey(ASSETS)) {
            for (Map.Entry<Long, String> asset : foundAssets.entrySet()) {
                assets.selectObjectKeysByIds(List.of(asset.getKey())).forEach(key -> found.putIfAbsent(key, asset.getValue()));
            }
            assets.selectUploadedKeys(memberId).forEach(key -> found.putIfAbsent(key, ASSETS + ".object_key"));
        }
        Date now = clock.get();
        found.forEach((key, source) -> mapper.enqueue(memberId, key, source, false, now));
        mapper.reopenKeptOrFailed(memberId, null, now);
    }

    /**
     * 把 community_post_media 行的文件写进队列,归属是行上的 owner_member_id。必须与匿名化这些行在同一事务里、并在它之前调用。
     * 返回 false = 没有队列表,调用方不得匿名化,否则地址永久丢失。
     *
     * @param media 每行要有 owner_member_id / object_key / derived_object_key / upload_receipt_hash
     */
    public boolean collectPostMedia(List<Map<String, Object>> media) {
        if (mapper.countQueueTable() == 0) {
            log.warn("待删照片文件:当前库没有删除队列表,广场媒体保持原样 rows={}", media.size());
            return false;
        }
        Date now = clock.get();
        for (Map<String, Object> row : media) {
            Long memberId = number(value(row, "owner_member_id"));
            for (String column : List.of("object_key", "derived_object_key")) {
                Object address = value(row, column);
                if (address == null) continue;
                // 回执签的是 object_key 这一个键(CommunityPostServiceImpl.registerMedia),证明不了另一个文件
                boolean proven = "object_key".equals(column) && value(row, "upload_receipt_hash") != null;
                for (String key : FileAddresses.objectKeys(address.toString())) {
                    mapper.enqueue(memberId, key, "community_post_media." + column, proven, now);
                    mapper.reopenKeptOrFailed(memberId, key, now);
                }
            }
        }
        return true;
    }

    /**
     * 把 im_message_revision 原文里的文件写进队列,归属是消息发送者(im_message.sender_id,不是改它或撤回它的人)。
     * 必须在清这些原文之前调用;调用方可以先提交队列行再清原文:清之前文件仍「在使用」,只会被保留、到点再查。
     * 返回 false = 没有队列表,调用方不得清原文,否则地址永久丢失。没有发送者的行不排队(证明不了归属)。
     *
     * @param rows 每行要有 sender_id / previous_content / previous_extra_json / new_content
     */
    public boolean collectChatRevisionMedia(List<Map<String, Object>> rows) {
        if (mapper.countQueueTable() == 0) {
            log.warn("待删照片文件:当前库没有删除队列表,消息修改记录原文保持原样 rows={}", rows.size());
            return false;
        }
        Date now = clock.get();
        for (Map<String, Object> row : rows) {
            long senderId = number(value(row, "sender_id"));
            if (senderId <= 0) continue;
            for (String column : List.of("previous_content", "previous_extra_json", "new_content")) {
                Object text = value(row, column);
                if (text == null) continue;
                for (String key : FileAddresses.objectKeys(text.toString())) {
                    mapper.enqueue(senderId, key, "im_message_revision." + column, false, now);
                    mapper.reopenKeptOrFailed(senderId, key, now);
                }
            }
        }
        return true;
    }

    // ==================== 定时任务:删除 ====================

    /** 一轮。返回本轮真正删除的文件数。 */
    public int runOnce() {
        if (RestoreDispatchGuard.isRestoreMode()) {
            log.warn("待删照片文件:恢复模式,本轮不处理");
            return 0;
        }
        Map<String, Map<String, String>> live = liveColumns();
        if (!live.containsKey(QUEUE) || !live.containsKey(ASSETS)) {
            log.warn("待删照片文件:当前库缺少队列表或媒体登记表,本轮跳过");
            return 0;
        }
        if (!enabled()) {
            report(false, 0);
            return 0;
        }
        Set<String> unclassified = unclassified(live);
        if (!unclassified.isEmpty()) {
            // 不知道的列里可能正存着别人在用的地址:宁可整轮不删
            alarmService.alarm("照片文件删除已暂停", "有未登记的疑似文件地址列,请登记到 file-address-columns.txt:"
                    + String.join(",", unclassified));
            report(true, 0);
            return 0;
        }
        int abandoned = mapper.failAbandoned(MAX_ATTEMPTS, clock.get());
        if (abandoned > 0) {
            alarmService.alarm("照片文件删除最终失败", "count=" + abandoned + " cause=ABANDONED");
        }
        int erased = processBatch(live);
        report(true, erased);
        return erased;
    }

    private int processBatch(Map<String, Map<String, String>> live) {
        String token = UUID.randomUUID().toString().replace("-", "");
        List<Candidate> ready = new ArrayList<>();
        for (Long id : mapper.selectDueIds(clock.get(), BATCH)) {
            Date now = clock.get();
            if (mapper.claim(id, token, minutes(now, LEASE_MINUTES), now) != 1) continue;
            AccountMediaErasure job = mapper.selectClaimed(id, token);
            if (job == null) continue;
            try {
                Candidate candidate = proveOwnership(job, token);
                if (candidate != null) ready.add(candidate);
            } catch (RuntimeException failure) {
                fail(job, token, failure);
            }
        }
        if (ready.isEmpty()) return 0;
        Set<Long> used;
        try {
            // 归属先查完再统一扫一遍使用处,扫完马上删,中间不夹网络等待
            used = usedElsewhere(ready, live);
        } catch (RuntimeException failure) {
            ready.forEach(candidate -> fail(candidate.job, token, failure));
            return 0;
        }
        int erased = 0;
        for (Candidate candidate : ready) {
            try {
                if (used.contains(candidate.job.getId())) {
                    keep(candidate.job, candidate.asset, token, STILL_USED);
                } else if (!candidate.sealed()) {
                    seal(candidate, token);
                } else if (erase(candidate, token)) {
                    erased++;
                }
            } catch (RuntimeException failure) {
                fail(candidate.job, token, failure);
            }
        }
        return erased;
    }

    /** 返回 null = 已有结论(保留或已收尾),不用再查使用处。 */
    private Candidate proveOwnership(AccountMediaErasure job, String token) {
        String key = job.getObjectKey();
        if (!FileAddresses.isErasable(key)) return keep(job, null, token, NOT_ERASABLE);
        Set<Long> owners = new HashSet<>(joinedAccounts.into(job.getMemberId()).ids());
        owners.add(job.getMemberId());
        Map<String, Object> asset = assets.selectByObjectKey(key);
        if (asset != null && !("APP".equals(value(asset, "ownerType")) && "OSS".equals(value(asset, "storageType"))
                && owners.contains(uploader(asset)))) {
            return keep(job, asset, token, NOT_OWNER);
        }
        AccountMediaStorage.Owner owner = storage.ownerOf(key);
        if (!owner.exists()) {
            // 封口意味着上一轮亲眼确认过它存在且归本人:现在没了 = 上次删成功但没来得及记
            if (job.getAssetPriorState() != null) {
                finish(job, asset, token);
                return null;
            }
            return keep(job, asset, token, FILE_MISSING);
        }
        if (owner.memberId() == null || owner.memberId().isEmpty()) {
            if (!job.isUploadReceiptProven()) return keep(job, asset, token, OWNER_UNKNOWN);
        } else if (owners.stream().noneMatch(id -> String.valueOf(id).equals(owner.memberId()))) {
            return keep(job, asset, token, NOT_OWNER);
        }
        if (asset != null && !"APPROVED".equals(value(asset, "reviewState")) && !"UNAVAILABLE".equals(value(asset, "reviewState"))) {
            return keep(job, asset, token, UNDER_REVIEW); // 待审或违规留证
        }
        return new Candidate(job, asset);
    }

    /** 登记表改成不可引用,之后没有人能再把这个文件挂到自己的内容上;到点复查仍没人用才删。 */
    private void seal(Candidate candidate, String token) {
        AccountMediaErasure job = candidate.job;
        inTransaction(() -> {
            Date now = clock.get();
            String prior = candidate.asset == null ? NO_PRIOR_ROW : String.valueOf(value(candidate.asset, "reviewState"));
            requireOwned(mapper.seal(job.getId(), token, prior, minutes(now, SEAL_MINUTES), now));
            requireOwned(candidate.asset == null
                    ? assets.insertSealed(job.getMemberId(), job.getObjectKey(), mediaType(job.getObjectKey()))
                    : assets.sealForErasure(number(value(candidate.asset, "id")), uploader(candidate.asset)));
        });
    }

    private boolean erase(Candidate candidate, String token) {
        AccountMediaErasure job = candidate.job;
        Date now = clock.get();
        if (!enabled()) {
            // 中途关了开关:剩下的立刻停,保持封口状态等下一次打开
            mapper.postpone(job.getId(), token, "SEALED", null, now, now);
            return false;
        }
        if (mapper.renew(job.getId(), token, minutes(now, LEASE_MINUTES), now) != 1) return false;
        storage.delete(job.getObjectKey());
        finish(job, candidate.asset, token);
        return true;
    }

    private void finish(AccountMediaErasure job, Map<String, Object> asset, String token) {
        inTransaction(() -> {
            requireOwned(mapper.done(job.getId(), token, clock.get()));
            if (asset != null) assets.anonymizeErased(number(value(asset, "id")), uploader(asset));
        });
    }

    /** 保留。之前封过口的要还原,让仍在用它的内容继续显示。可能会变的原因过一阵自动再查。 */
    private Candidate keep(AccountMediaErasure job, Map<String, Object> asset, String token, String reason) {
        inTransaction(() -> {
            Date now = clock.get();
            Date recheck = STILL_USED.equals(reason) || UNDER_REVIEW.equals(reason) ? nextCheck(job.getCreateTime(), now) : null;
            requireOwned(mapper.keep(job.getId(), token, reason, recheck, now));
            String prior = job.getAssetPriorState();
            if (prior == null || asset == null) return;
            long assetId = number(value(asset, "id"));
            if (NO_PRIOR_ROW.equals(prior)) {
                assets.deleteSealed(assetId, uploader(asset));
            } else {
                assets.unseal(assetId, uploader(asset), prior);
            }
        });
        return null;
    }

    static Date nextCheck(Date queuedAt, Date now) {
        if (!now.before(minutes(queuedAt, DAILY_RECHECK_DAYS * 24 * 60))) return minutes(now, RECHECK_DAYS * 24 * 60);
        return Date.from(now.toInstant().atZone(ZONE).toLocalDate().plusDays(1).atTime(RECHECK_AT).atZone(ZONE).toInstant());
    }

    private void fail(AccountMediaErasure job, String token, RuntimeException failure) {
        String cause = failure.getClass().getSimpleName();
        int attempts = job.getAttemptCount() == null ? 1 : job.getAttemptCount();
        boolean last = attempts >= MAX_ATTEMPTS;
        Date now = clock.get();
        try {
            int delay = SEAL_MINUTES << Math.min(attempts - 1, 7); // 15 分钟起,每次翻倍
            int changed = mapper.postpone(job.getId(), token, last ? "FAILED" : "RETRY", cause, last ? null : minutes(now, delay), now);
            log.warn("照片文件删除失败 queueId={} attempt={} exceptionType={}", job.getId(), attempts, cause);
            if (last && changed == 1) {
                alarmService.alarm("照片文件删除最终失败", "queueId=" + job.getId() + " attempts=" + attempts + " cause=" + cause);
            }
        } catch (RuntimeException unsaved) {
            // 状态没存上:租约到期后会被重新接手
            log.error("照片文件删除失败状态未保存 queueId={} exceptionType={}", job.getId(), unsaved.getClass().getSimpleName());
        }
    }

    // ==================== 使用处检查 ====================

    /** 在清单登记的每一列里找这一批文件,返回仍被提到的队列 id。任何一张表查不动就整批不删。 */
    private Set<Long> usedElsewhere(List<Candidate> batch, Map<String, Map<String, String>> live) {
        Set<String> needles = new LinkedHashSet<>();
        Set<String> idNeedles = new LinkedHashSet<>();
        for (Candidate candidate : batch) {
            needles.add(candidate.fingerprint);
            if (candidate.assetId != NO_PRIOR_ROW_ID) {
                needles.add("media-asset:" + candidate.assetId);
                idNeedles.add(String.valueOf(candidate.assetId));
            }
        }
        Set<Long> used = new HashSet<>();
        for (Map.Entry<String, List<String>> entry : FileAddressColumns.searched().entrySet()) {
            String table = entry.getKey();
            Map<String, String> existing = live.getOrDefault(table, Map.of());
            List<String> columns = new ArrayList<>();
            List<String> idColumns = new ArrayList<>();
            for (String column : entry.getValue()) {
                if (!existing.containsKey(column)) continue;
                columns.add(column);
                if (!idNeedles.isEmpty() && FileAddressColumns.storesAssetId(table, column)) idColumns.add(column);
            }
            if (columns.isEmpty()) continue;
            for (Map<String, Object> row : mapper.selectMentions(table, columns, needles, idColumns, idNeedles)) {
                if (row == null) continue;
                row.forEach((column, raw) -> {
                    if (raw == null) return;
                    String value = raw instanceof byte[] ? new String((byte[]) raw, StandardCharsets.UTF_8) : raw.toString();
                    boolean plainId = FileAddressColumns.storesAssetId(table, column.toLowerCase(Locale.ROOT));
                    for (Candidate candidate : batch) {
                        if (candidate.mentionedIn(value, plainId)) used.add(candidate.job.getId());
                    }
                });
            }
        }
        return used;
    }

    private static final class Candidate {
        private final AccountMediaErasure job;
        private final Map<String, Object> asset;
        private final long assetId;
        private final String fingerprint;
        private final Pattern plainId;

        private Candidate(AccountMediaErasure job, Map<String, Object> asset) {
            this.job = job;
            this.asset = asset;
            this.assetId = asset == null ? NO_PRIOR_ROW_ID : number(value(asset, "id"));
            this.fingerprint = FileAddresses.fingerprint(job.getObjectKey());
            this.plainId = Pattern.compile("(?<![0-9])" + assetId + "(?![0-9])");
        }

        /** 封口后登记表被改回可引用(或那一行没了)就不算封着,要重新封、重新等。 */
        private boolean sealed() {
            return job.getAssetPriorState() != null && asset != null && "UNAVAILABLE".equals(value(asset, "reviewState"));
        }

        private boolean mentionedIn(String value, boolean plainIdColumn) {
            return value.toLowerCase(Locale.ROOT).contains(fingerprint)
                    || assetId != NO_PRIOR_ROW_ID && (FileAddresses.assetIds(value).contains(assetId)
                    || plainIdColumn && plainId.matcher(value).find());
        }
    }

    // ==================== 小工具 ====================

    /** 表 → 列 → 类型(全小写)。 */
    private Map<String, Map<String, String>> liveColumns() {
        Map<String, Map<String, String>> live = new TreeMap<>();
        for (Map<String, Object> row : mapper.selectLiveColumns()) {
            live.computeIfAbsent(text(row, "table_name"), key -> new TreeMap<>())
                    .put(text(row, "column_name"), text(row, "data_type") + ":" + number(value(row, "max_length")));
        }
        return live;
    }

    private static Set<String> unclassified(Map<String, Map<String, String>> live) {
        Set<String> unknown = new TreeSet<>();
        live.forEach((table, columns) -> {
            if (FileAddressColumns.isBackupTable(table)) return;
            columns.forEach((column, type) -> {
                int split = type.lastIndexOf(':');
                if (FileAddressColumns.looksLikeFileAddress(column, type.substring(0, split), Long.parseLong(type.substring(split + 1)))
                        && !FileAddressColumns.isClassified(table, column)) {
                    unknown.add(table + "." + column);
                }
            });
        });
        return unknown;
    }

    private boolean enabled() {
        try {
            return ComplianceFeatureSwitches.flagOn(configService.selectConfigByKey(SWITCH));
        } catch (RuntimeException unreadable) {
            return false; // 读不到开关按关处理
        }
    }

    private void report(boolean on, int erased) {
        long waiting = 0;
        long done = 0;
        long failed = 0;
        Map<String, Long> kept = new TreeMap<>();
        for (Map<String, Object> row : mapper.countByState()) {
            long total = number(value(row, "total"));
            switch (String.valueOf(value(row, "state"))) {
                case "DONE" -> done += total;
                case "FAILED" -> failed += total;
                case "KEPT" -> kept.merge(String.valueOf(value(row, "reason")), total, Long::sum);
                default -> waiting += total;
            }
        }
        Date now = clock.get();
        // 只数已注销账号的:正常会员的照片仍在别处使用是常态
        long overdue = mapper.countOverdue(minutes(now, -OVERDUE_DAYS * 24 * 60), FINAL_REASONS);
        log.info("待删照片文件 开关={} 本轮删除={} 等待={} 已删除={} 保留={} 失败={} 已注销账号超过{}天未了结={}",
                on ? "开" : "关", erased, waiting, done, kept, failed, OVERDUE_DAYS, overdue);
        if (on && overdue > 0) {
            alarmService.alarmOncePerDay("account.media.erasure.overdue", now.toInstant().atZone(ZONE).toLocalDate(),
                    "注销照片文件超过" + OVERDUE_DAYS + "天未了结", "count=" + overdue);
        }
    }

    private void inTransaction(Runnable work) {
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> work.run());
    }

    private static void requireOwned(int changed) {
        if (changed != 1) throw new IllegalStateException("处理权已变化");
    }

    private static String mediaType(String key) {
        if (key.matches(".*\\.(mp3|m4a|aac|wav)")) return "AUDIO";
        if (key.endsWith(".mp4")) return "VIDEO";
        return key.endsWith(".glb") ? "MODEL3D" : "IMAGE";
    }

    private static Date minutes(Date from, long minutes) {
        return new Date(from.getTime() + minutes * 60_000L);
    }

    /** 列别名的大小写随数据库而变。 */
    private static Object value(Map<String, Object> row, String name) {
        for (Map.Entry<String, Object> column : row.entrySet()) {
            if (name.equalsIgnoreCase(column.getKey())) return column.getValue();
        }
        return null;
    }

    private static String text(Map<String, Object> row, String name) {
        return String.valueOf(value(row, name)).toLowerCase(Locale.ROOT);
    }

    /** 登记表行上的会员号;可能是并入队列行会员的停用账号。 */
    private static Long uploader(Map<String, Object> asset) {
        return number(value(asset, "memberId"));
    }

    private static long number(Object value) {
        return value instanceof Number ? ((Number) value).longValue() : 0L;
    }
}
