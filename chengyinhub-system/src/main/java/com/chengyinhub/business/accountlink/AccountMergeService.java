package com.chengyinhub.business.accountlink;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.accountlink.AccountMergeRules.Action;
import com.chengyinhub.business.accountlink.mapper.AccountLinkMapper;
import com.chengyinhub.business.accountlink.mapper.AccountLinkReviewMapper;
import com.chengyinhub.business.accountlink.mapper.AccountMergeMapper;
import com.chengyinhub.business.domain.MemberGrowth;
import com.chengyinhub.business.domain.PlayerGrowth;
import com.chengyinhub.business.mapper.MemberGrowthMapper;
import com.chengyinhub.business.mapper.PlayerGrowthMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.support.MakerCheckerGuard;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Date;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;

/**
 * 客服合并两个都有内容的账号：只读预览 → 提交 → 另一人复核执行。
 *
 * <p>入口只有本人短信验证后产生的申请；调用方只能选保留哪一方，不能传会员号。
 * 哪些列转移、留下或拦截由 {@link AccountMergeRules} 的清单决定，清单之外的列一律拦截。</p>
 *
 * <p>退款仍回原支付：微信支付按报名单/订单号找回已验签的支付事实，用原 transaction_id 退款，不读会员；
 * 虚拟支付退款要用付款人的小程序 openid，它按 member_id 现查，所以报名单与 openid 必须转到同一个账号——
 * 两边各有不同 openid 时会因标识冲突被拦截，只有一边有时由 moveSignIn 一起转过去。</p>
 */
@Service
public class AccountMergeService {
    private static final Logger log = LoggerFactory.getLogger(AccountMergeService.class);
    static final String REQUESTER = "REQUESTER";
    static final String PHONE_HOLDER = "PHONE_HOLDER";
    private static final String BOTH = "BOTH";
    /** 一行里同时出现两个账号就是「同一订单」，例如买家与领取人。 */
    private static final Set<String> ORDER_KINDS = Set.of("报名与票", "订单", "礼品权益");
    private static final String POINTS = "ums_member_points_detail.member_id";
    private static final Pattern IDENTIFIER = Pattern.compile("[A-Za-z0-9_]+");
    private static final int COUNT_BATCH = 40;
    private static final int WRITE_BATCH = 200;
    private static final String CHANGED = "资料已变化，请重新预览并提交";
    private static final String CLOSED = "申请不存在、已关闭或已过期";

    private final AccountLinkService links;
    private final AccountLinkReviewService reviewService;
    private final AccountLinkReviewMapper reviews;
    private final AccountLinkMapper members;
    private final AccountMergeMapper mapper;
    private final UmsMemberMapper memberMapper;
    private final MemberGrowthMapper expMapper;
    private final PlayerGrowthMapper growthMapper;
    private final AccountDataInspector inspector;
    private final PiiCryptoService crypto;

    public AccountMergeService(AccountLinkService links, AccountLinkReviewService reviewService,
                               AccountLinkReviewMapper reviews, AccountLinkMapper members, AccountMergeMapper mapper,
                               UmsMemberMapper memberMapper, MemberGrowthMapper expMapper,
                               PlayerGrowthMapper growthMapper, AccountDataInspector inspector, PiiCryptoService crypto) {
        this.links = links;
        this.reviewService = reviewService;
        this.reviews = reviews;
        this.members = members;
        this.mapper = mapper;
        this.memberMapper = memberMapper;
        this.expMapper = expMapper;
        this.growthMapper = growthMapper;
        this.inspector = inspector;
        this.crypto = crypto;
    }

    /** 只读。keepSide 为空时按建议（持有手机号的一方）预览。 */
    public MergePreview preview(Long reviewId, String keepSide) {
        AccountLinkReview review = requirePending(reviewId);
        String side = StringUtils.isEmpty(keepSide)
                ? Objects.requireNonNullElse(review.getKeepSide(), PHONE_HOLDER) : keepSide;
        requireSide(side);
        return inspect(review, side, false).preview;
    }

    /** 提交复核：指纹必须与此刻重新核对的结果一致，且没有拦截项。 */
    public void prepare(Long reviewId, String keepSide, String fingerprint, String operator) {
        AccountLinkReview review = requirePending(reviewId);
        MakerCheckerGuard.requireActor(operator, "operator");
        requireSide(keepSide);
        MergePreview preview = inspect(review, keepSide, false).preview;
        if (!preview.blocks().isEmpty()) {
            throw new ServiceException("有拦截项，不能提交");
        }
        if (!preview.fingerprint().equals(fingerprint)
                || reviews.prepare(reviewId, keepSide, fingerprint, operator) != 1) {
            throw new ServiceException(CHANGED);
        }
    }

