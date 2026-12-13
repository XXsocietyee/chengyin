package com.chengyinhub.web.service.verify;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import java.util.stream.Collectors;

/**
 * 圣诞寻树收尾卡的领取码(2026-12-07,业主:服务端签发、可核验;奖品文案等业主定)。
 *
 * <ul>
 *   <li>签发:玩家本人、已通关(topic_route_session.status=1)、主题是圣诞寻树 → 一个由局身份重算出的码;
 *       再要一次还是同一个码(幂等),不落新行。</li>
 *   <li>核验:商家/店员只读查 —— 码 → 主题、路线、通关日期、是否已领。不回玩家身份。</li>
 *   <li>领取:与据点核销同一道门(当前商家 VERIFY 权限),一局只能领一次;事实落在既有
 *       business_audit_event(唯一键 domain_type+domain_id+action+request_id 兜并发),不建新表。</li>
 * </ul>
 * 签名复用据点核销的既有密钥配置(verify.dyncode-secret,缺省回落 token.secret),不新增任何密钥。
 */
@Service
public class XmasCardClaimApplication {
    static final String DOMAIN = "XMAS_CARD";
    static final String ACTION = "XMAS_CARD_REDEEM";
    static final String TARGET = "ROUTE_SESSION";
    /** 31 个官方主题的种子标记(sql/draft_20261207_xmas_tree_hunt_31_topics.sql);look 线接通前的兜底识别 */
    static final String SEED_MARK = "seed_xmas_tree_hunt_20261207";

    private final TopicRouteSessionMapper routeMapper;
    private final CmsTopicMapper topicMapper;
    private final IMerchantAccessService merchantAccessService;
    private final BusinessAuditEventMapper auditMapper;
    private final String secret;
    /** 可选:只允许这些商家(mms_merchant.id)领取;空 = 任何有核销权限的商家(合作门店未定) */
    private final Set<Long> redeemMerchantIds;

    public XmasCardClaimApplication(TopicRouteSessionMapper routeMapper, CmsTopicMapper topicMapper,
            IMerchantAccessService merchantAccessService, BusinessAuditEventMapper auditMapper,
            @Value("${verify.dyncode-secret:${token.secret}}") String secret,
            @Value("${xmas-card.redeem-merchant-ids:}") String redeemMerchantIds) {
        this.routeMapper = routeMapper;
        this.topicMapper = topicMapper;
        this.merchantAccessService = merchantAccessService;
        this.auditMapper = auditMapper;
        this.secret = secret;
        this.redeemMerchantIds = Arrays.stream(redeemMerchantIds == null ? new String[0] : redeemMerchantIds.split(","))
                .map(String::trim).filter(s -> s.matches("[1-9][0-9]{0,18}")).map(Long::valueOf).collect(Collectors.toSet());
    }

    /** 玩家:为自己这一局通关签发领取码(重复调用返回同一个码)。 */
    public AjaxResult issue(long memberId, Long routeSessionId) {
        if (memberId <= 0) return AjaxResult.error("请先登录");
        if (routeSessionId == null || routeSessionId <= 0) return AjaxResult.error("参数缺失");
        TopicRouteSession run = routeMapper.selectAccessibleById(routeSessionId, memberId);
        if (run == null || !Long.valueOf(memberId).equals(run.getMemberId())) return AjaxResult.error("没有找到这一局");
        if (!Integer.valueOf(TopicRouteSession.STATUS_COMPLETED).equals(run.getStatus())) return AjaxResult.error("走完全程后才有领取码");
        CmsTopic topic = topicMapper.selectCmsTopicById(run.getTopicId());
        if (!isXmasTopic(topic)) return AjaxResult.error("这一局没有圣诞卡");
        String code = XmasCardClaimCode.issue(run.getId(), memberId, run.getTopicId(), secret);
        Map<String, Object> data = facts(code, run, topic);
        data.put("routeSessionId", run.getId());
        return AjaxResult.success(data);
    }

