package com.chengyinhub.business.service.album;

import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.domain.MeetupAlbumPhoto;
import com.chengyinhub.business.domain.MeetupAlbumShare;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.MeetupAlbumMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Date;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 活动相册业务(合同:docs/api/meetup-album.md)。
 *
 * <p>隐私不变量,改动前先看测试 MeetupAlbumServiceTest / MeetupAlbumMySqlIT:
 * <ul>
 *   <li>只有 ALBUM_PARTICIPANT 与主办方能看;场次不存在与不是参与者回同一个错误;</li>
 *   <li>任何回包、照片状态和日志都不带下架请求人;</li>
 *   <li>原文件链接只发给拍摄者本人;别人只拿缩小版;</li>
 *   <li>双向拉黑的两个人彼此看不到对方的照片。</li>
 * </ul>
 */
@Service
public class MeetupAlbumService {
    public static final int UPLOAD_LIMIT = 100;
    public static final int TAKEDOWN_LIMIT = 5;
    public static final int APPEAL_MAX = 500;
    public static final int REASON_MAX = 200;
    public static final int DEFAULT_SHARE_HOURS = 168;
    public static final int MAX_SHARE_HOURS = 720;

    public enum Access { NONE, PARTICIPANT, HOST }

    private static final SecureRandom RANDOM = new SecureRandom();

    private final MeetupAlbumMapper mapper;
    private final ImBlockMapper blockMapper;
    private final BusinessAuditEventMapper auditMapper;
    private final MeetupAlbumFiles files;
    private final MeetupAlbumFilePurger purger;

    public MeetupAlbumService(MeetupAlbumMapper mapper, ImBlockMapper blockMapper, BusinessAuditEventMapper auditMapper,
                              MeetupAlbumFiles files, MeetupAlbumFilePurger purger) {
        this.mapper = mapper;
        this.blockMapper = blockMapper;
        this.auditMapper = auditMapper;
        this.files = files;
        this.purger = purger;
    }

    public Access access(Long memberId, Long activityId) {
        if (memberId == null || memberId <= 0 || activityId == null || activityId <= 0) return Access.NONE;
        Long host = mapper.selectActivityHost(activityId);
        if (host == null) return Access.NONE;
        if (host.equals(memberId)) return Access.HOST;
        return mapper.isParticipant(activityId, memberId) ? Access.PARTICIPANT : Access.NONE;
    }

    private Access requireAccess(Long memberId, Long activityId) {
        Access access = access(memberId, activityId);
        if (access == Access.NONE) throw MeetupAlbumException.notAllowed();
        return access;
    }

    private boolean blocked(Long a, Long b) {
        return a != null && b != null && !a.equals(b) && blockMapper.existsBetween(a, b) > 0;
    }

    // ── 列表 ──────────────────────────────────────────────────────────