    /** 复核并执行。复核人不能是提交人；执行前在锁内重新核对，任何变化都不写。 */
    public void approve(Long reviewId, String fingerprint, String operator) {
        AccountLinkReview review = requirePending(reviewId);
        requireApprovable(review, fingerprint, operator);
        // 先只读核对一遍：已经变化的就不必让两个账号白白退出登录
        MergePreview current = inspect(review, review.getKeepSide(), false).preview;
        if (!current.blocks().isEmpty() || !current.fingerprint().equals(fingerprint)) {
            throw new ServiceException(CHANGED);
        }
        String refusal = links.mutateMembers(
                List.of(review.getRequesterMemberId(), review.getOtherMemberId()),
                () -> run(reviewId, review, fingerprint, operator),
                () -> AccountLinkOutcome.BUSY.getMessage());
        if (!refusal.isEmpty()) {
            throw new ServiceException(refusal);
        }
        log.info("客服账号合并完成: review={}", reviewId);
    }

    /** 在事务与两个账号的会话门闩内。返回空串表示已完成，否则是拒绝原因且没有任何写入。 */
    private String run(Long reviewId, AccountLinkReview observed, String fingerprint, String operator) {
        // 第一条语句锁会员行：之后的普通读才能看到加锁前刚提交的数据。
        Plan plan = inspect(observed, observed.getKeepSide(), true);
        AccountLinkReview locked = reviews.selectByIdForUpdate(reviewId);
        if (locked == null || !AccountLinkReview.PREPARED.equals(locked.getStatus())) {
            return CLOSED;
        }
        if (!plan.preview.blocks().isEmpty() || !plan.preview.fingerprint().equals(fingerprint)
                || !observed.getKeepSide().equals(locked.getKeepSide())) {
            return CHANGED;
        }
        move(reviewId, plan);
        links.moveSignIn(observed.getRequesterMemberId(), plan.survivor, plan.closed);
        // 复核人不同于提交人在 SQL 里再判一次
        requireOne(reviews.complete(reviewId, fingerprint, operator));
        return "";
    }

    // ---- 核对 ----

