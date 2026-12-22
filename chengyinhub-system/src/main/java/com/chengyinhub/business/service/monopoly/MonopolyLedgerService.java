package com.chengyinhub.business.service.monopoly;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.domain.monopoly.MonopolyLedgerEntry;
import com.chengyinhub.business.domain.monopoly.MonopolyWallet;
import com.chengyinhub.business.mapper.monopoly.MonopolyWalletMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Objects;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/**
 * 城币账本(并发安全 + 审计)与写接口幂等。
 *
 * <ul>
 *   <li>城币只在这里变动:先锁钱包行(SELECT ... FOR UPDATE),再查幂等键,再做条件更新
 *       {@code coins = coins + delta WHERE coins + delta >= 0},最后写一条流水(ledger_key 唯一)。
 *       同一业务事件重复调用只记一次,余额永不为负(还有表级 CHECK 兜底)。</li>
 *   <li>没有玩家之间的转账:付租是「访客的币销毁 + 系统付给持有人同额」两条独立流水。</li>
 *   <li>所有方法都要求在调用方事务内执行({@link Propagation#MANDATORY})。</li>
 * </ul>
 */
@Service
public class MonopolyLedgerService
{
    private static final Pattern REQUEST_ID = Pattern.compile("[A-Za-z0-9_-]{8,64}");

    @Autowired
    private MonopolyWalletMapper walletMapper;

    /** 取钱包;第一次进入游戏时建钱包并发开局城币(幂等)。 */
    @Transactional(propagation = Propagation.MANDATORY)
    public MonopolyWallet ensureWallet(Long memberId)
    {
        MonopolyWallet wallet = walletMapper.selectWallet(memberId);
        if (wallet != null) return wallet;
        walletMapper.insertWalletIgnore(memberId);
        change(memberId, MonopolyRules.STARTING_COINS, "STARTING_GRANT", "WALLET", memberId, "start:" + memberId);
        return walletMapper.selectWallet(memberId);
    }

    /** 加锁读钱包(不存在先建)。 */
    @Transactional(propagation = Propagation.MANDATORY)
    public MonopolyWallet lockWallet(Long memberId)
    {
        ensureWallet(memberId);
        return walletMapper.selectWalletForUpdate(memberId);
    }

    /**
     * 记一笔城币变动。
     *
     * @return 流水;同一 ledgerKey 已记过则返回原流水,不重复变动
     * @throws com.chengyinhub.common.exception.ServiceException INSUFFICIENT_COINS 余额不足(零写入)
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public MonopolyLedgerEntry change(Long memberId, long delta, String reason, String refType, Long refId,
                                      String ledgerKey)
    {
        Objects.requireNonNull(memberId, "memberId");
        Objects.requireNonNull(ledgerKey, "ledgerKey");
        walletMapper.insertWalletIgnore(memberId);
        MonopolyWallet wallet = walletMapper.selectWalletForUpdate(memberId);
        MonopolyLedgerEntry existing = walletMapper.selectLedgerByKey(ledgerKey);
        if (existing != null) {
            if (!memberId.equals(existing.getMemberId()) || existing.getDelta() != delta) {
                throw new IllegalStateException("ledger key reused with different payload: " + ledgerKey);
            }
            return existing;
        }
        if (delta != 0 && walletMapper.applyCoins(memberId, delta) != 1) {
            throw MonopolyErrors.conflict("INSUFFICIENT_COINS", "城币不够");
        }
        MonopolyLedgerEntry entry = new MonopolyLedgerEntry();
        entry.setMemberId(memberId);
        entry.setDelta(delta);
        entry.setBalanceAfter(wallet.getCoins() + delta);
        entry.setReason(reason);
        entry.setRefType(refType);
        entry.setRefId(refId);
        entry.setLedgerKey(ledgerKey);
        walletMapper.insertLedger(entry);
        return entry;
    }

    /** 声望只增(或赛季规则需要时减),同一 logKey 只记一次;返回变动后的声望。 */
    @Transactional(propagation = Propagation.MANDATORY)
    public long addReputation(Long memberId, int delta, String reason, Long refId, String logKey)
    {
        MonopolyWallet wallet = lockWallet(memberId);
        if (delta == 0 || walletMapper.countReputationKey(logKey) > 0) return wallet.getReputation();
        walletMapper.applyReputation(memberId, delta);
        long after = Math.max(0, wallet.getReputation() + delta);
        walletMapper.insertReputationLog(memberId, delta, after, reason, refId, logKey);
        return after;
    }

    public static String requireRequestId(String requestId)
    {
        if (requestId == null || !REQUEST_ID.matcher(requestId).matches()) {
            throw MonopolyErrors.bad("REQUEST_ID_REQUIRED", "缺少请求编号(Idempotency-Key,8-64 位字母数字)");
        }
        return requestId;
    }

    /**
     * 写接口幂等:同一玩家同一 requestId 只执行一次,重放返回第一次的响应。
     *
     * <p>回执行与业务写在同一事务:业务失败整笔回滚,回执也不存在,重试会重新执行;
     * 并发的同号请求在唯一键上等第一笔提交,随后读到它的响应。
     */
    @Transactional(propagation = Propagation.MANDATORY)
    @SuppressWarnings("unchecked")
    public Map<String, Object> once(Long memberId, String requestId, String action, Supplier<Map<String, Object>> work)
    {
        requireRequestId(requestId);
        if (walletMapper.insertRequestIgnore(memberId, requestId, action) == 1) {
            Map<String, Object> response = work.get();
            walletMapper.updateRequestResponse(memberId, requestId, JSON.toJSONString(response));
            return response;
        }
        Map<String, Object> row = walletMapper.selectRequest(memberId, requestId);
        if (row == null || !action.equals(row.get("action"))) {
            throw MonopolyErrors.conflict("REQUEST_ID_REUSED", "请求编号已用于别的操作");
        }
        Object json = row.get("responseJson");
        if (json == null) {
            throw MonopolyErrors.conflict("REQUEST_IN_PROGRESS", "同一请求正在处理");
        }
        Map<String, Object> replay = JSON.parseObject(json.toString(), Map.class);
        replay.put("replayed", true);
        return replay;
    }
}