    /** 店员:只读核验,不改任何东西。 */
    public AjaxResult verify(long principalMemberId, String code) {
        if (principalMemberId <= 0) return AjaxResult.error("请先登录");
        MerchantAccessContext access = merchantAccessService.require(principalMemberId, MerchantPermission.VERIFY);
        if (!merchantAllowed(access)) return AjaxResult.error("本店不参与圣诞卡领取");
        Resolved found = resolve(code);
        if (found == null) return AjaxResult.error("领取码无效");
        return AjaxResult.success(facts(XmasCardClaimCode.display(code), found.run, found.topic));
    }

    /** 店员:领取(一局一次)。已领过 → 明说已领,并回原领取时间,不再写第二条。 */
    @Transactional(rollbackFor = Exception.class)
    public AjaxResult redeem(long principalMemberId, String code) {
        if (principalMemberId <= 0) return AjaxResult.error("请先登录");
        MerchantAccessContext access = merchantAccessService.require(principalMemberId, MerchantPermission.VERIFY);
        if (!merchantAllowed(access)) return AjaxResult.error("本店不参与圣诞卡领取");
        Resolved found = resolve(code);
        if (found == null) return AjaxResult.error("领取码无效");
        String requestId = "xmascard-redeem-" + found.run.getId();
        BusinessAuditEvent prior = auditMapper.selectByDomainActionRequestForUpdate(DOMAIN, found.run.getId(), ACTION, requestId);
        String display = XmasCardClaimCode.display(code);
        if (prior != null) return alreadyRedeemed(display, found, prior);

        Date now = new Date();
        BusinessAuditEvent audit = new BusinessAuditEvent();
        audit.setDomainType(DOMAIN);
        audit.setDomainId(found.run.getId());
        audit.setOwnerMemberId(access.getOwnerMemberId());
        audit.setActorType("MEMBER");
        audit.setActorMemberId(principalMemberId);
        audit.setActorRoleCode(access.getRoleCode());
        audit.setAction(ACTION);
        audit.setTargetType(TARGET);
        audit.setTargetId(found.run.getId());
        audit.setRelationId(found.run.getMemberId());
        audit.setBeforeJson("{\"redeemed\":false}");
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("redeemed", true);
        after.put("topicId", found.run.getTopicId());
        after.put("merchantId", access.getMerchantId());
        audit.setAfterJson(JSON.toJSONString(after));
        audit.setRequestId(requestId);
        audit.setCreateTime(now);
        try {
            if (auditMapper.insertBusinessAuditEvent(audit) != 1) throw new IllegalStateException("圣诞卡领取记录写入失败");
        } catch (DuplicateKeyException concurrent) {
            // 两个店员同时扫同一张:唯一键挡下后到者,按已领处理(先到者的那条才是事实)
            BusinessAuditEvent winner = auditMapper.selectByDomainActionRequestForUpdate(DOMAIN, found.run.getId(), ACTION, requestId);
            return alreadyRedeemed(display, found, winner);
        }
        Map<String, Object> data = facts(display, found.run, found.topic, audit);
        return AjaxResult.success("领取成功", data);
    }

    private AjaxResult alreadyRedeemed(String display, Resolved found, BusinessAuditEvent prior) {
        Map<String, Object> data = facts(display, found.run, found.topic, prior);
        data.put("alreadyRedeemed", true);
        AjaxResult result = AjaxResult.error("这张卡已经领过了");
        result.put("data", data);
        return result;
    }

    /* ---------- 全国的圣诞树(业主 2026-12-13):点亮一棵树、树下留一句祝福换一句别城的、两个结局各多少人 ----------
       事实一样落在 business_audit_event(唯一键 domain_type+domain_id+action+request_id 去重),不建新表。domain_id = 这一局。 */
    static final String TREE = "XMAS_TREE";
    static final String WISH = "XMAS_WISH";
    static final String ENDING = "XMAS_ENDING";
    static final int WISH_MAX = 40;
    private static final long PULSE_TTL_MS = 60_000L;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.chengyinhub.business.mapper.CmsTopicNodeMapper nodeMapper;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.chengyinhub.business.service.IWxContentSecurityService contentSecurity;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.chengyinhub.business.service.IUmsMemberService memberService;
    private volatile Map<String, Object> pulseCache;
    private volatile long pulseAt;
    private final java.util.Random random = new java.security.SecureRandom();