    private Plan inspect(AccountLinkReview review, String keepSide, boolean lock) {
        Set<Long> ids = new TreeSet<>(List.of(review.getRequesterMemberId(), review.getOtherMemberId()));
        List<AccountLinkMember> rows = lock ? members.selectMembersForUpdate(ids) : members.selectMembers(ids);
        if (rows.size() != 2) {
            throw new ServiceException("账号不存在，不能合并");
        }
        AccountLinkMember requester = rows.get(0).getId().equals(review.getRequesterMemberId()) ? rows.get(0) : rows.get(1);
        AccountLinkMember holder = requester == rows.get(0) ? rows.get(1) : rows.get(0);
        Plan plan = new Plan();
        plan.survivor = REQUESTER.equals(keepSide) ? requester : holder;
        plan.closed = REQUESTER.equals(keepSide) ? holder : requester;

        Set<MergePreview.Block> blocks = new LinkedHashSet<>();
        checkAccounts(review, requester, holder, ids, lock, blocks);
        List<MemberColumn> all = inspector.allColumns();
        // 邀请人存在 ums_member 的字符串列里，不属于上面两类列
        all.add(new MemberColumn("ums_member", "invite_user_id"));
        Set<String> tables = new TreeSet<>();
        all.forEach(column -> tables.add(column.getTableName()));
        for (AccountLinkMember member : List.of(requester, holder)) {
            String account = member == requester ? REQUESTER : PHONE_HOLDER;
            mapper.selectBlockers(tables, member.getId()).forEach(reason -> blocks.add(new MergePreview.Block(account, reason)));
        }
        if (tables.contains("platform_pass_membership")
                && mapper.countActivePasses(requester.getId(), holder.getId()) == 2) {
            blocks.add(new MergePreview.Block(BOTH, "两个账号都有生效中的通行证，合并会损失重叠的天数"));
        }

        Map<List<String>, long[]> contents = new LinkedHashMap<>();
        StringBuilder facts = new StringBuilder();
        Set<String> present = countRows(all, plan, requester, blocks, contents);
        plan.columns = describe(all);
        String closedId = String.valueOf(plan.closed.getId());
        String survivorId = String.valueOf(plan.survivor.getId());
        for (MergeColumn column : plan.columns) {
            if (!present.contains(column.key())) {
                plan.moves.put(column, 0L);
                continue;
            }
            AccountMergeRules.Rule rule = column.rule();
            MergeRows found = mapper.summarize(column, closedId, survivorId);
            facts.append(column.key()).append(':').append(found.getTotal()).append(':').append(found.getStays())
                    .append(':').append(found.getChecksum()).append('\n');
            plan.moves.put(column, found.getTotal() - found.getStays());
            if (rule.action() == Action.MOVE && found.getStays() > 0 && !column.isInvitee()) {
                blocks.add(new MergePreview.Block(BOTH, "两个账号在同一项里都有记录，不能合成一条：" + rule.kind()));
            }
            long[] count = contents.computeIfAbsent(List.of(rule.kind(), rule.reason()), key -> new long[2]);
            count[0] += found.getTotal() - found.getStays();
            count[1] += found.getStays();
        }
        checkPairs(plan, closedId, survivorId, blocks);
        checkPoints(plan, closedId, survivorId, requester, blocks);

        for (AccountLinkMember member : List.of(requester, holder)) {
            facts.append(member.getId()).append(':').append(member.getPoint()).append(':')
                    .append(present(member.getPhone())).append(present(member.getWxOpenId()))
                    .append(present(member.getAppOpenId())).append(present(member.getUnionId()))
                    .append(present(member.getAppleId())).append('\n');
        }
        MergeGrowth growth = mapper.selectGrowth(plan.survivor.getId());
        facts.append(growth.getExp()).append(':').append(growth.getCheckins()).append(':').append(growth.getMileage())
                .append(':').append(growth.getStreak()).append('\n');
        facts.append(blocks);
        List<MergePreview.Content> lines = new ArrayList<>();
        contents.forEach((key, count) -> lines.add(new MergePreview.Content(key.get(0), count[0], count[1], key.get(1))));
        plan.preview = new MergePreview(review, keepSide, PHONE_HOLDER, view(requester), view(holder), lines,
                List.copyOf(blocks), points(plan.survivor) + plan.movingPoints,
                sha256(review.getId() + ":" + keepSide + "\n" + facts));
        return plan;
    }

    private void checkAccounts(AccountLinkReview review, AccountLinkMember requester, AccountLinkMember holder,
                               Set<Long> ids, boolean lock, Set<MergePreview.Block> blocks) {
        for (AccountLinkMember member : List.of(requester, holder)) {
            String account = member == requester ? REQUESTER : PHONE_HOLDER;
            if (!member.isActive()) {
                blocks.add(new MergePreview.Block(account, "账号已冻结或已删除"));
            }
            if (AccountLinkService.deregistering(member)) {
                blocks.add(new MergePreview.Block(account, "账号正在申请注销"));
            }
            if (!"player".equals(member.getRole()) || !Long.valueOf(1L).equals(member.getUserType())) {
                blocks.add(new MergePreview.Block(account, "账号是商家或俱乐部身份"));
            }
            if (StringUtils.isNotEmpty(member.getPhone())) {
                List<Long> holders = lock ? members.selectIdsByPhoneForUpdate(member.getPhone())
                        : members.selectIdsByPhone(member.getPhone());
                if (!ids.containsAll(holders)) {
                    blocks.add(new MergePreview.Block(account, "该手机号下还有其他账号"));
                }
            }
        }
        if (AccountLinkService.identifiersConflict(requester, holder)) {
            blocks.add(new MergePreview.Block(BOTH, "两个账号有同类但不同的登录标识，无法合到一个账号"));
        }
        if (!Objects.equals(crypto.blindIndex(holder.getPhone()), reviews.selectPhoneHash(review.getId()))) {
            blocks.add(new MergePreview.Block(PHONE_HOLDER, "手机号在申请之后变过，请让本人重新验证"));
        }
    }

