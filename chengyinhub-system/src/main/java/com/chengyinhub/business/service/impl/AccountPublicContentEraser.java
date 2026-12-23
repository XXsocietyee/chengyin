package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.ClubPostCommentMapper;
import com.chengyinhub.business.mapper.ClubPostMapper;
import com.chengyinhub.business.mapper.ClubPostRevisionMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsTemplateLibraryMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CreatorProfileMapper;
import com.chengyinhub.business.mapper.CoopReviewMapper;
import com.chengyinhub.business.mapper.UmsCommentMapper;
import com.chengyinhub.business.mapper.UmsCreativeSquareMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.BiFunction;
import java.util.function.IntFunction;
import java.util.function.LongConsumer;

/**
 * 注销时清除本人的公开内容:旧广场帖(ums_creative_square)、评论与评价(ums_comment)、合作互评(coop_review)、
 * 俱乐部动态及其评论、修改历史(club_post / club_post_comment / club_post_revision);已发布主题与模板保留,只清抄在行上的
 * 作者登录名(cms_topic / cms_member_template / cms_template_library 的 create_by/update_by)与创作者名片。说明见
 * docs/api/deregistration-public-content.md。
 *
 * <p>开关 {@link #SWITCH} 默认关;关着时两个入口都直接返回,一行不动。照片文件由 {@link AccountMediaErasureService#collect}
 * 在清行之前按同一开关排队。
 *
 * <ul>
 *   <li>{@link #erase}:只由 {@link AccountFootprintEraser#erase} 在单账号注销事务内调用,本人与并入本人的账号各一次;
 *       任一步失败整笔注销回滚并转 FAILED,与相邻步骤相同。</li>
 *   <li>{@link #releaseHeld}:定时作业调用,可重复。注销时有未结审核/举报单(audit_task status 0/3)的行先留证
 *       (del_flag=3,不公开,内容只给后台看),结案后在这里清空。</li>
 * </ul>
 *
 * <p>表不存在 = 没有数据可清,跳过该步;其余错误照常抛出。
 */
@Component
public class AccountPublicContentEraser {
    private static final Logger log = LoggerFactory.getLogger(AccountPublicContentEraser.class);
    public static final String SWITCH = "chengyin.deregistration.erase-public-content.enabled";
    static final int RELEASE_BATCH = 200;
    private static final String AUDIT = "audit_task";

    @Value("${" + SWITCH + ":false}")
    private boolean enabled;

    @Autowired private AccountDeregistrationMapper deregistrationMapper;
    @Autowired private UmsCreativeSquareMapper squareMapper;
    @Autowired private UmsCommentMapper commentMapper;
    @Autowired private CoopReviewMapper coopReviewMapper;
    @Autowired private ClubPostMapper clubPostMapper;
    @Autowired private ClubPostCommentMapper clubPostCommentMapper;
    @Autowired private ClubPostRevisionMapper clubPostRevisionMapper;
    @Autowired private CmsTopicMapper topicMapper;
    @Autowired private CmsMemberTemplateMapper memberTemplateMapper;
    @Autowired private CmsTemplateLibraryMapper templateLibraryMapper;
    @Autowired private CreatorProfileMapper creatorProfileMapper;
    @Autowired private PlatformTransactionManager transactionManager;

    public boolean enabled() {
        return enabled;
    }