    /** 玩家在这一局拍下 / 路过一棵树:记一次点亮(同一局同一棵树只算一次)。 */
    public AjaxResult lightTree(long memberId, Long routeSessionId, Long nodeId) {
        Mine mine = mine(memberId, routeSessionId);
        if (mine.error != null) return mine.error;
        if (nodeId == null || nodeId <= 0 || nodeMapper == null) return AjaxResult.error("参数缺失");
        com.chengyinhub.business.domain.CmsTopicNode node = nodeMapper.selectCmsTopicNodeById(nodeId);
        if (node == null || !mine.run.getTopicId().equals(node.getTopicId())) return AjaxResult.error("这棵树不在这条路线上");
        record(mine, TREE, "XMAS_TREE_LIT", "TOPIC_NODE", nodeId, "xmastree-" + nodeId, null);
        return AjaxResult.success(pulse());
    }

    /** 走完选完:记下跟了哪个幽灵(一局一次,future / past)。 */
    public AjaxResult recordEnding(long memberId, Long routeSessionId, String ending) {
        Mine mine = mine(memberId, routeSessionId);
        if (mine.error != null) return mine.error;
        String kind = "future".equals(ending) ? "FUTURE" : "past".equals(ending) ? "PAST" : null;
        if (kind == null) return AjaxResult.error("参数缺失");
        record(mine, ENDING, "XMAS_ENDING", kind, null, "xmasending-" + mine.run.getId(), null);
        return AjaxResult.success(pulse());
    }

    /** 最后一棵树下留一句祝福(一局一句,过内容安全),换回一句别的城市的玩家留下的。 */
    public AjaxResult leaveWish(long memberId, Long routeSessionId, String text) {
        Mine mine = mine(memberId, routeSessionId);
        if (mine.error != null) return mine.error;
        String clean = text == null ? "" : text.replaceAll("[\\r\\n\\t]+", " ").trim();
        if (clean.isEmpty()) return AjaxResult.error("写一句再放到树下吧");
        if (clean.codePointCount(0, clean.length()) > WISH_MAX) return AjaxResult.error("最多 " + WISH_MAX + " 个字");
        if (contentSecurity != null) {
            com.chengyinhub.business.domain.UmsMember member = memberService == null ? null : memberService.selectUmsMemberById(memberId);
            String refused = contentSecurity.checkText(clean, member == null ? null : member.getWxOpenId());
            if (refused != null) return AjaxResult.error(refused);
        }
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("text", clean);
        record(mine, WISH, "XMAS_WISH", "CITY", cityCode(mine.topic), "xmaswish-" + mine.run.getId(), JSON.toJSONString(after));
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("received", pickWish(memberId, cityCode(mine.topic)));
        return AjaxResult.success(data);
    }

    /** 公开读数:点亮的树(总数 / 今天 / 各城)、两个结局各占多少。缓存一分钟。 */
    public Map<String, Object> pulse() {
        Map<String, Object> cached = pulseCache;
        if (cached != null && System.currentTimeMillis() - pulseAt < PULSE_TTL_MS) return cached;
        Map<String, Object> out = new LinkedHashMap<>();
        Map<String, Object> lit = auditMapper.countXmasTreesLit();
        out.put("trees", number(lit == null ? null : lit.get("total")));
        out.put("today", number(lit == null ? null : lit.get("today")));
        List<Map<String, Object>> byCity = new java.util.ArrayList<>();
        for (Map<String, Object> row : auditMapper.countXmasTreesLitByCity()) {
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("cityCode", String.valueOf(row.get("cityCode")));
            c.put("lit", number(row.get("lit")));
            byCity.add(c);
        }
        out.put("cities", byCity);
        long future = 0, past = 0;
        for (Map<String, Object> row : auditMapper.countXmasEndings()) {
            if ("FUTURE".equals(row.get("ending"))) future = number(row.get("n"));
            else if ("PAST".equals(row.get("ending"))) past = number(row.get("n"));
        }
        out.put("future", future);
        out.put("past", past);
        pulseCache = out;
        pulseAt = System.currentTimeMillis();
        return out;
    }

