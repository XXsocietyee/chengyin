package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.ClubBadgeRequestReceipt;
import com.chengyinhub.business.domain.GrowthBadge;
import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.mapper.ClubBadgeRequestReceiptMapper;
import com.chengyinhub.business.mapper.GrowthBadgeMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.service.support.ClubBadgeSourceHash;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;

/**
 * 俱乐部徽章原操作凭证:App 的创建/颁发答复丢了,凭 (发起人, 请求编号) 回读原结果。
 *
 * <p>并发与隔离(项目默认 MySQL REPEATABLE READ):
 * <ul>
 *   <li>写:凭证行与徽章行在同一个新事务里,第一句就 INSERT 凭证占唯一键,随后才写徽章,提交前把 PENDING 改成终态。
 *       额度不够、插入失败都整笔回滚,不留凭证 —— 之后的回读会把这个编号关成 NOT_APPLIED,如实说明「没做」。</li>
 *   <li>回读时没有行:同一个唯一键 INSERT 一行 NOT_APPLIED。写事务还没提交时这句在唯一键上等锁;写方提交 ⇒ 报重复键,
 *       再开新事务读到它的终态;写方回滚 ⇒ 这句插入成功,编号关闭。关闭在先时,后到的写在第一句就撞键,零徽章。</li>
 *   <li>撞键后都在<b>新事务</b>里重读:新事务的第一句普通读才建快照,一定在赢家提交之后,不吃调用方的旧快照;
 *       也不用 FOR UPDATE —— 多个等锁者撞键后各持共享锁,再一起要排他锁会互相死锁。</li>
 *   <li>两个写事务之间没有交叉锁:各自第一句就是凭证 INSERT,等锁的一方此前什么都没锁。</li>
 * </ul>
 * 内容安全检测是远程调用,在调用方、事务之外做;检测拒绝时没有凭证行。
 */
@Service
public class ClubBadgeRequestReceiptService {
    public static final String CREATED = "CREATED";
    public static final String GRANTED = "GRANTED";
    public static final String ALREADY_GRANTED = "ALREADY_GRANTED";
    public static final String NOT_APPLIED = "NOT_APPLIED";
    static final String PENDING = "PENDING";
    private static final int PROTOCOL_VERSION = 1;

    private final ClubBadgeRequestReceiptMapper receipts;
    private final GrowthBadgeMapper badges;
    private final PlayerBadgeMapper playerBadges;
    private final TransactionTemplate write;
    private final TransactionTemplate read;

    public ClubBadgeRequestReceiptService(ClubBadgeRequestReceiptMapper receipts, GrowthBadgeMapper badges,
                                          PlayerBadgeMapper playerBadges, PlatformTransactionManager transactions) {
        this.receipts = receipts;
        this.badges = badges;
        this.playerBadges = playerBadges;
        this.write = new TransactionTemplate(transactions);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setTimeout(30);
        this.read = new TransactionTemplate(transactions);
        this.read.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.read.setReadOnly(true);
    }

    /** 本人此编号已提交的行;新事务里读,看得到已提交的赢家。 */
    public ClubBadgeRequestReceipt find(Long actor, String requestId) {
        return read.execute(status -> receipts.selectByRequest(actor, requestId));
    }

    /** 写入口的前置:同编号同内容已落地则返回原结果;已关闭或身份不符拒绝;没有行返回 null。 */
    public ClubBadgeRequestReceipt replay(Long actor, ClubBadgeSourceHash.Request request) {
        ClubBadgeRequestReceipt row = find(actor, request.requestId());
        return row == null ? null : settled(row, request, true);
    }

    /** 创建徽章并在同一事务里写凭证。额度判断与原接口同一处、同一文案。 */
    public ClubBadgeRequestReceipt create(Long actor, ClubBadgeSourceHash.Request request, GrowthBadge badge, int maxPerClub) {
        try {
            return write.execute(status -> {
                ClubBadgeRequestReceipt claim = claim(actor, request, PENDING);
                if (badges.countByClub(request.clubId()) >= maxPerClub) throw new ServiceException("本俱乐部勋章数量已达上限");
                if (badges.insertGrowthBadge(badge) != 1 || badge.getId() == null) throw new IllegalStateException("徽章写入失败");
                return finish(claim, CREATED, badge.getId(), badge.getBadgeCode(), null);
            });
        } catch (ClaimTaken taken) {
            return settled(find(actor, request.requestId()), request, true);
        }
    }