    /** 必须在注销事务内、照片文件排队之后调用。可重复执行。 */
    public void erase(Long memberId) {
        if (!enabled) return;
        Date now = new Date();
        List<Step> steps = new ArrayList<>();
        steps.add(new Step(id -> {
            squareMapper.holdForErasureByMember(id, now);
            squareMapper.eraseByMember(id, now);
        }, "ums_creative_square", AUDIT));
        steps.add(new Step(id -> {
            commentMapper.holdForErasureByMember(id, now);
            commentMapper.eraseToRatingShellByMember(id, now);
            commentMapper.eraseByMember(id, now);
        }, "ums_comment", AUDIT));
        steps.add(new Step(coopReviewMapper::eraseByFromMember, "coop_review"));
        steps.add(new Step(id -> {
            // 计数先减:减的是本人仍公开、马上不公开的评论与转发
            clubPostMapper.subtractCommentsOfMember(id);
            clubPostMapper.subtractRepostsOfMember(id);
            clubPostMapper.cancelRepostsByMember(id);
            clubPostCommentMapper.holdForErasureByMember(id, now);
            clubPostCommentMapper.eraseByMember(id);
            clubPostMapper.holdForErasureByMember(id, now);
            clubPostRevisionMapper.eraseByAuthor(id); // 帖子断开作者之前,按作者找到它的修改历史
            clubPostMapper.eraseByAuthor(id, now);
        }, "club_post", "club_post_comment", "club_post_revision", "club_post_repost", AUDIT));
        // 别人还要用的已发布作品(主题、模板)保留;只清抄在行上的作者登录名与创作者名片。读取时的作者显示见 DeletedAuthors。
        steps.add(new Step(topicMapper::eraseAuthorLoginNamesByMember, "cms_topic"));
        steps.add(new Step(memberTemplateMapper::eraseAuthorLoginNamesByMember, "cms_member_template"));
        steps.add(new Step(templateLibraryMapper::eraseAuthorLoginNamesByMember, "cms_template_library"));
        steps.add(new Step(creatorProfileMapper::eraseByMember, "creator_profile"));
        Set<String> existing = existing(steps);
        for (Step step : steps) {
            if (existing.containsAll(step.tables)) {
                step.action.accept(memberId);
            } else {
                log.info("注销公开内容清除:当前库没有所需表,跳过 tables={}", step.tables);
            }
        }
    }

    /** 留证行结案后补清。每张表一个小事务、每轮最多 {@link #RELEASE_BATCH} 行;返回本轮清空的行数。 */
    public int releaseHeld(Date now) {
        if (!enabled) return 0;
        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        Set<String> existing = existing(List.of(new Step(id -> { }, "ums_creative_square", "ums_comment", "club_post",
                "club_post_comment", "club_post_revision", AUDIT)));
        if (!existing.contains(AUDIT)) return 0;
        int erased = 0;
        erased += release(tx, existing, "ums_creative_square", squareMapper::selectReleasedHoldIds,
                (ids, at) -> squareMapper.eraseHeldForErasure(ids, at), now);
        erased += release(tx, existing, "ums_comment", commentMapper::selectReleasedHoldIds,
                (ids, at) -> commentMapper.eraseHeldForErasure(ids, at), now);
        erased += release(tx, existing, "club_post_comment", clubPostCommentMapper::selectReleasedHoldIds,
                (ids, at) -> clubPostCommentMapper.eraseHeldForErasure(ids, at), now);
        if (existing.contains("club_post_revision")) {
            erased += release(tx, existing, "club_post", clubPostMapper::selectReleasedHoldIds, (ids, at) -> {
                clubPostRevisionMapper.eraseByPostIds(ids);
                return clubPostMapper.eraseHeldForErasure(ids, at);
            }, now);
        }
        if (erased > 0) log.info("注销公开内容清除:结案后补清留证行 rows={}", erased);
        return erased;
    }

    private int release(TransactionTemplate tx, Set<String> existing, String table, IntFunction<List<Long>> select,
            BiFunction<List<Long>, Date, Integer> erase, Date now) {
        if (!existing.contains(table)) return 0;
        Integer changed = tx.execute(status -> {
            List<Long> ids = select.apply(RELEASE_BATCH);
            return ids == null || ids.isEmpty() ? 0 : erase.apply(ids, now);
        });
        return changed == null ? 0 : changed;
    }

    private Set<String> existing(List<Step> steps) {
        Set<String> wanted = new LinkedHashSet<>();
        for (Step step : steps) wanted.addAll(step.tables);
        Set<String> found = new HashSet<>();
        for (String table : deregistrationMapper.selectExistingTables(wanted)) {
            found.add(table.toLowerCase(Locale.ROOT));
        }
        return found;
    }

    private static final class Step {
        private final LongConsumer action;
        private final List<String> tables;

        private Step(LongConsumer action, String... tables) {
            this.action = action;
            this.tables = Arrays.asList(tables);
        }
    }
}