    /* ---------- 玩家自己的话 + 明年的今天(Lane D,2026-12-14) ----------
       正文不另存:就是这一局留言站的结果(game_runtime_session.state.note,经 IPlayJourneyStoryService.notesOf 读,
       与结局「这一生的档案」同一来源)。这里只在 business_audit_event 记「这一局收好了」与「要明年提醒」两件事,不建新表。 */
    static final String PROMISE = "XMAS_PROMISE";
    static final String KEPT = "XMAS_PROMISE_KEPT";
    static final String REMIND = "XMAS_REMIND";

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.chengyinhub.business.service.IPlayJourneyStoryService storyService;

    /** 收好这一局写下的话;remind = 玩家刚同意了「明年的今天」一次性订阅。都是一局一次,重复调用不变。 */
    public AjaxResult keepPromise(long memberId, Long routeSessionId, boolean remind) {
        Mine mine = mine(memberId, routeSessionId);
        if (mine.error != null) return mine.error;
        if (!Integer.valueOf(TopicRouteSession.STATUS_COMPLETED).equals(mine.run.getStatus())) return AjaxResult.error("走完全程后才能收好这一句");
        if (notesOf(memberId, mine.run).isEmpty()) return AjaxResult.error("这一局还没有写下的话");
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("due", due(mine.run));
        String json = JSON.toJSONString(after);
        record(mine, PROMISE, KEPT, TARGET, mine.run.getId(), "xmaspromise-" + mine.run.getId(), json);
        if (remind) record(mine, PROMISE, REMIND, TARGET, mine.run.getId(), "xmasremind-" + mine.run.getId(), json);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("routeSessionId", mine.run.getId());
        data.put("due", after.get("due"));
        data.put("remind", remind || hasRemind(mine.run.getId()));
        return AjaxResult.success(data);
    }

    /** 我收好的约定(换了手机也在):每局 [{routeSessionId, date, due, city, route, notes:[{title,text}], remind}],新的在前。 */
    public AjaxResult promises(long memberId) {
        if (memberId <= 0) return AjaxResult.error("请先登录");
        List<Map<String, Object>> out = new java.util.ArrayList<>();
        List<BusinessAuditEvent> rows = auditMapper.selectXmasPromises(memberId);
        for (BusinessAuditEvent row : rows == null ? java.util.Collections.<BusinessAuditEvent>emptyList() : rows) {
            if (row == null || row.getDomainId() == null) continue;
            TopicRouteSession run = routeMapper.selectAccessibleById(row.getDomainId(), memberId);
            if (run == null || !Long.valueOf(memberId).equals(run.getMemberId()) || run.getTopicId() == null) continue;
            CmsTopic topic = topicMapper.selectCmsTopicById(run.getTopicId());
            if (!isXmasTopic(topic)) continue;
            List<Map<String, Object>> notes = notesOf(memberId, run);
            if (notes.isEmpty()) continue;
            String[] parts = topic.getName() == null ? new String[0] : topic.getName().split("\\s*·\\s*");
            Map<String, Object> one = new LinkedHashMap<>();
            one.put("routeSessionId", run.getId());
            one.put("date", day(run.getCompletedAt() != null ? run.getCompletedAt() : run.getUpdateTime()));
            one.put("due", due(run));
            one.put("city", parts.length > 1 ? parts[1] : "");
            one.put("route", parts.length > 2 ? String.join(" · ", Arrays.copyOfRange(parts, 2, parts.length)) : "");
            one.put("notes", notes);
            one.put("remind", hasRemind(run.getId()));
            out.add(one);
        }
        return AjaxResult.success(out);
    }

    private List<Map<String, Object>> notesOf(long memberId, TopicRouteSession run) {
        if (storyService == null) return java.util.Collections.emptyList();
        List<Map<String, Object>> notes = storyService.notesOf(memberId, run);
        return notes == null ? java.util.Collections.<Map<String, Object>>emptyList() : notes;
    }