    /** 逐列计数：STAY 只数停用账号；BLOCK 与未分类的列两个账号都不能有。返回停用账号有数据的列。 */
    private Set<String> countRows(List<MemberColumn> all, Plan plan, AccountLinkMember requester,
                                  Set<MergePreview.Block> blocks, Map<List<String>, long[]> contents) {
        Set<String> present = new TreeSet<>();
        Map<String, AccountMergeRules.Rule> rules = new LinkedHashMap<>();
        for (MemberColumn column : all) {
            requireIdentifier(column.getTableName());
            requireIdentifier(column.getColumnName());
            rules.put(column.key(), AccountMergeRules.of(column));
        }
        for (AccountLinkMember member : List.of(plan.closed, plan.survivor)) {
            // 保留账号只需要查会拦截的列
            List<MemberColumn> columns = member == plan.closed ? all
                    : all.stream().filter(column -> rules.get(column.key()).action() == Action.BLOCK).toList();
            for (int from = 0; from < columns.size(); from += COUNT_BATCH) {
                for (MergeRows row : mapper.countRows(columns.subList(from, Math.min(from + COUNT_BATCH, columns.size())),
                        String.valueOf(member.getId()))) {
                    AccountMergeRules.Rule rule = rules.get(row.getName());
                    if (row.getTotal() == 0) {
                        continue;
                    }
                    if (member == plan.closed) {
                        present.add(row.getName());
                    }
                    if (rule.action() == Action.BLOCK) {
                        blocks.add(new MergePreview.Block(member == requester ? REQUESTER : PHONE_HOLDER,
                                rule.kind() + "：" + rule.reason()));
                    } else if (rule.action() == Action.STAY) {
                        contents.computeIfAbsent(List.of(rule.kind(), rule.reason()), key -> new long[2])[1] += row.getTotal();
                    }
                }
            }
        }
        return present;
    }

    private void checkPairs(Plan plan, String closedId, String survivorId, Set<MergePreview.Block> blocks) {
        for (MergeColumn column : plan.columns) {
            if (!ORDER_KINDS.contains(column.rule().kind())) {
                continue;
            }
            for (String other : column.getPairColumns()) {
                if (column.getColumn().compareTo(other) < 0
                        && mapper.countPairRows(column.getTable(), column.getColumn(), other, closedId, survivorId) > 0) {
                    blocks.add(new MergePreview.Block(BOTH, "两个账号在同一笔订单里：" + column.rule().kind()));
                }
            }
        }
    }

    private void checkPoints(Plan plan, String closedId, String survivorId, AccountLinkMember requester,
                             Set<MergePreview.Block> blocks) {
        for (AccountLinkMember member : List.of(plan.survivor, plan.closed)) {
            if (points(member) != mapper.sumPointLedger(member.getId())) {
                blocks.add(new MergePreview.Block(member == requester ? REQUESTER : PHONE_HOLDER,
                        "积分余额与流水不一致，请先核对"));
            }
        }
        for (MergeColumn column : plan.columns) {
            if (POINTS.equals(column.key())) {
                plan.movingPoints = mapper.sumMovingPoints(column, closedId, survivorId);
            }
        }
        if (points(plan.survivor) + plan.movingPoints < 0) {
            blocks.add(new MergePreview.Block(BOTH, "合并后积分为负，请先核对"));
        }
    }

    /** 给每个要转移的列配上主键、唯一键与自动时间列。 */
    private List<MergeColumn> describe(List<MemberColumn> all) {
        Map<String, List<MergeColumn>> byTable = new LinkedHashMap<>();
        for (MemberColumn column : all) {
            AccountMergeRules.Rule rule = AccountMergeRules.of(column);
            if (rule.action() == Action.MOVE || rule.action() == Action.MERGE) {
                byTable.computeIfAbsent(column.getTableName(), key -> new ArrayList<>()).add(new MergeColumn(column, rule));
            }
        }
        Set<String> generated = new TreeSet<>();
        for (MergeRows row : mapper.selectTableColumns(byTable.keySet())) {
            requireIdentifier(row.getTableName());
            requireIdentifier(row.getColumnName());
            if (row.isGenerated()) {
                generated.add(row.getTableName() + "." + row.getColumnName());
            }
            for (MergeColumn column : byTable.get(row.getTableName())) {
                column.getColumns().add(row.getColumnName());
                if (row.isAutoTime()) {
                    column.getAutoTimeColumns().add(row.getColumnName());
                }
            }
        }
        Map<String, Map<String, List<String>>> keys = new LinkedHashMap<>();
        for (MergeRows row : mapper.selectUniqueKeys(byTable.keySet())) {
            keys.computeIfAbsent(row.getTableName(), key -> new LinkedHashMap<>())
                    .computeIfAbsent(row.getName(), key -> new ArrayList<>()).add(row.getColumnName());
        }
        List<MergeColumn> columns = new ArrayList<>();
        byTable.forEach((table, list) -> {
            for (MergeColumn column : list) {
                keys.getOrDefault(table, Map.of()).forEach((name, parts) -> {
                    if ("PRIMARY".equals(name)) {
                        column.getPrimaryKey().addAll(parts);
                    } else if (parts.contains(column.getColumn())) {
                        column.getUniqueKeys().add(parts.stream().filter(part -> !part.equals(column.getColumn())).toList());
                    }
                });
                // 没有主键就无法逐行留痕；主键含会员号的行改了就找不回
                if (column.getPrimaryKey().isEmpty() || column.getPrimaryKey().contains(column.getColumn())
                        || generated.contains(column.key())) {
                    throw new ServiceException("账号数据核对不可用");
                }
                if (column.rule().option("key") != null) {
                    column.getUniqueKeys().add(List.of(column.rule().option("key").split(",")));
                }
                list.stream().filter(other -> other != column)
                        .forEach(other -> column.getPairColumns().add(other.getColumn()));
                columns.add(column);
            }
        });
        return columns;
    }

