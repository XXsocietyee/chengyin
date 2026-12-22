package com.chengyinhub.business.accountlink;

import com.chengyinhub.business.accountlink.mapper.AccountLinkMapper;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.StringUtils;
import com.chengyinhub.common.utils.uuid.IdUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

/**
 * 同一个人的小程序账号与 App 账号归一：绑定手机号、合并空账号、按 unionid 识别。
 *
 * <p>只有一方被 {@link AccountDataInspector} 证明为空才自动合并；有数据的一方永远保留。
 * 调用方必须先证明当前会员持有该手机号，并负责开关判断。</p>
 */
@Service
public class AccountLinkService {
    private static final Logger log = LoggerFactory.getLogger(AccountLinkService.class);
    private static final String TICKET_KEY = "account_link_ticket_";
    private static final int TICKET_MINUTES = 10;
    private static final int LOCK_ATTEMPTS = 3;

    private final AccountLinkMapper mapper;
    private final UmsMemberMapper memberMapper;
    private final IUmsMemberService memberService;
    private final AccountDataInspector inspector;
    private final IAppSessionRegistryService sessions;
    private final RedisCache redisCache;
    private final PlatformTransactionManager transactionManager;
    private final AccountLinkReviewService reviews;

    public AccountLinkService(AccountLinkMapper mapper, UmsMemberMapper memberMapper, IUmsMemberService memberService,
                              AccountDataInspector inspector, IAppSessionRegistryService sessions,
                              RedisCache redisCache, PlatformTransactionManager transactionManager,
                              AccountLinkReviewService reviews) {
        this.mapper = mapper;
        this.memberMapper = memberMapper;
        this.memberService = memberService;
        this.inspector = inspector;
        this.sessions = sessions;
        this.redisCache = redisCache;
        this.transactionManager = transactionManager;
        this.reviews = reviews;
    }

    // ---- 小程序登录 ----

    /** 小程序 code 登录：openid 优先；没有时按 unionid 找回同一人的 App 账号；最后才新建。 */
    public UmsMember resolveWechatMember(String openid, String unionid) {
        if (StringUtils.isEmpty(unionid)) {
            return memberService.getOrCreateWechatMember(openid);
        }
        if (mapper.selectIdsByWxOpenId(openid).isEmpty()) {
            UmsMember linked = bindOpenIdByUnionId(openid, unionid);
            if (linked != null) {
                return linked;
            }
        }
        UmsMember member = memberService.getOrCreateWechatMember(openid);
        storeUnionId(member, unionid);
        return member;
    }

    /** 返回 null 表示没有唯一可归一的账号，按原流程处理；冻结账号原样返回，由登录入口如实拒绝。 */
    private UmsMember bindOpenIdByUnionId(String openid, String unionid) {
        List<Long> holders = mapper.selectIdsByUnionId(unionid);
        if (holders.size() != 1) {
            return null;
        }
        Long memberId = holders.get(0);
        try {
            Boolean usable = inTransaction(() -> {
                List<AccountLinkMember> rows = mapper.selectMembersForUpdate(holders);
                if (rows.size() != 1 || !unionid.equals(rows.get(0).getUnionId())
                        || StringUtils.isNotEmpty(rows.get(0).getWxOpenId())) {
                    return false;
                }
                return !rows.get(0).isActive() || memberMapper.bindWxOpenIdIfBlank(memberId, openid) == 1;
            });
            return Boolean.TRUE.equals(usable) ? memberService.selectUmsMemberById(memberId) : null;
        } catch (DuplicateKeyException concurrentLogin) {
            return null;
        }
    }

    /** 补存 unionid 是顺带动作：已被别的账号占用就不写，失败也不影响本次登录。 */
    private void storeUnionId(UmsMember member, String unionid) {
        if (member == null || StringUtils.isNotEmpty(member.getUnionId())) {
            return;
        }
        try {
            inTransaction(() -> mapper.selectIdsByUnionIdForUpdate(unionid).isEmpty()
                    ? memberMapper.bindUnionIdIfBlank(member.getId(), unionid) : 0);
        } catch (DataAccessException failure) {
            log.warn("unionid 补存失败: member={}, type={}", member.getId(), failure.getClass().getSimpleName());
        }
    }

    // ---- 绑定手机号 ----