    private boolean hasRemind(Long runId) {
        List<BusinessAuditEvent> rows = auditMapper.selectByTarget(TARGET, runId);
        return rows != null && rows.stream().anyMatch(r -> PROMISE.equals(r.getDomainType()) && REMIND.equals(r.getAction()) && runId.equals(r.getDomainId()));
    }

    /** 明年的今天:走完那天(北京时间)加一年 */
    private static String due(TopicRouteSession run) {
        Date done = run.getCompletedAt() != null ? run.getCompletedAt() : run.getUpdateTime() != null ? run.getUpdateTime() : new Date();
        java.util.Calendar c = java.util.Calendar.getInstance(TimeZone.getTimeZone("Asia/Shanghai"));
        c.setTime(done);
        c.add(java.util.Calendar.YEAR, 1);
        return day(c.getTime());
    }

    private Map<String, Object> pickWish(long memberId, Long myCity) {
        List<BusinessAuditEvent> rows = auditMapper.selectRecentXmasWishes(memberId);
        if (rows == null || rows.isEmpty()) return null;
        List<BusinessAuditEvent> elsewhere = rows.stream().filter(r -> myCity == null || !myCity.equals(r.getTargetId())).collect(Collectors.toList());
        List<BusinessAuditEvent> pool = elsewhere.isEmpty() ? rows : elsewhere;
        BusinessAuditEvent pick = pool.get(random.nextInt(pool.size()));
        JSONObject after;
        try { after = JSON.parseObject(pick.getAfterJson()); } catch (RuntimeException malformed) { return null; }
        if (after == null || after.getString("text") == null) return null;
        Map<String, Object> w = new LinkedHashMap<>();
        w.put("text", after.getString("text"));
        w.put("cityCode", pick.getTargetId() == null ? "" : String.valueOf(pick.getTargetId()));
        return w;
    }

    private void record(Mine mine, String domain, String action, String targetType, Long targetId, String requestId, String afterJson) {
        BusinessAuditEvent e = new BusinessAuditEvent();
        e.setDomainType(domain);
        e.setDomainId(mine.run.getId());
        e.setOwnerMemberId(mine.run.getMemberId());
        e.setActorType("MEMBER");
        e.setActorMemberId(mine.run.getMemberId());
        e.setActorRoleCode("PLAYER");
        e.setAction(action);
        e.setTargetType(targetType);
        e.setTargetId(targetId);
        e.setRelationId(mine.run.getTopicId());
        e.setAfterJson(afterJson);
        e.setRequestId(requestId);
        e.setCreateTime(new Date());
        try {
            auditMapper.insertBusinessAuditEvent(e);
        } catch (DuplicateKeyException already) {
            // 同一局已经记过(重进页面 / 重试):事实不变,照常回读数
        }
    }

    /** 本人的这一局 + 圣诞主题;不对就回错误。 */
    private Mine mine(long memberId, Long routeSessionId) {
        if (memberId <= 0) return new Mine(AjaxResult.error("请先登录"));
        if (routeSessionId == null || routeSessionId <= 0) return new Mine(AjaxResult.error("参数缺失"));
        TopicRouteSession run = routeMapper.selectAccessibleById(routeSessionId, memberId);
        if (run == null || !Long.valueOf(memberId).equals(run.getMemberId()) || run.getTopicId() == null) return new Mine(AjaxResult.error("没有找到这一局"));
        CmsTopic topic = topicMapper.selectCmsTopicById(run.getTopicId());
        if (!isXmasTopic(topic)) return new Mine(AjaxResult.error("这一局不是圣诞颂歌"));
        return new Mine(run, topic);
    }

    private static Long cityCode(CmsTopic topic) {
        String code = topic == null ? null : topic.getCityCode();
        return code != null && code.matches("[1-9][0-9]{0,8}") ? Long.valueOf(code) : null;
    }

    private static long number(Object v) {
        if (v instanceof Number) return ((Number) v).longValue();
        try { return v == null ? 0L : Long.parseLong(String.valueOf(v)); } catch (NumberFormatException e) { return 0L; }
    }