    // ---- 写入 ----

    private void move(Long reviewId, Plan plan) {
        String closedId = String.valueOf(plan.closed.getId());
        String survivorId = String.valueOf(plan.survivor.getId());
        // 先取完全部主键再写：边取边写会把刚转来的行当成保留账号原有的
        Map<MergeColumn, List<String>> keys = new LinkedHashMap<>();
        for (MergeColumn column : plan.columns) {
            List<String> moving = plan.moves.get(column) == 0 ? List.of()
                    : mapper.selectMovingKeys(column, closedId, survivorId);
            requireCount(moving.size(), plan.moves.get(column));
            keys.put(column, moving);
        }
        MergeGrowth survivorGrowth = mapper.selectGrowth(plan.survivor.getId());
        MergeGrowth closedGrowth = mapper.selectGrowth(plan.closed.getId());
        keys.forEach((column, moving) -> {
            for (int from = 0; from < moving.size(); from += WRITE_BATCH) {
                List<String> batch = moving.subList(from, Math.min(from + WRITE_BATCH, moving.size()));
                requireCount(mapper.insertChanges(reviewId, column, batch, plan.closed.getId()), batch.size());
                List<List<Object>> values = batch.stream().map(key -> (List<Object>) JSON.parseArray(key)).toList();
                requireCount(mapper.moveRows(column, values, closedId, survivorId), batch.size());
            }
        });
        movePoints(reviewId, plan);
        addGrowth(reviewId, plan, survivorGrowth, closedGrowth);
    }

    private void movePoints(Long reviewId, Plan plan) {
        if (plan.movingPoints != 0) {
            changePoint(reviewId, plan.closed, -plan.movingPoints);
            changePoint(reviewId, plan.survivor, plan.movingPoints);
        }
        for (AccountLinkMember after : members.selectMembers(List.of(plan.closed.getId(), plan.survivor.getId()))) {
            boolean survivor = after.getId().equals(plan.survivor.getId());
            long expected = survivor ? points(plan.survivor) + plan.movingPoints : points(plan.closed) - plan.movingPoints;
            requireCount(points(after), expected);
            requireCount(mapper.sumPointLedger(after.getId()), expected);
        }
    }

    private void changePoint(Long reviewId, AccountLinkMember member, long change) {
        requireOne(mapper.insertValueChange(reviewId, "ums_member", "point", member.getId(), member.getId(),
                String.valueOf(points(member))));
        requireOne(memberMapper.addPoints(member.getId(), Math.toIntExact(change)));
    }