    public Map<String, Object> list(Long viewerId, Long activityId, int pageNum, int pageSize) {
        Access access = requireAccess(viewerId, activityId);
        int[] page = page(pageNum, pageSize);
        List<MeetupAlbumPhoto> rows = mapper.selectAlbumPage(activityId, viewerId, page[2], page[1] + 1);
        boolean hasMore = rows.size() > page[1];
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 0; i < Math.min(rows.size(), page[1]); i++) {
            out.add(photoView(rows.get(i), viewerId, access));
        }
        return pageResult(out, page, hasMore);
    }

    /** 单张照片的 App 视图(上传回包用);与列表同一组可见性规则。 */
    Map<String, Object> photoView(MeetupAlbumPhoto p, Long viewerId, Access access) {
        boolean mine = viewerId.equals(p.getPhotographerMemberId());
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("photoId", String.valueOf(p.getId()));
        v.put("activityId", String.valueOf(p.getActivityId()));
        Map<String, Object> photographer = new LinkedHashMap<>();
        photographer.put("memberId", String.valueOf(p.getPhotographerMemberId()));
        photographer.put("nickname", p.getPhotographerNickname() == null ? "" : p.getPhotographerNickname());
        photographer.put("avatar", p.getPhotographerAvatar() == null ? "" : p.getPhotographerAvatar());
        v.put("photographer", photographer);
        if (p.getNodeId() != null) {
            Map<String, Object> stop = new LinkedHashMap<>();
            stop.put("nodeId", String.valueOf(p.getNodeId()));
            stop.put("name", p.getNodeName() == null ? "" : p.getNodeName());
            v.put("stop", stop);
        } else {
            v.put("stop", null);
        }
        v.put("width", p.getWidth());
        v.put("height", p.getHeight());
        v.put("createTime", p.getCreateTime() == null ? null : p.getCreateTime().getTime());
        v.put("state", p.getState());
        v.put("mine", mine);
        v.put("previewUrl", files.previewUrl(p.getObjectKey()));
        if (mine) v.put("originalUrl", files.originalUrl(p.getObjectKey()));
        v.put("urlExpiresAt", System.currentTimeMillis() + MeetupAlbumFiles.URL_TTL_SECONDS * 1000L);
        v.put("canDelete", mine || access == Access.HOST);
        v.put("canRequestTakedown", !mine && "VISIBLE".equals(p.getState()) && !Boolean.TRUE.equals(p.getAskedByViewer()));
        return v;
    }

    // ── 上传 ──────────────────────────────────────────────────────────

    /** 上传前置:能否往这个相册传、站点是否属于本场路线、是否超过每人上限。通过才去做图片处理与内容检查。 */
    public Access checkUpload(Long memberId, Long activityId, Long nodeId) {
        Access access = requireAccess(memberId, activityId);
        if (nodeId != null && !mapper.nodeOnActivityRoute(activityId, nodeId)) {
            throw new MeetupAlbumException(400, "STOP_INVALID", "这一站不在本场路线上");
        }
        if (mapper.countPhotosByPhotographer(activityId, memberId) >= UPLOAD_LIMIT) {
            throw new MeetupAlbumException(429, "UPLOAD_LIMIT", "本场相册你已上传 " + UPLOAD_LIMIT + " 张");
        }
        return access;
    }

    /** 文件已清洗、已过内容检查、已存好之后落库。抛异常时调用方负责删掉刚存的对象。 */
    @Transactional
    public Map<String, Object> createPhoto(Long memberId, Long activityId, Long nodeId, String objectKey,
                                           String contentType, int byteSize, int width, int height) {
        // 两次同时上传:先锁场次行再计数,第二次要等第一次提交后才数,不会都看到 99 张而一起超限。
        if (activityId == null || mapper.lockActivityForUpdate(activityId) == null) throw MeetupAlbumException.notAllowed();
        Access access = checkUpload(memberId, activityId, nodeId);
        MeetupAlbumPhoto photo = new MeetupAlbumPhoto();
        photo.setActivityId(activityId);
        photo.setPhotographerMemberId(memberId);
        photo.setNodeId(nodeId);
        photo.setObjectKey(objectKey);
        photo.setContentType(contentType);
        photo.setByteSize(byteSize);
        photo.setWidth(width);
        photo.setHeight(height);
        photo.setCreateTime(new Date());
        if (mapper.insertPhoto(photo) != 1 || photo.getId() == null) {
            throw new IllegalStateException("相册照片未保存");
        }
        purger.drainAfterCommit();
        MeetupAlbumPhoto stored = mapper.selectPhotoView(photo.getId(), memberId);
        return photoView(stored == null ? photo : stored, memberId, access);
    }

    // ── 删除 ──────────────────────────────────────────────────────────

    @Transactional
    public Map<String, Object> delete(Long memberId, Long photoId) {
        MeetupAlbumPhoto photo = lockVisiblePhoto(memberId, photoId);
        boolean mine = memberId.equals(photo.getPhotographerMemberId());
        Access access = access(memberId, photo.getActivityId());
        if (!mine && access != Access.HOST) {
            throw new MeetupAlbumException(403, "DELETE_NOT_ALLOWED", "只有拍摄者和主办方可以删除");
        }
        removePhoto(photo, new Date());
        purger.drainAfterCommit();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("photoId", String.valueOf(photoId));
        out.put("deleted", true);
        return out;
    }

    private void removePhoto(MeetupAlbumPhoto photo, Date now) {
        mapper.enqueuePurge(photo.getObjectKey(), now);
        mapper.deleteTakedownsOfPhoto(photo.getId());
        mapper.deleteAppealOfPhoto(photo.getId());
        if (mapper.deletePhoto(photo.getId()) != 1) throw new IllegalStateException("相册照片未删除");
    }

    /**
     * 锁住照片并确认「这个人看得到它」:相册有权限、没有互相拉黑、照片可见或是本人的。
     * 任一不满足都回 PHOTO_NOT_FOUND,不区分原因。
     */
    private MeetupAlbumPhoto lockVisiblePhoto(Long memberId, Long photoId) {
        if (photoId == null || photoId <= 0) throw MeetupAlbumException.photoNotFound();
        MeetupAlbumPhoto photo = mapper.selectPhotoForUpdate(photoId);
        if (photo == null) throw MeetupAlbumException.photoNotFound();
        boolean mine = memberId.equals(photo.getPhotographerMemberId());
        if (!mine && (access(memberId, photo.getActivityId()) == Access.NONE
                || blocked(memberId, photo.getPhotographerMemberId())
                || !"VISIBLE".equals(photo.getState()))) {
            throw MeetupAlbumException.photoNotFound();
        }
        // 拍摄者本人(哪怕后来退款)总能删自己的照片;看别人的内容仍由 list 的权限拦。
        return photo;
    }

    // ── 下架请求 ──────────────────────────────────────────────────────

    /**
     * 任一参与者(或主办方)请求下架:请求一落库照片即对所有人隐藏,直到客服裁决。
     * 回包恒为 accepted,不说明是否由本次请求隐藏;不写任何带请求人的日志。
     */
    @Transactional
    public Map<String, Object> takedown(Long memberId, Long photoId) {
        if (photoId == null || photoId <= 0) throw MeetupAlbumException.photoNotFound();
        MeetupAlbumPhoto photo = mapper.selectPhotoForUpdate(photoId);
        if (photo == null) throw MeetupAlbumException.photoNotFound();
        if (memberId.equals(photo.getPhotographerMemberId())) {
            throw new MeetupAlbumException(400, "OWN_PHOTO", "自己的照片请直接删除");
        }
        if (access(memberId, photo.getActivityId()) == Access.NONE || blocked(memberId, photo.getPhotographerMemberId())) {
            throw MeetupAlbumException.photoNotFound();
        }
        boolean alreadyAsked = mapper.hasTakedown(photoId, memberId);
        if (!alreadyAsked) {
            // 同时到达的两个请求:另一人的请求先拿到行锁并隐藏了照片,本请求照样记一次(客服能看到两个人都提了)。
            if (!"VISIBLE".equals(photo.getState()) && !"PENDING".equals(photo.getReviewStatus())) {
                throw MeetupAlbumException.photoNotFound();
            }
            mapper.ensureQuota(memberId, photo.getActivityId());
            if (mapper.consumeQuota(memberId, photo.getActivityId(), TAKEDOWN_LIMIT) != 1) {
                throw new MeetupAlbumException(429, "TAKEDOWN_LIMIT", "本场你已提交 " + TAKEDOWN_LIMIT + " 次下架请求");
            }
            mapper.insertTakedown(photoId, photo.getActivityId(), memberId, new Date());
            if ("VISIBLE".equals(photo.getState())) {
                mapper.hidePhoto(photoId, new Date());
            }
        }
        // 已请求过同一张:计一次、不扣额度;客服恢复过的,同一人再请求不会再次隐藏。
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("photoId", String.valueOf(photoId));
        out.put("accepted", true);
        return out;
    }

    // ── 申诉与我的被隐藏照片 ─────────────────────────────────────────

    @Transactional
    public Map<String, Object> appeal(Long memberId, Long photoId, String text) {
        String body = text == null ? "" : text.trim();
        if (body.isEmpty() || body.codePointCount(0, body.length()) > APPEAL_MAX) {
            throw MeetupAlbumException.param("申诉内容需为 1 到 " + APPEAL_MAX + " 个字");
        }
        if (photoId == null || photoId <= 0) throw MeetupAlbumException.photoNotFound();
        MeetupAlbumPhoto photo = mapper.selectPhotoForUpdate(photoId);
        if (photo == null || !memberId.equals(photo.getPhotographerMemberId()) || !"HIDDEN".equals(photo.getState())) {
            throw new MeetupAlbumException(409, "APPEAL_NOT_ALLOWED", "只有被隐藏的自己的照片可以申诉");
        }
        Date now = new Date();
        if (mapper.insertAppeal(photoId, memberId, body, now) != 1) {
            throw new MeetupAlbumException(409, "APPEAL_EXISTS", "这张照片已经申诉过");
        }
        Map<String, Object> appeal = new LinkedHashMap<>();
        appeal.put("text", body);
        appeal.put("createTime", now.getTime());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("photoId", String.valueOf(photoId));
        out.put("appeal", appeal);
        return out;
    }

    public Map<String, Object> mine(Long memberId, int pageNum, int pageSize) {
        int[] page = page(pageNum, pageSize);
        List<MeetupAlbumPhoto> rows = mapper.selectMinePage(memberId, page[2], page[1] + 1);
        boolean hasMore = rows.size() > page[1];
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 0; i < Math.min(rows.size(), page[1]); i++) {
            MeetupAlbumPhoto p = rows.get(i);
            Map<String, Object> v = new LinkedHashMap<>();
            v.put("photoId", String.valueOf(p.getId()));
            v.put("activityId", String.valueOf(p.getActivityId()));
            v.put("state", p.getState());
            v.put("hiddenAt", p.getHiddenAt() == null ? null : p.getHiddenAt().getTime());
            Map<String, Object> review = new LinkedHashMap<>();
            String status = "NONE".equals(p.getReviewStatus()) ? "PENDING" : p.getReviewStatus();
            review.put("status", status);
            review.put("reason", "PENDING".equals(status) ? null : p.getReviewReason());
            review.put("decidedAt", "PENDING".equals(status) || p.getReviewedAt() == null ? null : p.getReviewedAt().getTime());
            v.put("review", review);
            if (p.getAppealText() != null) {
                Map<String, Object> appeal = new LinkedHashMap<>();
                appeal.put("text", p.getAppealText());
                appeal.put("createTime", p.getAppealTime() == null ? null : p.getAppealTime().getTime());
                v.put("appeal", appeal);
            } else {
                v.put("appeal", null);
            }
            v.put("canAppeal", "HIDDEN".equals(p.getState()) && p.getAppealText() == null);
            v.put("previewUrl", files.previewUrl(p.getObjectKey()));
            v.put("urlExpiresAt", System.currentTimeMillis() + MeetupAlbumFiles.URL_TTL_SECONDS * 1000L);
            out.add(v);
        }
        return pageResult(out, page, hasMore);
    }

    // ── 分享链接 ──────────────────────────────────────────────────────

    @Transactional
    public Map<String, Object> createShare(Long memberId, Long activityId, Integer expiresInHours) {
        if (access(memberId, activityId) != Access.HOST) {
            throw new MeetupAlbumException(403, "SHARE_NOT_ALLOWED", "只有主办方可以创建分享链接");
        }
        int hours = expiresInHours == null ? DEFAULT_SHARE_HOURS : expiresInHours;
        if (hours < 1 || hours > MAX_SHARE_HOURS) throw MeetupAlbumException.param("有效期需为 1 到 " + MAX_SHARE_HOURS + " 小时");
        byte[] raw = new byte[32];
        RANDOM.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        MeetupAlbumShare share = new MeetupAlbumShare();
        share.setActivityId(activityId);
        share.setTokenSha256(sha256(token));
        share.setCreatedByMemberId(memberId);
        share.setExpiresAt(new Date(System.currentTimeMillis() + hours * 3600_000L));
        if (mapper.insertShare(share) != 1 || share.getId() == null) throw new IllegalStateException("分享链接未保存");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("shareId", String.valueOf(share.getId()));
        out.put("token", token);
        out.put("expiresAt", share.getExpiresAt().getTime());
        return out;
    }

    @Transactional
    public Map<String, Object> revokeShare(Long memberId, Long shareId) {
        MeetupAlbumShare share = shareId == null ? null : mapper.selectShareById(shareId);
        if (share == null || access(memberId, share.getActivityId()) != Access.HOST) {
            throw new MeetupAlbumException(403, "SHARE_NOT_ALLOWED", "只有主办方可以撤回分享链接");
        }
        mapper.revokeShare(shareId, new Date());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("shareId", String.valueOf(shareId));
        out.put("revoked", true);
        return out;
    }

    /** 打不开的所有原因(未知、过期、撤回、不是参与者)回同一个错误,不带任何数据。 */
    public Map<String, Object> openShare(Long memberId, String token) {
        MeetupAlbumException unavailable = new MeetupAlbumException(403, "SHARE_UNAVAILABLE", "无法打开这个相册");
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) throw unavailable;
        MeetupAlbumShare share = mapper.selectShareByTokenHash(sha256(token));
        if (share == null || share.getRevokedAt() != null || share.getExpiresAt() == null
                || !share.getExpiresAt().after(new Date())
                || access(memberId, share.getActivityId()) == Access.NONE) {
            throw unavailable;
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("activityId", String.valueOf(share.getActivityId()));
        return out;
    }

    // ── 客服 ──────────────────────────────────────────────────────────

    public List<MeetupAlbumPhoto> supportQueue(boolean decided, int offset, int limit) {
        return mapper.selectTakedownQueue(decided, Math.max(0, offset), Math.max(1, Math.min(limit, 100)));
    }

    public long supportQueueCount(boolean decided) {
        return mapper.countTakedownQueue(decided);
    }

    public Map<String, Object> supportPhoto(Long photoId) {
        MeetupAlbumPhoto p = photoId == null ? null : mapper.selectSupportPhoto(photoId);
        if (p == null) throw MeetupAlbumException.photoNotFound();
        Map<String, Object> v = supportRow(p);
        v.put("requests", mapper.selectTakedownRequests(photoId));
        v.put("previewUrl", files.previewUrl(p.getObjectKey()));
        v.put("originalUrl", files.originalUrl(p.getObjectKey()));
        v.put("urlExpiresAt", System.currentTimeMillis() + MeetupAlbumFiles.URL_TTL_SECONDS * 1000L);
        return v;
    }

    public static Map<String, Object> supportRow(MeetupAlbumPhoto p) {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("photoId", String.valueOf(p.getId()));
        v.put("activityId", String.valueOf(p.getActivityId()));
        v.put("activityTitle", p.getActivityTitle());
        v.put("photographerMemberId", String.valueOf(p.getPhotographerMemberId()));
        v.put("state", p.getState());
        v.put("hiddenAt", p.getHiddenAt() == null ? null : p.getHiddenAt().getTime());
        v.put("requestCount", p.getRequestCount() == null ? 0 : p.getRequestCount());
        v.put("supportDecision", "PENDING".equals(p.getReviewStatus()) || "NONE".equals(p.getReviewStatus()) ? null : p.getReviewStatus());
        v.put("supportReason", p.getReviewReason());
        v.put("decidedAt", p.getReviewedAt() == null ? null : p.getReviewedAt().getTime());
        v.put("appealText", p.getAppealText());
        v.put("appealTime", p.getAppealTime() == null ? null : p.getAppealTime().getTime());
        return v;
    }

    /** 只有客服能裁决;主办方没有任何恢复入口。每次裁决写 business_audit_event(不含请求人)。 */
    @Transactional
    public Map<String, Object> decide(Long photoId, String decision, String reason, Long operatorUserId, String operatorName) {
        String why = reason == null ? "" : reason.trim();
        if (why.isEmpty() || why.codePointCount(0, why.length()) > REASON_MAX) {
            throw MeetupAlbumException.param("理由需为 1 到 " + REASON_MAX + " 个字");
        }
        boolean restore;
        if ("RESTORE".equals(decision)) restore = true;
        else if ("KEEP_HIDDEN".equals(decision)) restore = false;
        else throw MeetupAlbumException.param("decision 只能是 KEEP_HIDDEN 或 RESTORE");
        MeetupAlbumPhoto photo = photoId == null ? null : mapper.selectPhotoForUpdate(photoId);
        if (photo == null) throw MeetupAlbumException.photoNotFound();
        if (!"HIDDEN".equals(photo.getState())) {
            throw new MeetupAlbumException(409, "PHOTO_NOT_HIDDEN", "照片当前不是隐藏状态");
        }
        String state = restore ? "VISIBLE" : "HIDDEN";
        String status = restore ? "RESTORED" : "KEPT_HIDDEN";
        Date now = new Date();
        if (mapper.decidePhoto(photoId, state, status, why, operatorName, now) != 1) {
            throw new MeetupAlbumException(409, "PHOTO_NOT_HIDDEN", "照片当前不是隐藏状态");
        }
        BusinessAuditEvent audit = new BusinessAuditEvent();
        audit.setDomainType("MEETUP_ALBUM");
        audit.setDomainId(photo.getActivityId());
        audit.setOwnerMemberId(photo.getPhotographerMemberId());
        audit.setActorType(BusinessAuditEvent.ACTOR_TYPE_SYS_USER);
        audit.setActorMemberId(operatorUserId);
        audit.setActorRoleCode("SYS_USER");
        audit.setAction(restore ? "ALBUM_PHOTO_RESTORE" : "ALBUM_PHOTO_KEEP_HIDDEN");
        audit.setTargetType("MEETUP_ALBUM_PHOTO");
        audit.setTargetId(photoId);
        audit.setBeforeJson("{\"state\":\"HIDDEN\",\"reviewStatus\":\"" + photo.getReviewStatus() + "\"}");
        audit.setAfterJson("{\"state\":\"" + state + "\",\"reviewStatus\":\"" + status + "\"}");
        audit.setReason(why);
        audit.setRequestId("meetup-album-decision:" + photoId + ":" + UUID.randomUUID());
        audit.setCreateTime(now);
        if (auditMapper.insertBusinessAuditEvent(audit) != 1) {
            throw new IllegalStateException("相册裁决审计写入失败,裁决已回滚");
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("photoId", String.valueOf(photoId));
        out.put("state", state);
        out.put("supportDecision", status);
        return out;
    }

    // ── 工具 ──────────────────────────────────────────────────────────

    /** [pageNum, pageSize, offset] */
    static int[] page(int pageNum, int pageSize) {
        int num = pageNum < 1 ? 1 : Math.min(pageNum, 10_000);
        int size = pageSize < 1 ? 20 : Math.min(pageSize, 50);
        return new int[] { num, size, (num - 1) * size };
    }

    private static Map<String, Object> pageResult(List<Map<String, Object>> rows, int[] page, boolean hasMore) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("rows", rows);
        out.put("pageNum", page[0]);
        out.put("pageSize", page[1]);
        out.put("hasMore", hasMore);
        return out;
    }

    static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