    /** 颁发并在同一事务里写凭证;对方已有这枚徽章时记 ALREADY_GRANTED,不重复颁发。 */
    public ClubBadgeRequestReceipt grant(Long actor, ClubBadgeSourceHash.Request request, GrowthBadge badge, PlayerBadge award) {
        try {
            return write.execute(status -> {
                ClubBadgeRequestReceipt claim = claim(actor, request, PENDING);
                boolean had = playerBadges.countByMemberAndCode(request.memberId(), request.badgeCode()) > 0;
                if (!had && playerBadges.insertPlayerBadge(award) != 1) throw new IllegalStateException("颁发写入失败");
                return finish(claim, had ? ALREADY_GRANTED : GRANTED, badge.getId(), request.badgeCode(), request.memberId());
            });
        } catch (ClaimTaken taken) {
            return settled(find(actor, request.requestId()), request, true);
        }
    }

    /**
     * 回读时还没有结果:关闭这个编号(NOT_APPLIED),此后同编号的创建/颁发一律拒绝。
     * 正在执行的同编号写会先让这句等锁,提交后返回它的终态。按会员限流,防止一个人批量占号。
     */
    @RateLimiter(time = 3600, count = 30, limitType = LimitType.MEMBER)
    public ClubBadgeRequestReceipt close(Long actor, ClubBadgeSourceHash.Request request) {
        try {
            write.execute(status -> claim(actor, request, NOT_APPLIED));
        } catch (ClaimTaken taken) {
            // 已有行:可能是刚提交的写,也可能是另一次回读,下面统一重读。
        }
        return settled(find(actor, request.requestId()), request, false);
    }

    /** 回读答复。NOT_APPLIED 时徽章、成员、时间、凭证号全为 null。 */
    public static Map<String, Object> answer(ClubBadgeRequestReceipt row) {
        boolean applied = !NOT_APPLIED.equals(row.getState());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("protocolVersion", PROTOCOL_VERSION);
        out.put("clubId", row.getClubId());
        out.put("actorMemberId", row.getActorMemberId());
        out.put("requestId", row.getRequestId());
        out.put("operation", row.getOperation());
        out.put("sourceSHA256", row.getSourceSha256());
        out.put("state", row.getState());
        out.put("badgeId", applied ? row.getBadgeId() : null);
        out.put("badgeCode", applied ? row.getBadgeCode() : null);
        out.put("memberId", applied ? row.getReceiverMemberId() : null);
        out.put("appliedAt", applied ? row.getAppliedAt().getTime() : null);
        out.put("auditId", applied ? row.getId() : null);
        return out;
    }

    /** 回读入口:身份一致就返回本人的行(含已关闭),不一致拒绝。 */
    public static ClubBadgeRequestReceipt settledForRead(ClubBadgeRequestReceipt row, ClubBadgeSourceHash.Request request) {
        return settled(row, request, false);
    }

    /** 同一编号必须是同一俱乐部、同一操作、同一摘要;写入口还要求编号未被关闭。 */
    static ClubBadgeRequestReceipt settled(ClubBadgeRequestReceipt row, ClubBadgeSourceHash.Request request, boolean writing) {
        if (row == null || PENDING.equals(row.getState())) throw new IllegalStateException("原请求状态未确认");
        if (!Objects.equals(row.getClubId(), request.clubId()) || !Objects.equals(row.getOperation(), request.operation())
                || !Objects.equals(row.getSourceSha256(), request.sourceSha256())) {
            throw new ServiceException("这个请求编号已用于另一次操作", 409);
        }
        if (writing && NOT_APPLIED.equals(row.getState())) {
            throw new ServiceException("这个请求编号已确认未执行，不会再创建或颁发；请重新发起", 409);
        }
        return row;
    }

    private ClubBadgeRequestReceipt claim(Long actor, ClubBadgeSourceHash.Request request, String state) {
        ClubBadgeRequestReceipt claim = new ClubBadgeRequestReceipt();
        claim.setActorMemberId(actor);
        claim.setRequestId(request.requestId());
        claim.setClubId(request.clubId());
        claim.setOperation(request.operation());
        claim.setSourceSha256(request.sourceSha256());
        claim.setState(state);
        claim.setCreateTime(new Date());
        try {
            if (receipts.insertReceipt(claim) != 1 || claim.getId() == null) throw new IllegalStateException("原请求登记失败");
        } catch (DuplicateKeyException duplicate) {
            throw new ClaimTaken(duplicate);
        }
        return claim;
    }

    private ClubBadgeRequestReceipt finish(ClubBadgeRequestReceipt claim, String state, Long badgeId, String badgeCode, Long receiver) {
        claim.setState(state);
        claim.setBadgeId(badgeId);
        claim.setBadgeCode(badgeCode);
        claim.setReceiverMemberId(receiver);
        claim.setAppliedAt(new Date());
        if (receipts.finishReceipt(claim) != 1) throw new IllegalStateException("原请求结果登记失败");
        return claim;
    }

    /** 唯一键已被占(已提交的行);事务已回滚,由调用方在新事务里重读。 */
    static final class ClaimTaken extends RuntimeException {
        ClaimTaken(DuplicateKeyException cause) {
            super("原请求编号已登记", cause, false, false);
        }
    }
}