    /** 只判断不写入，供小程序换号入口在号码已被占用时返回同一套结论。 */
    public AccountLinkResult check(Long memberId, String phone) {
        Decision decision = evaluate(memberId, phone, null);
        AccountLinkOutcome outcome = decision.outcome;
        if (decision.bothHaveData) {
            // 这里没有短信证明，只能告诉客户端去验证，不能建申请
            return new AccountLinkResult(outcome, null, null,
                    reviews.proofOf(memberId, phone) == AccountLinkReviewService.PhoneProof.MATCH
                            ? AccountLinkResult.Review.OPEN : AccountLinkResult.Review.NEEDS_SMS);
        }
        // 号码刚被释放：这里没有写入，不能报绑定成功。
        return AccountLinkResult.of(outcome == AccountLinkOutcome.LINKED ? AccountLinkOutcome.BUSY : outcome);
    }

    /** 号码空闲则绑定；属于另一账号且可合并时发一次性确认票据。 */
    public AccountLinkResult linkPhone(Long memberId, String phone) {
        Decision decision = evaluate(memberId, phone, null);
        if (decision.outcome == AccountLinkOutcome.LINKED) {
            decision = mutate(memberId, phone, List.of(memberId), AccountLinkOutcome.LINKED);
        }
        if (decision.outcome != AccountLinkOutcome.CONFIRM_REQUIRED) {
            return provedResult(memberId, phone, decision);
        }
        String ticket = IdUtils.randomUUID();
        redisCache.setCacheObject(TICKET_KEY + ticket, memberId + ":" + decision.other.getId() + ":" + phone,
                TICKET_MINUTES, TimeUnit.MINUTES);
        return new AccountLinkResult(AccountLinkOutcome.CONFIRM_REQUIRED, null, ticket);
    }

    /** 本人确认后合并。票据只属于申请它的会员，且只能用一次。 */
    public AccountLinkResult confirmJoin(Long memberId, String linkTicket) {
        String key = TICKET_KEY + linkTicket;
        String value = StringUtils.isEmpty(linkTicket) ? null : redisCache.getCacheObject(key);
        String[] parts = value == null ? new String[0] : value.split(":");
        if (parts.length != 3 || !parts[0].equals(String.valueOf(memberId))
                || !redisCache.compareAndDelete(key, value)) {
            return AccountLinkResult.of(AccountLinkOutcome.TICKET_INVALID);
        }
        Long otherId = Long.valueOf(parts[1]);
        String phone = parts[2];
        Decision decision = evaluate(memberId, phone, null);
        if (decision.outcome == AccountLinkOutcome.CONFIRM_REQUIRED) {
            if (!otherId.equals(decision.other.getId())) {
                return AccountLinkResult.of(AccountLinkOutcome.TICKET_INVALID);
            }
            decision = mutate(memberId, phone, List.of(memberId, otherId), AccountLinkOutcome.CONFIRM_REQUIRED);
        }
        // 号码在确认前已被释放或换了持有人：不能沿用旧的确认。
        if (decision.outcome == AccountLinkOutcome.LINKED && !decision.written
                || decision.outcome == AccountLinkOutcome.CONFIRM_REQUIRED) {
            return AccountLinkResult.of(AccountLinkOutcome.TICKET_INVALID);
        }
        return provedResult(memberId, phone, decision);
    }

    /** 只在本人刚用短信证明持有号码后调用：两边都有内容时登记客服申请。 */
    private AccountLinkResult provedResult(Long memberId, String phone, Decision decision) {
        if (!decision.bothHaveData) {
            return new AccountLinkResult(decision.outcome, decision.memberId, null);
        }
        reviews.open(memberId, decision.other.getId(), phone);
        return new AccountLinkResult(decision.outcome, null, null, AccountLinkResult.Review.OPEN);
    }

    /**
     * 先关闭相关账号的会话门闩（旧会话立即失效、期间不能签发新会话），再在一个事务里锁行、重新核对、写入。
     * 重新核对的结论与预期不同就什么都不写。
     */
    private Decision mutate(Long memberId, String phone, List<Long> memberIds, AccountLinkOutcome expected) {
        return mutateMembers(memberIds, () -> {
            Decision decision = evaluate(memberId, phone, new TreeSet<>(memberIds));
            if (decision.outcome != expected) {
                return decision;
            }
            return expected == AccountLinkOutcome.LINKED ? link(memberId, phone) : join(memberId, decision);
        }, () -> new Decision(AccountLinkOutcome.BUSY));
    }