    /** 只有两边都有成长行时才相加；只有停用账号有时，那一行已经整行转走。 */
    private void addGrowth(Long reviewId, Plan plan, MergeGrowth survivor, MergeGrowth closed) {
        Long survivorId = plan.survivor.getId();
        if (survivor.getExpRowId() != null && closed.getExpRowId() != null && number(closed.getExp()) > 0) {
            recordOld(reviewId, "member_growth", "exp_value", survivor.getExpRowId(), survivorId, survivor.getExp());
            recordOld(reviewId, "member_growth", "exp_value", closed.getExpRowId(), plan.closed.getId(), closed.getExp());
            MemberGrowth added = new MemberGrowth();
            added.setMemberId(survivorId);
            added.setExpValue(closed.getExp().intValue());
            added.setLastActiveTime(new Date());
            added.setUpdateTime(added.getLastActiveTime());
            requireOne(expMapper.updateMemberGrowthReward(added));
            requireOne(expMapper.deductExp(plan.closed.getId(), closed.getExp().intValue()));
        }
        if (survivor.getGrowthRowId() == null || closed.getGrowthRowId() == null) {
            return;
        }
        Long rowId = survivor.getGrowthRowId();
        recordOld(reviewId, "player_growth", "level", rowId, survivorId, survivor.getLevel());
        recordOld(reviewId, "player_growth", "total_checkins", rowId, survivorId, survivor.getCheckins());
        recordOld(reviewId, "player_growth", "total_mileage", rowId, survivorId, survivor.getMileage());
        recordOld(reviewId, "player_growth", "streak_days", rowId, survivorId, survivor.getStreak());
        recordOld(reviewId, "player_growth", "last_checkin_date", rowId, survivorId, survivor.getLastCheckin());
        PlayerGrowth merged = new PlayerGrowth();
        merged.setMemberId(survivorId);
        LocalDate last = survivor.getLastCheckin();
        LocalDate other = closed.getLastCheckin();
        if (other != null && (last == null || other.isAfter(last))) {
            merged.setStreakDays(closed.getStreak());
            merged.setLastCheckinDate(java.sql.Date.valueOf(other));
        } else if (other != null && other.isEqual(last)) {
            merged.setStreakDays((int) Math.max(number(survivor.getStreak()), number(closed.getStreak())));
        }
        int checkins = (int) (number(survivor.getCheckins()) + number(closed.getCheckins()));
        merged.setTotalCheckins(checkins);
        merged.setTotalMileage(Objects.requireNonNullElse(survivor.getMileage(), BigDecimal.ZERO)
                .add(Objects.requireNonNullElse(closed.getMileage(), BigDecimal.ZERO)));
        // 与 PlayerProgressionServiceImpl.levelFor 同一口径
        merged.setLevel(checkins / 5 + 1);
        merged.setUpdateTime(new Date());
        requireOne(growthMapper.updatePlayerGrowth(merged));
    }

    private void recordOld(Long reviewId, String table, String column, Long rowId, Long memberId, Object value) {
        requireOne(mapper.insertValueChange(reviewId, table, column, rowId, memberId,
                value == null ? null : value.toString()));
    }

    // ---- 小工具 ----

    private AccountLinkReview requirePending(Long reviewId) {
        reviewService.requireEnabled();
        AccountLinkReview review = reviews.selectById(reviewId);
        if (review == null || !review.isPending()) {
            throw new ServiceException(CLOSED);
        }
        return review;
    }

    private static void requireApprovable(AccountLinkReview review, String fingerprint, String operator) {
        if (!AccountLinkReview.PREPARED.equals(review.getStatus())) {
            throw new ServiceException("申请还没有提交复核");
        }
        try {
            MakerCheckerGuard.requireDistinct(review.getPreparedBy(), operator);
        } catch (IllegalStateException | IllegalArgumentException samePerson) {
            throw new ServiceException("复核人不能与提交人为同一人");
        }
        if (!review.getFingerprint().equals(fingerprint)) {
            throw new ServiceException(CHANGED);
        }
    }

    private static void requireSide(String keepSide) {
        if (!REQUESTER.equals(keepSide) && !PHONE_HOLDER.equals(keepSide)) {
            throw new ServiceException("请选择保留哪个账号");
        }
    }

    private static void requireIdentifier(String name) {
        if (!IDENTIFIER.matcher(name).matches()) {
            throw new ServiceException("账号数据核对不可用");
        }
    }

    private static void requireOne(int rows) {
        requireCount(rows, 1);
    }

    private static void requireCount(long actual, long expected) {
        if (actual != expected) {
            throw new IllegalStateException("账号合并写入未确认");
        }
    }

    private static MergePreview.Account view(AccountLinkMember member) {
        return new MergePreview.Account(member.getId(), PiiCryptoService.maskPhone(member.getPhone()),
                StringUtils.isNotEmpty(member.getWxOpenId()), StringUtils.isNotEmpty(member.getAppOpenId()),
                StringUtils.isNotEmpty(member.getAppleId()), points(member));
    }

    private static long points(AccountLinkMember member) {
        return member.getPoint() == null ? 0L : member.getPoint();
    }

    private static long number(Number value) {
        return value == null ? 0L : value.longValue();
    }

    private static char present(String value) {
        return StringUtils.isEmpty(value) ? '0' : '1';
    }

    private static String sha256(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static final class Plan {
        private AccountLinkMember survivor;
        private AccountLinkMember closed;
        private List<MergeColumn> columns;
        private final Map<MergeColumn, Long> moves = new LinkedHashMap<>();
        private long movingPoints;
        private MergePreview preview;
    }
}