    private static final class Mine {
        final TopicRouteSession run;
        final CmsTopic topic;
        final AjaxResult error;
        Mine(AjaxResult error) { this.run = null; this.topic = null; this.error = error; }
        Mine(TopicRouteSession run, CmsTopic topic) { this.run = run; this.topic = topic; this.error = null; }
    }

    private boolean merchantAllowed(MerchantAccessContext access) {
        return redeemMerchantIds.isEmpty() || (access.getMerchantId() != null && redeemMerchantIds.contains(access.getMerchantId()));
    }

    /** 码 → 局 → 签名核对 → 已通关的圣诞主题;任一步不对都当无效码,不区分原因(不给枚举线索)。 */
    private Resolved resolve(String code) {
        Long sessionId = XmasCardClaimCode.sessionIdOf(code);
        if (sessionId == null) return null;
        TopicRouteSession run = routeMapper.selectById(sessionId);
        if (run == null || run.getMemberId() == null || run.getTopicId() == null
                || !Integer.valueOf(TopicRouteSession.STATUS_COMPLETED).equals(run.getStatus())) return null;
        if (!XmasCardClaimCode.matches(code, run.getId(), run.getMemberId(), run.getTopicId(), secret)) return null;
        CmsTopic topic = topicMapper.selectCmsTopicById(run.getTopicId());
        if (!isXmasTopic(topic)) return null;
        return new Resolved(run, topic);
    }

    private Map<String, Object> facts(String code, TopicRouteSession run, CmsTopic topic) {
        List<BusinessAuditEvent> rows = auditMapper.selectByTarget(TARGET, run.getId());
        BusinessAuditEvent redeemed = rows == null ? null : rows.stream()
                .filter(r -> DOMAIN.equals(r.getDomainType()) && ACTION.equals(r.getAction()) && run.getId().equals(r.getDomainId()))
                .findFirst().orElse(null);
        return facts(code, run, topic, redeemed);
    }

    private Map<String, Object> facts(String code, TopicRouteSession run, CmsTopic topic, BusinessAuditEvent redeemed) {
        String[] parts = topic.getName() == null ? new String[0] : topic.getName().split("\\s*·\\s*");
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("code", code);
        data.put("topicId", run.getTopicId());
        data.put("topicName", topic.getName());
        data.put("city", parts.length > 1 ? parts[1] : "");
        data.put("route", parts.length > 2 ? String.join(" · ", Arrays.copyOfRange(parts, 2, parts.length)) : "");
        data.put("completedDate", day(run.getCompletedAt() != null ? run.getCompletedAt() : run.getUpdateTime()));
        data.put("redeemed", redeemed != null);
        data.put("redeemedAt", redeemed == null ? null : stamp(redeemed.getCreateTime()));
        return data;
    }

    /** 圣诞寻树:look_json 配色 XMAS(looks 线);或 31 个官方主题的种子标记(looks 线接通前)。 */
    static boolean isXmasTopic(CmsTopic topic) {
        if (topic == null) return false;
        if (SEED_MARK.equals(topic.getCreateBy())) return true;
        String look = topic.getLookJson();
        if (look == null || look.isBlank()) return false;
        try {
            JSONObject parsed = JSON.parseObject(look);
            return parsed != null && "XMAS".equalsIgnoreCase(String.valueOf(parsed.get("palette")));
        } catch (RuntimeException malformed) {
            return false;
        }
    }

    private static String day(Date date) {
        if (date == null) return "";
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd");
        f.setTimeZone(TimeZone.getTimeZone("Asia/Shanghai"));
        return f.format(date);
    }

    private static String stamp(Date date) {
        if (date == null) return null;
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd HH:mm");
        f.setTimeZone(TimeZone.getTimeZone("Asia/Shanghai"));
        return f.format(date);
    }

    private static final class Resolved {
        final TopicRouteSession run;
        final CmsTopic topic;
        Resolved(TopicRouteSession run, CmsTopic topic) { this.run = run; this.topic = topic; }
    }
}