    /** 客服合并共用同一套保护。action 在事务里执行，第一条语句必须是按 id 升序锁会员行。 */
    <T> T mutateMembers(Collection<Long> memberIds, Supplier<T> action, Supplier<T> busy) {
        Map<Long, String> latches = new LinkedHashMap<>();
        try {
            for (Long id : new TreeSet<>(memberIds)) {
                latches.put(id, sessions.beginMemberMutation(id));
            }
            for (int attempt = 1; ; attempt++) {
                try {
                    return inTransaction(action);
                } catch (PessimisticLockingFailureException conflict) {
                    if (attempt == LOCK_ATTEMPTS) {
                        return busy.get();
                    }
                }
            }
        } catch (ServiceException latchBusy) {
            log.warn("账号关联未执行: members={}, type={}", memberIds, latchBusy.getClass().getSimpleName());
            return busy.get();
        } finally {
            latches.forEach(this::release);
        }
    }

    private void release(Long memberId, String mutationId) {
        try {
            sessions.finishMemberMutation(memberId, mutationId);
        } catch (RuntimeException failure) {
            // 事务结论已定，不能改写结果；门闩有 TTL，到期前该账号只是暂时不能登录。
            log.error("账号关联会话门闩释放失败: member={}, type={}", memberId, failure.getClass().getSimpleName());
        }
    }

    private Decision link(Long memberId, String phone) {
        requireOne(memberMapper.bindPhoneIfBlank(memberId, phone));
        return Decision.written(AccountLinkOutcome.LINKED, memberId);
    }

    private Decision join(Long requestedBy, Decision decision) {
        moveSignIn(requestedBy, decision.survivor, decision.retired);
        return Decision.written(AccountLinkOutcome.JOINED, decision.survivor.getId());
    }

    /** 把停用账号的登录标识补给保留账号、停用它并写审计；两行必须已锁定且确认没有冲突。 */
    void moveSignIn(Long requestedBy, AccountLinkMember survivor, AccountLinkMember retired) {
        UmsMember adopted = new UmsMember();
        adopted.setId(survivor.getId());
        List<String> moved = new ArrayList<>();
        if (missing(survivor.getPhone(), retired.getPhone())) {
            adopted.setPhone(retired.getPhone());
            moved.add("phone");
        }
        if (missing(survivor.getWxOpenId(), retired.getWxOpenId())) {
            adopted.setWxOpenId(retired.getWxOpenId());
            moved.add("wx_open_id");
        }
        if (missing(survivor.getAppOpenId(), retired.getAppOpenId())) {
            adopted.setAppOpenId(retired.getAppOpenId());
            moved.add("app_open_id");
        }
        if (missing(survivor.getUnionId(), retired.getUnionId())) {
            adopted.setUnionId(retired.getUnionId());
            moved.add("union_id");
        }
        if (missing(survivor.getAppleId(), retired.getAppleId())) {
            adopted.setAppleId(retired.getAppleId());
            moved.add("apple_id");
        }
        // 先清空再转移，否则撞 wx_open_id 唯一索引。
        requireOne(memberMapper.retireJoinedMember(retired.getId()));
        if (!moved.isEmpty()) {
            requireOne(memberMapper.adoptSignInIdentifiers(adopted));
        }
        mapper.pointAppleAccountCodes(retired.getId(), survivor.getId());
        requireOne(mapper.insertAudit(new AccountLinkAudit(survivor.getId(), retired.getId(), requestedBy,
                String.join(",", moved))));
    }

