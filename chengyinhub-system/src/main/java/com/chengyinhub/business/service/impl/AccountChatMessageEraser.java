package com.chengyinhub.business.service.impl;

import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.ImPoll;
import com.chengyinhub.business.domain.ImPollOption;
import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImMessageErasureHoldMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.mapper.ImPollMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * 注销时清空本人发出的聊天消息(群聊、单聊、客服会话)。说明见 docs/api/deregistration-chat-messages.md。
 *
 * <p>行、顺序、时间、状态与审核结论保留,只把 msg_type / content / extra_json 换成同一句中性的
 * {@link ImMessage#DELETED_CONTENT}:所有客户端(包括不再更新的旧版本)都按普通文字显示它;新版小程序据
 * extra_json 显示为一行灰字。可见性只看 status / check_status / sender_id,所以每个读者的列表、分页、未读、已读位不变。
 *
 * <p>开关 {@link #SWITCH} 默认关;关着时所有入口直接返回,一行不动。开着但 {@link #COUNT_ONLY} 为 true(默认)时只计数写日志。
 *
 * <ul>
 *   <li>{@link #markPending}:注销事务内、完成之前,只在注销申请上记一笔「待清」,不碰消息,注销本身不会因消息多而变慢。</li>
 *   <li>{@link #afterDeregistration}:注销事务提交之后,本人与并入本人的账号分批清,每批一个小事务;
 *       一次最多 {@link #MAX_BATCHES_PER_CALL} 批,其余与中途崩溃留下的由 {@link #followUp} 接着清完。</li>
 *   <li>{@link #followUp}:每日作业调用,可重复。只处理注销申请上记着「待清」的账号(ums_member.del_flag=2 由 SQL 再确认),
 *       以及留证表里事项已了结的消息。</li>
 * </ul>
 *
 * <p>未了结事项(举报、客服工单、订单/退款/客诉)的消息同样清空,原文只留在 im_message_erasure_hold,结案后删;
 * 那里写着的文件因此仍算「在用」,{@link AccountMediaErasureService} 不会删。清空的消息里写着的文件在同一事务里排队。
 */
@Component
public class AccountChatMessageEraser {
    private static final Logger log = LoggerFactory.getLogger(AccountChatMessageEraser.class);
    public static final String SWITCH = "chengyin.deregistration.erase-chat-messages.enabled";
    public static final String COUNT_ONLY = "chengyin.deregistration.erase-chat-messages.count-only";
    static final int BATCH = 200;
    static final int MAX_BATCHES_PER_CALL = 50;
    static final int PENDING_ACCOUNTS_PER_RUN = 20;
    private static final String HOLD = "im_message_erasure_hold";
    private static final List<String> HOLD_SOURCES = List.of("audit_task", "cms_support_ticket", "oms_order",
            "mms_merchant", "refund_application", "cms_activity", "cms_registration", "coop_complaint");

    @Value("${" + SWITCH + ":false}")
    private boolean enabled;
    @Value("${" + COUNT_ONLY + ":true}")
    private boolean countOnly;

    @Autowired private AccountDeregistrationMapper deregistrationMapper;
    @Autowired private ImMessageMapper messageMapper;
    @Autowired private ImConversationMapper conversationMapper;
    @Autowired private ImPollMapper pollMapper;
    @Autowired private ImMessageErasureHoldMapper holdMapper;
    @Autowired private AccountMediaErasureService mediaErasure;
    @Autowired private JoinedAccounts joinedAccounts;
    @Autowired private PlatformTransactionManager transactionManager;

    /** 开着且不是只计数,并且迁移已落库。 */
    public boolean writes() {
        return enabled && !countOnly && schemaReady();
    }

    /** 注销事务内、完成之前调用。只记一笔,不碰消息。 */
    public void markPending(Long deregistrationId) {
        if (!writes()) return;
        deregistrationMapper.markChatErasurePending(deregistrationId);
    }

    /**
     * 注销事务提交之后调用,失败不影响注销结论(未清完的由 {@link #followUp} 接着清)。
     * 只计数模式下写一行日志:将清空多少条、其中多少条仍在审核。
     */
    public void afterDeregistration(Long deregistrationId, Long memberId) {
        if (!enabled) return;
        boolean ready = schemaReady();
        if (!ready) {
            // 没有按发送者的索引,计数就要扫整张表:不计,只提示先落迁移
            log.info("注销聊天消息:迁移未落,本次不计数也不清空 deregistrationId={}", deregistrationId);
            return;
        }
        List<Long> senders = senders(memberId);
        if (countOnly) {
            long remaining = 0;
            long pending = 0;
            for (Long sender : senders) {
                Map<String, Object> count = messageMapper.countBySenderForErasure(sender);
                remaining += number(value(count, "remaining"));
                pending += number(value(count, "pending_images"));
            }
            log.info("注销聊天消息(只计数) deregistrationId={} accounts={} messages={} pendingImages={}",
                    deregistrationId, senders.size(), remaining, pending);
            return;
        }
        run(deregistrationId, senders, new int[]{MAX_BATCHES_PER_CALL});
    }

    /** 每日补清。返回本轮清空与释放的消息数。 */
    public int followUp(Date now) {
        if (!writes()) return 0;
        int[] budget = {MAX_BATCHES_PER_CALL};
        int changed = 0;
        for (Map<String, Object> row : deregistrationMapper.selectChatErasurePending(PENDING_ACCOUNTS_PER_RUN)) {
            if (budget[0] <= 0) break;
            changed += run(number(value(row, "id")), senders(number(value(row, "member_id"))), budget);
        }
        changed += releaseClosed(budget);
        if (changed > 0) log.info("注销聊天消息:补清 rows={}", changed);
        return changed;
    }

    /** 清这些发送者的消息;全部清完(除仍在审核的图片外没有剩余)才把申请记为已清完。 */
    private int run(Long deregistrationId, List<Long> senders, int[] budget) {
        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        Set<String> tables = holdSources();
        int changed = 0;
        boolean finished = true;
        for (Long sender : senders) {
            long after = 0;
            while (true) {
                if (budget[0] <= 0) return changed;
                List<Long> ids = messageMapper.selectErasableIdsBySender(sender, after, BATCH);
                if (ids == null || ids.isEmpty()) break;
                budget[0]--;
                after = ids.get(ids.size() - 1);
                Integer done = tx.execute(status -> eraseBatch(sender, ids, tables));
                if (done == null || done < 0) { finished = false; break; } // 没有队列表:保持原样
                changed += done;
            }
            tx.executeWithoutResult(status -> {
                if (deregistrationMapper.lockDeletedMember(sender) == null) return;
                pollMapper.eraseOptionsOfCreator(sender, null);
                pollMapper.erasePollsOfCreator(sender, null);
            });
            if (number(value(messageMapper.countBySenderForErasure(sender), "remaining")) > 0) finished = false;
        }
        if (finished) deregistrationMapper.markChatErasureDone(deregistrationId, new Date());
        return changed;
    }

    /** 一个小事务:加锁重读、判未了结事项、文件排队、留证、清空、改投票与会话摘要。返回 -1 = 没有队列表。 */
    private int eraseBatch(Long sender, List<Long> ids, Set<String> tables) {
        if (deregistrationMapper.lockDeletedMember(sender) == null) return 0; // 同一账号的批次排队;不是已注销账号不动
        List<ImMessage> rows = messageMapper.selectErasableBySenderForUpdate(sender, ids);
        if (rows == null || rows.isEmpty()) return 0;
        List<Long> locked = new ArrayList<>();
        for (ImMessage row : rows) locked.add(row.getId());
        Map<Long, String> held = new HashMap<>();
        for (Map<String, Object> reason : holdMapper.selectHoldReasons(sender, locked, tables)) {
            held.put(number(value(reason, "message_id")), String.valueOf(value(reason, "reason")));
        }
        List<String> files = new ArrayList<>();
        List<Long> pollMessages = new ArrayList<>();
        for (ImMessage row : rows) {
            if (Integer.valueOf(ImMessage.MSG_POLL).equals(row.getMsgType())) pollMessages.add(row.getId());
            if (held.containsKey(row.getId())) continue; // 留证的消息文件也留着
            files.add(row.getContent());
            files.add(row.getExtraJson());
        }
        if (!mediaErasure.collectChatFiles(sender, files)) return -1;
        Map<Long, String> polls = held.isEmpty() || pollMessages.isEmpty() ? Map.of() : pollCopies(sender, pollMessages);
        for (ImMessage row : rows) {
            String reason = held.get(row.getId());
            if (reason == null) continue;
            holdMapper.insertHold(row.getId(), row.getConversationId(), sender, row.getMsgType(), row.getContent(),
                    row.getExtraJson(), polls.get(row.getId()), reason);
        }
        int changed = messageMapper.eraseSentByDeletedAccount(sender, locked);
        if (!pollMessages.isEmpty()) {
            pollMapper.eraseOptionsOfCreator(sender, pollMessages);
            pollMapper.erasePollsOfCreator(sender, pollMessages);
        }
        Set<Long> conversations = new LinkedHashSet<>();
        for (ImMessage row : rows) conversations.add(row.getConversationId());
        conversationMapper.neutralizeLastMessageOfErasedSender(sender, conversations);
        return changed;
    }

    /** 留证行事项了结后:文件排队、删留证原文。每行一个小事务。 */
    private int releaseClosed(int[] budget) {
        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        Set<String> tables = holdSources();
        int released = 0;
        long after = 0;
        while (budget[0] > 0) {
            List<Map<String, Object>> batch = holdMapper.selectHeldAfter(after, BATCH);
            if (batch == null || batch.isEmpty()) break;
            budget[0]--;
            after = number(value(batch.get(batch.size() - 1), "message_id"));
            Map<Long, List<Long>> bySender = new HashMap<>();
            for (Map<String, Object> row : batch) {
                bySender.computeIfAbsent(number(value(row, "sender_id")), k -> new ArrayList<>())
                        .add(number(value(row, "message_id")));
            }
            for (Map.Entry<Long, List<Long>> entry : bySender.entrySet()) {
                Set<Long> stillHeld = new HashSet<>();
                for (Map<String, Object> reason : holdMapper.selectHoldReasons(entry.getKey(), entry.getValue(), tables)) {
                    stillHeld.add(number(value(reason, "message_id")));
                }
                for (Long messageId : entry.getValue()) {
                    if (stillHeld.contains(messageId)) continue;
                    Boolean done = tx.execute(status -> release(entry.getKey(), messageId, tables));
                    if (Boolean.TRUE.equals(done)) released++;
                }
            }
        }
        return released;
    }

    private boolean release(Long sender, Long messageId, Set<String> tables) {
        if (deregistrationMapper.lockDeletedMember(sender) == null) return false;
        Map<String, Object> hold = holdMapper.selectHeldForUpdate(messageId);
        if (hold == null) return false; // 另一轮已释放
        // 加锁后再判一次:选出之后到这里之间可能又有了举报
        if (!holdMapper.selectHoldReasons(sender, List.of(messageId), tables).isEmpty()) return false;
        List<String> files = new ArrayList<>();
        files.add(text(hold, "content"));
        files.add(text(hold, "extra_json"));
        if (!mediaErasure.collectChatFiles(sender, files)) return false;
        return holdMapper.deleteHold(messageId, sender) == 1;
    }

    /** 投票消息留证时同时留下题目与选项原文;清空后的投票只剩中性文字。 */
    private Map<Long, String> pollCopies(Long sender, List<Long> messageIds) {
        Map<Long, String> copies = new HashMap<>();
        for (ImPoll poll : pollMapper.selectByCreatorMessageIds(sender, messageIds)) {
            JSONObject copy = new JSONObject();
            copy.put("pollId", poll.getId());
            copy.put("question", poll.getQuestion());
            JSONArray options = new JSONArray();
            for (ImPollOption option : pollMapper.selectOptions(poll.getId())) {
                options.add(option.getContent());
            }
            copy.put("options", options);
            copies.put(poll.getMessageId(), copy.toJSONString());
        }
        return copies;
    }

    private List<Long> senders(Long memberId) {
        List<Long> senders = new ArrayList<>(joinedAccounts.into(memberId).ids());
        senders.add(memberId);
        return senders;
    }

    private boolean schemaReady() {
        return !deregistrationMapper.selectExistingTables(List.of(HOLD)).isEmpty()
                && deregistrationMapper.countColumn("account_deregistration", "chat_erasure") > 0;
    }

    private Set<String> holdSources() {
        Set<String> found = new HashSet<>();
        for (String table : deregistrationMapper.selectExistingTables(HOLD_SOURCES)) {
            found.add(table.toLowerCase(Locale.ROOT));
        }
        return found;
    }

    /** 列别名的大小写随数据库而变。 */
    private static Object value(Map<String, Object> row, String name) {
        if (row == null) return null;
        for (Map.Entry<String, Object> column : row.entrySet()) {
            if (name.equalsIgnoreCase(column.getKey())) return column.getValue();
        }
        return null;
    }

    private static String text(Map<String, Object> row, String name) {
        Object v = value(row, name);
        return v == null ? null : v.toString();
    }

    private static long number(Object value) {
        return value instanceof Number ? ((Number) value).longValue() : 0L;
    }
}
