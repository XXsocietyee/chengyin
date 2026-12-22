package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 并入某个会员的停用账号。账号合并(account_link_audit,迁移 migration_20261222_account_link.sql)会停用其中一个账号:
 * 登录标识清空、del_flag=2,但昵称、头像等资料还在,它上传过的文件也仍写着它的会员号。
 * 所以保留账号注销时要连它们一起清,认文件归属时它们也算本人。
 *
 * <p>只按审计行认人,表不存在 = 没有合并过。审计行不得清除:注销之后删文件时还要靠它认归属。
 */
@Component
public class JoinedAccounts {
    private static final String AUDIT = "account_link_audit";
    private static final String REVIEW = "account_link_review";

    private final AccountDeregistrationMapper mapper;

    public JoinedAccounts(AccountDeregistrationMapper mapper) {
        this.mapper = mapper;
    }

    /**
     * @param ids            直接或经多级并入、且确实处于「因合并停用」状态的账号
     * @param contradictions 审计行与会员状态对不上(仍可登录、会员行不存在、成环)而跳过的个数;跳过的账号,并入它的也不算
     */
    public record Joined(List<Long> ids, int contradictions) {
    }

    public Joined into(Long memberId) {
        List<Long> ids = new ArrayList<>();
        int contradictions = 0;
        if (missing(AUDIT)) return new Joined(ids, contradictions);
        Set<Long> seen = new HashSet<>(Set.of(memberId));
        List<Long> level = List.of(memberId);
        while (!level.isEmpty()) {
            List<Long> next = new ArrayList<>();
            for (Map<String, Object> row : mapper.selectJoinedInto(level)) {
                Long id = ((Number) row.get("id")).longValue();
                if (seen.add(id) && ((Number) row.get("closed")).intValue() == 1) {
                    next.add(id);
                } else {
                    contradictions++;
                }
            }
            ids.addAll(next);
            level = next;
        }
        return new Joined(ids, contradictions);
    }

    /** 这个账号自己是被并入的一方,而保留它数据的账号还没有注销。 */
    public boolean survivorExists(Long memberId) {
        return !missing(AUDIT) && mapper.countExistingSurvivors(memberId) > 0;
    }

    /** 关闭与这些账号有关的客服合并申请,并抹掉全部申请里的手机号哈希。 */
    public void closeReviews(List<Long> memberIds, Date now) {
        if (missing(REVIEW)) return;
        List<Long> reviews = mapper.selectLinkReviewIds(memberIds);
        if (!reviews.isEmpty()) mapper.closeLinkReviews(reviews, now);
    }

    private boolean missing(String table) {
        return mapper.selectExistingTables(List.of(table)).isEmpty();
    }
}