    /**
     * lockIds 非空时必须在事务里：先按 id 升序锁会员行，再锁手机号索引区间，之后才读业务表。
     * 加锁前不能有普通查询，否则 REPEATABLE READ 快照会早于锁，漏掉刚提交的数据。
     */
    private Decision evaluate(Long memberId, String phone, Set<Long> lockIds) {
        List<AccountLinkMember> rows;
        if (lockIds == null) {
            rows = mapper.selectMembers(withSelf(memberId, mapper.selectIdsByPhone(phone)));
        } else {
            rows = mapper.selectMembersForUpdate(lockIds);
            if (!lockIds.equals(withSelf(memberId, mapper.selectIdsByPhoneForUpdate(phone)))) {
                return new Decision(AccountLinkOutcome.BUSY);
            }
        }
        AccountLinkMember self = null;
        List<AccountLinkMember> others = new ArrayList<>();
        for (AccountLinkMember row : rows) {
            if (memberId.equals(row.getId())) {
                self = row;
            } else {
                others.add(row);
            }
        }
        if (self == null || !self.isActive()) {
            return new Decision(AccountLinkOutcome.ACCOUNT_UNAVAILABLE);
        }
        if (others.isEmpty()) {
            return new Decision(StringUtils.isEmpty(self.getPhone()) ? AccountLinkOutcome.LINKED
                    : phone.equals(self.getPhone()) ? AccountLinkOutcome.ALREADY_LINKED
                    : AccountLinkOutcome.IDENTIFIER_CONFLICT);
        }
        if (others.size() > 1) {
            return new Decision(AccountLinkOutcome.REVIEW_REQUIRED);
        }
        return evaluatePair(self, others.get(0));
    }

    private Decision evaluatePair(AccountLinkMember self, AccountLinkMember other) {
        if (!other.isActive()) {
            return new Decision(AccountLinkOutcome.ACCOUNT_UNAVAILABLE);
        }
        if (deregistering(self) || deregistering(other)) {
            return new Decision(AccountLinkOutcome.REVIEW_REQUIRED);
        }
        List<String> selfData = inspector.findData(self);
        List<String> otherData = inspector.findData(other);
        if (!selfData.isEmpty() && !otherData.isEmpty()) {
            log.info("账号关联转人工: member={} {}, other={} {}", self.getId(), selfData, other.getId(), otherData);
            Decision review = new Decision(AccountLinkOutcome.REVIEW_REQUIRED);
            review.bothHaveData = true;
            review.other = other;
            return review;
        }
        if (identifiersConflict(self, other)) {
            return new Decision(AccountLinkOutcome.IDENTIFIER_CONFLICT);
        }
        // 两边都空时保留先注册的，这样从哪一端发起结论都一样。
        boolean keepSelf = selfData.isEmpty() && otherData.isEmpty()
                ? self.getId() < other.getId() : otherData.isEmpty();
        Decision decision = new Decision(AccountLinkOutcome.CONFIRM_REQUIRED);
        decision.other = other;
        decision.survivor = keepSelf ? self : other;
        decision.retired = keepSelf ? other : self;
        return decision;
    }

    private static Set<Long> withSelf(Long memberId, List<Long> holders) {
        Set<Long> ids = new TreeSet<>(holders);
        ids.add(memberId);
        return ids;
    }

    static boolean identifiersConflict(AccountLinkMember left, AccountLinkMember right) {
        return conflicts(left.getPhone(), right.getPhone()) || conflicts(left.getWxOpenId(), right.getWxOpenId())
                || conflicts(left.getAppOpenId(), right.getAppOpenId())
                || conflicts(left.getUnionId(), right.getUnionId())
                || conflicts(left.getAppleId(), right.getAppleId());
    }

    static boolean deregistering(AccountLinkMember member) {
        return !"NORMAL".equals(member.getDeregisterStatus());
    }

    private static boolean conflicts(String left, String right) {
        return StringUtils.isNotEmpty(left) && StringUtils.isNotEmpty(right) && !Objects.equals(left, right);
    }

    private static boolean missing(String kept, String retired) {
        return StringUtils.isEmpty(kept) && StringUtils.isNotEmpty(retired);
    }

    private static void requireOne(int rows) {
        if (rows != 1) {
            throw new IllegalStateException("账号关联写入未确认");
        }
    }

    private <T> T inTransaction(Supplier<T> action) {
        return new TransactionTemplate(transactionManager).execute(status -> action.get());
    }

    private static final class Decision {
        private final AccountLinkOutcome outcome;
        private AccountLinkMember other;
        private AccountLinkMember survivor;
        private AccountLinkMember retired;
        private Long memberId;
        private boolean written;
        private boolean bothHaveData;

        private Decision(AccountLinkOutcome outcome) {
            this.outcome = outcome;
        }

        private static Decision written(AccountLinkOutcome outcome, Long memberId) {
            Decision decision = new Decision(outcome);
            decision.memberId = memberId;
            decision.written = true;
            return decision;
        }
    }
}
