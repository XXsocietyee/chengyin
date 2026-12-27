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
    static final long CAROL_MIN = 9920001L, CAROL_MAX = 9923100L;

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
        return AjaxResult.success(facts(XmasCardClaimCode.display(code), found.run, found.topic, found.treeGift));
    }

    /** 店员:领取(一局一次)。已领过 → 明说已领,并回原领取时间,不再写第二条。 */
    @Transactional(rollbackFor = Exception.class)
    public AjaxResult redeem(long principalMemberId, String code) {
        if (principalMemberId <= 0) return AjaxResult.error("请先登录");
        MerchantAccessContext access = merchantAccessService.require(principalMemberId, MerchantPermission.VERIFY);
        if (!merchantAllowed(access)) return AjaxResult.error("本店不参与圣诞卡领取");
        Resolved found = resolve(code);
        if (found == null) return AjaxResult.error("领取码无效");
        String action = found.treeGift ? TREE_GIFT_ACTION : ACTION;
        String requestId = (found.treeGift ? "xmastree-redeem-" : "xmascard-redeem-") + found.run.getId();
        BusinessAuditEvent prior = auditMapper.selectByDomainActionRequestForUpdate(DOMAIN, found.run.getId(), action, requestId);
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
        audit.setAction(action);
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
            BusinessAuditEvent winner = auditMapper.selectByDomainActionRequestForUpdate(DOMAIN, found.run.getId(), action, requestId);
            return alreadyRedeemed(display, found, winner);
        }
        Map<String, Object> data = facts(display, found.run, found.topic, found.treeGift, audit);
        return AjaxResult.success("领取成功", data);
    }

    private AjaxResult alreadyRedeemed(String display, Resolved found, BusinessAuditEvent prior) {
        Map<String, Object> data = facts(display, found.run, found.topic, found.treeGift, prior);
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

    /** 最后一棵树下留一句祝福(一局一句,过内容安全),换回一句别的城市的玩家留下的。1.02/1.03 的弹窗走这条(不带 to)。 */
    public AjaxResult leaveWish(long memberId, Long routeSessionId, String text) {
        return leaveWish(memberId, routeSessionId, text, null, null);
    }

    /**
     * 结尾「留一句」(业主 2026-12-14 第五版):写给明年的自己(to=self)或陌生人(to=other),最多 40 字,可带一张这一局拍的照片。
     * <ul>
     *   <li>照片必须是本人上传的(OSS 对象归属 = 当前会员),只存对象 key,读的时候再签地址。</li>
     *   <li>给陌生人:文字过微信内容安全;照片进既有媒体审核(app_media_asset,机审通过才会出现在别人的第三页)。
     *       文字没过 → 只自己看得到(public=false),不报错(原型待定问题 5 默认);审核服务不可用 → 报错让玩家重试。</li>
     *   <li>给自己:不送审(只本人看得到),明年 12 月起才读得到({@link #notes})。</li>
     *   <li>to 为空 = 旧客户端:保持旧行为(没过审直接报错)。</li>
     * </ul>
     */
    public AjaxResult leaveWish(long memberId, Long routeSessionId, String text, String to, String photo) {
        Mine mine = mine(memberId, routeSessionId);
        if (mine.error != null) return mine.error;
        boolean legacy = to == null || to.isEmpty(), self = "self".equals(to);
        if (!legacy && !self && !"other".equals(to)) return AjaxResult.error("参数缺失");
        String clean = text == null ? "" : text.replaceAll("[\\r\\n\\t]+", " ").trim();
        String pic = legacy || photo == null ? "" : photo.trim();
        if (clean.isEmpty() && pic.isEmpty()) return AjaxResult.error(legacy ? "写一句再放到树下吧" : "写一句或挑一张照片");
        if (clean.codePointCount(0, clean.length()) > WISH_MAX) return AjaxResult.error("最多 " + WISH_MAX + " 个字");
        String domain = self ? NOTE : WISH, action = self ? "XMAS_NOTE_SELF" : "XMAS_WISH";
        String requestId = (self ? "xmasnote-" : "xmaswish-") + mine.run.getId();
        if (!legacy && auditMapper.selectByDomainActionRequest(domain, mine.run.getId(), action, requestId) != null)
            return AjaxResult.error(self ? "这一局已经给自己留过一句了" : "这一局已经在树下留过一句了");
        String objectKey = null;
        if (!pic.isEmpty()) {
            String[] key = new String[1];
            AjaxResult bad = ownPhoto(pic, memberId, mine.run, key);
            if (bad != null) return bad;
            objectKey = key[0];
        }
        boolean open = !self;
        if (!self && !clean.isEmpty() && contentSecurity != null) {
            com.chengyinhub.business.domain.UmsMember member = memberService == null ? null : memberService.selectUmsMemberById(memberId);
            String refused = contentSecurity.checkText(clean, member == null ? null : member.getWxOpenId());
            if (refused != null) {
                if (legacy || com.chengyinhub.business.service.IWxContentSecurityService.isDetectionUnavailable(refused)) return AjaxResult.error(refused);
                open = false;
            }
        }
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("text", clean);
        if (!legacy) after.put("public", open);
        if (objectKey != null) {
            // 只有公开的那句才进媒体审核;先占一行(唯一键),并发重复提交只有一个会送审
            if (open && !claim(mine, "xmaswish-photo-" + mine.run.getId())) return AjaxResult.error("这一局已经在树下留过一句了");
            if (open) after.put("asset", stagePhoto(memberId, objectKey)); else after.put("key", objectKey);
        }
        if (self) {
            record(mine, NOTE, action, "XMAS_NOTE", memberId, requestId, JSON.toJSONString(after));
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("visibleFrom", noteVisibleFrom(new Date()));
            return AjaxResult.success(data);
        }
        record(mine, WISH, action, "CITY", cityCode(mine.topic), requestId, JSON.toJSONString(after));
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("received", pickWish(memberId, cityCode(mine.topic)));
        if (!legacy) data.put("public", open);
        return AjaxResult.success(data);
    }

    /** 结尾第 3 页「别人的祝福」:最近 30 天别人留在树下、过了审的话(最多 {@link #WISH_LIST_MAX} 条),照片只给机审通过的。
     *  全局候选缓存一分钟(同 pulse):先按公开 + 有字 / 有图筛,够数就停,再签照片地址;每人只去掉自己的。 */
    public AjaxResult wishes(long memberId, Long routeSessionId) {
        Mine mine = mine(memberId, routeSessionId);
        if (mine.error != null) return mine.error;
        List<Map<String, Object>> out = new java.util.ArrayList<>();
        for (Map<String, Object> w : wishPool()) {
            if (out.size() >= WISH_LIST_MAX) break;
            if (Long.valueOf(memberId).equals(w.get("by"))) continue;
            Map<String, Object> v = new LinkedHashMap<>(w);
            v.remove("by");
            out.add(v);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("list", out);
        return AjaxResult.success(data);
    }

    private volatile List<Map<String, Object>> wishCache;
    private volatile long wishAt;

    private List<Map<String, Object>> wishPool() {
        List<Map<String, Object>> cached = wishCache;
        if (cached != null && System.currentTimeMillis() - wishAt < PULSE_TTL_MS) return cached;
        List<Map<String, Object>> pool = new java.util.ArrayList<>();
        List<BusinessAuditEvent> rows = auditMapper.selectRecentXmasWishes(0L);
        for (BusinessAuditEvent row : rows == null ? java.util.Collections.<BusinessAuditEvent>emptyList() : rows) {
            if (pool.size() > WISH_LIST_MAX) break;   // 多留一条:去掉自己那句后仍够 20
            JSONObject after = parse(row.getAfterJson());
            if (after == null || Boolean.FALSE.equals(after.getBoolean("public"))) continue;
            String text = after.getString("text");
            Long asset = after.getLong("asset");
            if ((text == null || text.isEmpty()) && asset == null) continue;
            String photo = approvedPhoto(asset);
            if ((text == null || text.isEmpty()) && photo == null) continue;
            Map<String, Object> w = new LinkedHashMap<>();
            w.put("text", text == null ? "" : text);
            w.put("cityCode", row.getTargetId() == null ? "" : String.valueOf(row.getTargetId()));
            if (photo != null) w.put("photo", photo);
            w.put("by", row.getActorMemberId());
            pool.add(w);
        }
        wishCache = java.util.Collections.unmodifiableList(pool);
        wishAt = System.currentTimeMillis();
        return wishCache;
    }

    /** 「给明年的自己」:只读本人的,从留下那年的下一个 12 月 1 日起才给。 */
    public AjaxResult notes(long memberId) {
        if (memberId <= 0) return AjaxResult.error("请先登录");
        List<Map<String, Object>> out = new java.util.ArrayList<>();
        Date now = new Date();
        List<BusinessAuditEvent> rows = auditMapper.selectByTarget("XMAS_NOTE", memberId);
        for (BusinessAuditEvent row : rows == null ? java.util.Collections.<BusinessAuditEvent>emptyList() : rows) {
            if (!NOTE.equals(row.getDomainType()) || !Long.valueOf(memberId).equals(row.getOwnerMemberId()) || row.getCreateTime() == null) continue;
            if (now.before(noteVisibleFrom(row.getCreateTime()))) continue;
            JSONObject after = parse(row.getAfterJson());
            if (after == null) continue;
            Map<String, Object> n = new LinkedHashMap<>();
            n.put("text", after.getString("text") == null ? "" : after.getString("text"));
            String key = after.getString("key");
            if (key != null && key.matches(PHOTO_KEY)) n.put("photo", presign.apply(key));
            n.put("date", day(row.getCreateTime()));
            out.add(n);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("list", out);
        return AjaxResult.success(data);
    }

    /* ---------- 边走边拾(业主 2026-12-14 第五版):六件东西的排程与拾得 / 丢下 ----------
       事实落 business_audit_event:target_type=XMAS_ITEM、target_id=这一局,一次 selectByTarget 读回排程 + 拾得 + 丢下;
       唯一键(domain_type+domain_id+action+request_id)保证同一件只记一次。 */
    static final String ITEM = "XMAS_ITEM";
    static final String NOTE = "XMAS_NOTE";
    static final int WISH_LIST_MAX = 20;
    static final int PLACE_MAX = 16;
    static final String PHOTO_KEY = "upload/[0-9a-f]{32}\\.(jpg|jpeg|png)";

    /** 这一局的六件:目录 + 排程(开局第一次读时算好存进这一局)+ 哪些拾到过、哪些丢了、背包里有哪些。 */
    public AjaxResult items(long memberId, Long routeSessionId) {
        Mine mine = mine(memberId, routeSessionId);
        if (mine.error != null) return mine.error;
        List<BusinessAuditEvent> rows = itemRows(mine);
        JSONObject plan = null;
        for (BusinessAuditEvent row : rows) if ("XMAS_ITEM_PLAN".equals(row.getAction())) plan = parse(row.getAfterJson());
        // 结束了还没有排程(1.03 走完的局 / 排程上线前走完):不补算,回 plan=null,客户端直接进收尾页
        if (plan == null && Integer.valueOf(TopicRouteSession.STATUS_RUNNING).equals(mine.run.getStatus())) {
            Map<String, Object> fresh = XmasCarolItems.plan(mine.run.getId(), memberId);
            record(mine, ITEM, "XMAS_ITEM_PLAN", ITEM, mine.run.getId(), "xmasitem-plan", JSON.toJSONString(fresh));
            BusinessAuditEvent saved = auditMapper.selectByDomainActionRequest(ITEM, mine.run.getId(), "XMAS_ITEM_PLAN", "xmasitem-plan");
            plan = saved == null ? null : parse(saved.getAfterJson());   // 并发开局:以先落库的那张为准
            if (plan == null) plan = JSON.parseObject(JSON.toJSONString(fresh));
        }
        Map<String, Object> data = itemState(rows);
        data.put("items", XmasCarolItems.catalog());
        data.put("plan", plan);
        return AjaxResult.success(data);
    }

    /** 拾得卡上点了(或没处理自动)放进背包 = found;丢下 = found + drop(丢下的也算找到过)。钥匙不能丢。place = 弹出时玩家所在(客户端给的站名)。 */
    public AjaxResult itemEvent(long memberId, Long routeSessionId, String itemId, String act, String place) {
        Mine mine = mine(memberId, routeSessionId);
        if (mine.error != null) return mine.error;
        XmasCarolItems.Item item = XmasCarolItems.find(itemId);
        if (item != null && XmasCarolItems.KEY.equals(item.id) && XmasCarolItems.DOOR_OPEN.equals(act))
            return door(mine);
        if (item == null || !("found".equals(act) || "drop".equals(act))) return AjaxResult.error("参数缺失");
        if ("drop".equals(act) && XmasCarolItems.KEY.equals(item.id)) return AjaxResult.error("库房钥匙不能丢");
        List<BusinessAuditEvent> rows = itemRows(mine);
        String done = "drop".equals(act) ? "XMAS_ITEM_DROP" : "XMAS_ITEM_FOUND";
        if (rows.stream().anyMatch(r -> done.equals(r.getAction()) && ("xmasitem-" + act + "-" + item.id).equals(r.getRequestId())))
            return AjaxResult.success(itemState(rows));   // 已经记过:幂等回状态
        if (!inPlan(rows, item.id)) return AjaxResult.error("这一局没有这件东西");
        // 拾得在通关后也收(走完最后一站才翻到最后一章:结局前补齐与开门要用钥匙);新的丢下只在局内
        if ("drop".equals(act) && !Integer.valueOf(TopicRouteSession.STATUS_RUNNING).equals(mine.run.getStatus())) return AjaxResult.error("这一局已经结束了");
        String where = place == null ? "" : place.replaceAll("[\\r\\n\\t<>]+", " ").trim();
        if (where.codePointCount(0, where.length()) > PLACE_MAX) where = where.substring(0, where.offsetByCodePoints(0, PLACE_MAX));
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("item", item.id);
        after.put("place", where);
        record(mine, ITEM, "XMAS_ITEM_FOUND", ITEM, mine.run.getId(), "xmasitem-found-" + item.id, JSON.toJSONString(after));
        if ("drop".equals(act)) {
            Map<String, Object> drop = new LinkedHashMap<>();
            drop.put("item", item.id);
            record(mine, ITEM, "XMAS_ITEM_DROP", ITEM, mine.run.getId(), "xmasitem-drop-" + item.id, JSON.toJSONString(drop));
        }
        return AjaxResult.success(itemState(itemRows(mine)));
    }

    /** 只认这一局排程里的件:随机五件 + 固定的钥匙;没有排程(还没读过 /items)也不认。 */
    private static boolean inPlan(List<BusinessAuditEvent> rows, String id) {
        for (BusinessAuditEvent r : rows) {
            if (!"XMAS_ITEM_PLAN".equals(r.getAction())) continue;
            if (XmasCarolItems.KEY.equals(id)) return true;
            JSONObject plan = parse(r.getAfterJson());
            com.alibaba.fastjson2.JSONArray picks = plan == null ? null : plan.getJSONArray("picks");
            if (picks != null) for (int i = 0; i < picks.size(); i++) if (id.equals(picks.getJSONObject(i).getString("id"))) return true;
        }
        return false;
    }

    /**
     * 钥匙只开门，不改变结局。旧局已记的 open / pass 仅回读。
     * 只认本人这一局、已走完全程(结局章只在通关后出现)、这一局拾到过钥匙;一局只记一次。
     */
    private AjaxResult door(Mine mine) {
        if (!Integer.valueOf(TopicRouteSession.STATUS_COMPLETED).equals(mine.run.getStatus())) return AjaxResult.error("走完全程才能打开库房的门");
        Map<String, Object> state = itemState(itemRows(mine));
        if (!Boolean.TRUE.equals(state.get("key"))) return AjaxResult.error("这一局还没有拾到库房钥匙");
        if (!"".equals(state.get("door"))) return AjaxResult.success(state);
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("item", XmasCarolItems.KEY);
        after.put("door", XmasCarolItems.DOOR_OPEN);
        record(mine, ITEM, "XMAS_ITEM_DOOR", ITEM, mine.run.getId(), "xmasitem-door", JSON.toJSONString(after));
        return AjaxResult.success(itemState(itemRows(mine)));
    }

    private List<BusinessAuditEvent> itemRows(Mine mine) {
        List<BusinessAuditEvent> rows = auditMapper.selectByTarget(ITEM, mine.run.getId());
        List<BusinessAuditEvent> mineOnly = new java.util.ArrayList<>();
        if (rows != null) for (BusinessAuditEvent r : rows)
            if (ITEM.equals(r.getDomainType()) && mine.run.getId().equals(r.getDomainId())) mineOnly.add(r);
        return mineOnly;
    }

    /** found(按目录顺序,带地点 / 时间)· dropped · bag(找到过且没丢)· left = 还没找到过的件数(分享锁读它)。 */
    private static Map<String, Object> itemState(List<BusinessAuditEvent> rows) {
        Map<String, Map<String, Object>> found = new LinkedHashMap<>();
        Set<String> dropped = new java.util.HashSet<>();
        String door = "";
        for (BusinessAuditEvent row : rows) {
            JSONObject after = parse(row.getAfterJson());
            String id = after == null ? null : after.getString("item");
            if (XmasCarolItems.find(id) == null) continue;
            if ("XMAS_ITEM_FOUND".equals(row.getAction())) {
                Map<String, Object> f = new LinkedHashMap<>();
                f.put("id", id);
                f.put("place", after.getString("place") == null ? "" : after.getString("place"));
                f.put("at", clock(row.getCreateTime()));
                found.put(id, f);
            } else if ("XMAS_ITEM_DROP".equals(row.getAction())) dropped.add(id);
            else if ("XMAS_ITEM_DOOR".equals(row.getAction()) && door.isEmpty()) {
                String pick = after.getString("door");
                if (XmasCarolItems.DOOR_OPEN.equals(pick) || XmasCarolItems.LEGACY_DOOR_PASS.equals(pick)) door = pick;
            }
        }
        List<Map<String, Object>> foundList = new java.util.ArrayList<>();
        List<String> bag = new java.util.ArrayList<>(), drops = new java.util.ArrayList<>();
        for (XmasCarolItems.Item it : XmasCarolItems.ITEMS) {
            if (!found.containsKey(it.id)) continue;
            foundList.add(found.get(it.id));
            if (dropped.contains(it.id)) drops.add(it.id); else bag.add(it.id);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("found", foundList);
        data.put("dropped", drops);
        data.put("bag", bag);
        data.put("left", XmasCarolItems.ITEMS.size() - foundList.size());
        boolean key = found.containsKey(XmasCarolItems.KEY);
        data.put("key", key);
        data.put("door", key ? door : "");
        return data;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.chengyinhub.business.service.impl.AppMediaAssetService mediaAssets;
    /** 照片归属核对缝(单测换成替身):OSS 对象 user metadata member-id 必须等于当前会员。 */
    private java.util.function.BiConsumer<String, Long> photoOwnerVerifier = com.chengyinhub.common.utils.file.FileOssUploadUtils::verifyUploadedPhoto;
    private java.util.function.Function<String, String> presign = com.chengyinhub.common.utils.file.FileOssUploadUtils::generatePresignedUrl;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.chengyinhub.business.service.IPlayerNodeProgressService progressService;

    /** 本人这一局拍的照片 → key[0] = 对象 key;不是本人的 / 不是这一局的 → 拒绝;存储核对不了 → 稍后再试。 */
    private AjaxResult ownPhoto(String url, long memberId, TopicRouteSession run, String[] key) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile(PHOTO_KEY).matcher(url);
        if (!m.find()) return AjaxResult.error("这张照片不是你这一局拍的");
        try {
            photoOwnerVerifier.accept(url, memberId);
        } catch (IllegalStateException unavailable) {
            return AjaxResult.error("照片暂时核对不了，稍后再试");
        } catch (RuntimeException notMine) {
            return AjaxResult.error("这张照片不是你这一局拍的");
        }
        if (progressService != null) {
            com.chengyinhub.business.domain.PlayerNodeProgress probe = new com.chengyinhub.business.domain.PlayerNodeProgress();
            probe.setMemberId(memberId);
            probe.setTopicId(run.getTopicId());
            if (run.getPlayInstanceId() != null) probe.setPlayInstanceId(run.getPlayInstanceId());
            List<com.chengyinhub.business.domain.PlayerNodeProgress> rows = progressService.selectPlayerNodeProgressList(probe);
            boolean thisRun = rows != null && rows.stream().anyMatch(r -> r.getPicUrl() != null && r.getPicUrl().contains(m.group()));
            if (!thisRun) return AjaxResult.error("这张照片不是你这一局拍的");
        }
        key[0] = m.group();
        return null;
    }

    /** 占一行(唯一键);别人先占了 → false。 */
    private boolean claim(Mine mine, String requestId) {
        BusinessAuditEvent e = new BusinessAuditEvent();
        e.setDomainType(NOTE);
        e.setDomainId(mine.run.getId());
        e.setOwnerMemberId(mine.run.getMemberId());
        e.setActorType("MEMBER");
        e.setActorMemberId(mine.run.getMemberId());
        e.setActorRoleCode("PLAYER");
        e.setAction("XMAS_PHOTO_CLAIM");
        e.setTargetType("XMAS_CLAIM");
        e.setTargetId(mine.run.getId());
        e.setRelationId(mine.run.getTopicId());
        e.setRequestId(requestId);
        e.setCreateTime(new Date());
        try {
            return auditMapper.insertBusinessAuditEvent(e) == 1;
        } catch (DuplicateKeyException taken) {
            return false;
        }
    }

    /** 给陌生人的照片进既有媒体审核(HOLD → 微信机审 → APPROVED 才公开)。 */
    private Long stagePhoto(long memberId, String objectKey) {
        if (mediaAssets == null) return null;
        Map<String, Object> staged = mediaAssets.stage(memberId, objectKey);
        Object id = staged == null ? null : staged.get("assetId");
        return id instanceof Number ? ((Number) id).longValue() : null;
    }

    private String approvedPhoto(Long assetId) {
        if (assetId == null || mediaAssets == null) return null;
        try {
            return mediaAssets.approvedUrl(assetId);
        } catch (RuntimeException notApproved) {
            return null;
        }
    }

    /** 下一个圣诞季的 12 月 1 日 00:00(上海时间):7 月起写的算下一年,1–6 月写的算当年。 */
    static Date noteVisibleFrom(Date left) {
        java.util.Calendar c = java.util.Calendar.getInstance(TimeZone.getTimeZone("Asia/Shanghai"));
        c.setTime(left);
        int year = c.get(java.util.Calendar.YEAR) + (c.get(java.util.Calendar.MONTH) >= java.util.Calendar.JULY ? 1 : 0);   // 同 xmas-end.yearFor:下半年写的 → 下一年 12 月;1 月写的 → 当年 12 月
        c.clear();
        c.set(year, java.util.Calendar.DECEMBER, 1, 0, 0, 0);
        return c.getTime();
    }

    private static JSONObject parse(String json) {
        if (json == null || json.isEmpty()) return null;
        try { return JSON.parseObject(json); } catch (RuntimeException malformed) { return null; }
    }

    private static String clock(Date date) {
        if (date == null) return "";
        SimpleDateFormat f = new SimpleDateFormat("HH:mm");
        f.setTimeZone(TimeZone.getTimeZone("Asia/Shanghai"));
        return f.format(date);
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

    private Map<String, Object> pickWish(long memberId, Long myCity) {
        List<BusinessAuditEvent> rows = auditMapper.selectRecentXmasWishes(memberId);
        if (rows == null || rows.isEmpty()) return null;
        rows = rows.stream().filter(r -> { JSONObject a = parse(r.getAfterJson()); return a != null && !Boolean.FALSE.equals(a.getBoolean("public")) && a.getString("text") != null && !a.getString("text").isEmpty(); }).collect(Collectors.toList());
        if (rows.isEmpty()) return null;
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

    /* ---------- 上海 5 棵神秘圣诞树拍照核验与千元礼品核销(2026-12-16) ----------
       结果同样落在 business_audit_event(domain=XMAS_SH_TREE, action=XMAS_SH_TREE_PASS, requestId=xmas-sh-tree-<1..5>),不建新表。 */
    static final String SH_TREE_DOMAIN = "XMAS_SH_TREE";
    /** 5 棵树支线只属于上海《圣诞颂歌》这一条路线 */
    static final Long SH_TREE_TOPIC = 9920001L;
    static final String TREE_GIFT_ACTION = "XMAS_TREE_GIFT_REDEEM";
    /** 千元礼品每人限一份(业主 2026-12-17):首个集齐 5 棵并取码的局占住名额,唯一键 domain=会员 防并发。 */
    static final String TREE_GIFT_CLAIM = "XMAS_TREE_GIFT_CLAIM";
    static final String SH_TREE_PASS = "XMAS_SH_TREE_PASS";
    static final int SH_TREE_COUNT = 5;
    static final String[] SH_TREE_REQUIREMENTS = {
            "画面中应是一棵金色或暖黄色积木堆叠造型的圣诞树，边缘点缀红白装饰，树顶有字母 logo 标志。",
            "画面中应是一棵饰有可爱小熊玩偶和黄色蝴蝶结丝带的圣诞树。",
            "画面中应是一棵经典深绿色圣诞树，挂满红白条纹小鼓、蓝红金色圆球挂饰，树顶有金色星星。",
            "画面中应是紫色菱格纹立柱配马戏团小猴造型与圣诞树装饰。",
            "画面中应是一棵植绒或挂雪圣诞树，缠绕红色字母丝带，点缀银色迪斯科反射球，树顶有小马装饰。"
    };
    private static final String[] SH_TREE_FAIL_HINTS = {
            "不太像这一棵，再靠近拍正面看看？",
            "装饰轮廓好像不太一致，再找找看？",
            "画面有点偏或不是这一棵，换个角度重拍试试",
            "似乎拍到了别的角落，再确认下外观特征？",
            "和目标圣诞树特征不太吻合，再试一次吧"
    };

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.chengyinhub.business.service.ai.PhotoCheckVisionService photoVision;

    void setPhotoVisionForTest(com.chengyinhub.business.service.ai.PhotoCheckVisionService vision) {
        this.photoVision = vision;
    }

    /** 查询本局 5 棵神秘圣诞树的收集与核验进度。 */
    public AjaxResult trees(long memberId, Long routeSessionId) {
        Mine mine = shMine(memberId, routeSessionId);
        if (mine.error != null) return mine.error;
        return AjaxResult.success(shTreeState(mine.run.getId()));
    }

    private static final String SH_TREE_AUTO_REQUIREMENT =
            "请判断照片是否拍到了以下 5 棵上海神秘圣诞树中的任意一棵；若符合其中一棵，pass=true 且在 reason 开头写上对应编号（TREE_1 到 TREE_5）：\n"
            + "TREE_1: 金色或暖黄色积木堆叠造型圣诞树，边缘红白装饰，树顶有字母 logo。\n"
            + "TREE_2: 饰有可爱小熊玩偶和黄色蝴蝶结丝带的圣诞树。\n"
            + "TREE_3: 经典深绿色圣诞树，挂满红白条纹小鼓、蓝红金色圆球挂饰，树顶有金色星星。\n"
            + "TREE_4: 紫色菱格纹立柱配马戏团小猴造型与圣诞树装饰。\n"
            + "TREE_5: 植绒或挂雪圣诞树，缠绕红色字母丝带，点缀银色迪斯科反射球，树顶有小马装饰。\n"
            + "若都不是以上 5 棵圣诞树，pass=false。\n"
            + "必须是现场实拍；若是屏幕翻拍、截图、海报或网图，pass=false。";

    /** 2026-12-18 业主:每条路线都要在「这一带」拍 5 棵圣诞树(任意圣诞树)才算数 —— 区域中心(WGS-84)与半径(米),由 trees.json 各路线的树点算出外扩 600 m。
     *  {topicId, lat, lng, radiusM};不在表里的圣诞主题不查位置。 */
    static final double[][] AREAS = {
            {9920001L, 31.2254, 121.4424, 1500},
            {9921601L, 31.2236, 121.42308, 1500},
            {9920101L, 22.28229, 114.15668, 1500},
            {9920201L, 22.27664, 114.17632, 1500},
            {9920301L, 22.2994, 114.16111, 1500},
            {9920401L, 22.29755, 114.17325, 1500},
            {9920501L, 22.14596, 113.55745, 1500},
            {9920601L, 22.14614, 113.56854, 1500},
            {9920701L, 22.19424, 113.54858, 1500},
            {9920801L, 39.93169, 116.4413, 1500},
            {9920901L, 22.54172, 114.05115, 1500},
            {9921001L, 22.56395, 113.87308, 2200},
            {9921101L, 23.13881, 113.31908, 1500},
            {9921201L, 30.65963, 104.07734, 1500},
            {9921301L, 36.06316, 120.37727, 1500},
            {9921401L, 39.1221, 117.18616, 1500},
            {9921501L, 34.2555, 108.93587, 1500}
    };

    /** 2026-12-18 业主:每座城一张票,开局选一带、随时可换 —— 同城几个区域的主题互认(在哪一带拍都算) */
    static final long[][] CITY_AREAS = {
            {9920001L, 9921601L},
            {9920101L, 9920201L, 9920301L, 9920401L},
            {9920501L, 9920601L, 9920701L},
            {9920901L, 9921001L}
    };

    /** 拍照位置是否在这座城的任一区域里;表里没有这条路线 = 不限 */
    static Boolean inArea(Long topicId, Double lat, Double lng) {
        if (topicId == null) return Boolean.TRUE;
        long[] city = {topicId};
        for (long[] g : CITY_AREAS) for (long t : g) if (t == topicId) city = g;
        boolean known = false;
        for (double[] a : AREAS) {
            boolean mine = false;
            for (long t : city) if ((long) a[0] == t) mine = true;
            if (!mine) continue;
            known = true;
            if (lat == null || lng == null) return null;
            double p1 = Math.toRadians(a[1]), p2 = Math.toRadians(lat), dp = p2 - p1, dl = Math.toRadians(lng - a[2]);
            double h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
            if (2 * 6371000 * Math.asin(Math.sqrt(h)) <= a[3]) return Boolean.TRUE;
        }
        return known ? Boolean.FALSE : Boolean.TRUE;
    }

    /** 任意一棵圣诞树(真树、装饰树都算),现场实拍 */
    static final String ANY_TREE_REQUIREMENT = "照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算。";

    public AjaxResult verifyTree(long memberId, Long routeSessionId, Integer treeIndex, String photoUrl) {
        return verifyTree(memberId, routeSessionId, treeIndex, photoUrl, null, null);
    }

    /** 玩家在这一带拍下一棵圣诞树后提交 AI 视觉核验(任意圣诞树);treeIndex 为空/0 时落到下一个空格;须带拍照时的位置且在本路线区域内。通过则幂等落账。 */
    public AjaxResult verifyTree(long memberId, Long routeSessionId, Integer treeIndex, String photoUrl, Double lat, Double lng) {
        Mine mine = shMine(memberId, routeSessionId);
        if (mine.error != null) return mine.error;
        Boolean here = inArea(mine.run.getTopicId(), lat, lng);
        if (here == null) return AjaxResult.error("需要打开定位，确认是在这一带拍的");
        if (!here) return AjaxResult.error("这张不是在这座城的找树区域里拍的，到这一带再拍");
        if (treeIndex == null || treeIndex == 0) treeIndex = nextFreeTree(mine.run.getId());
        if (treeIndex == 0) {
            Map<String, Object> state = shTreeState(mine.run.getId());
            state.put("pass", true);
            state.put("alreadyCollected", true);
            state.put("treeIndex", SH_TREE_COUNT);
            state.put("reason", "5 棵圣诞树已经集齐");
            return AjaxResult.success(state);
        }
        boolean autoMatch = false;
        if (!autoMatch && (treeIndex < 1 || treeIndex > SH_TREE_COUNT)) {
            return AjaxResult.error("圣诞树编号无效");
        }
        String url = photoUrl == null ? "" : photoUrl.trim();
        if (url.isEmpty()) return AjaxResult.error("请先拍一张照片");
        // 只认本人刚上传到本站存储的照片(对象 key + OSS 归属元数据);网图、参考图、别人的照片一律不认
        java.util.regex.Matcher keyMatch = java.util.regex.Pattern.compile(PHOTO_KEY).matcher(url);
        if (!keyMatch.find()) return AjaxResult.error("请用相机现场拍一张");
        try {
            photoOwnerVerifier.accept(url, memberId);
        } catch (IllegalStateException unavailable) {
            return AjaxResult.error("照片暂时核对不了，稍后再试");
        } catch (RuntimeException notMine) {
            return AjaxResult.error("请用相机现场拍一张");
        }
        String photoKey = keyMatch.group();
        if (photoVision == null) {
            Map<String, Object> state = shTreeState(mine.run.getId());
            state.put("pass", false);
            state.put("degraded", true);
            state.put("treeIndex", autoMatch ? 0 : treeIndex);
            state.put("reason", "识别服务暂时繁忙，请稍后再拍一次");
            return AjaxResult.success(state);
        }
        String req = ANY_TREE_REQUIREMENT;
        com.chengyinhub.business.service.ai.PhotoCheckVisionResult res = photoVision.review(memberId, url, req);
        if (res == null || res.isDegraded()) {
            Map<String, Object> state = shTreeState(mine.run.getId());
            state.put("pass", false);
            state.put("degraded", true);
            state.put("treeIndex", autoMatch ? 0 : treeIndex);
            state.put("reason", "识别服务暂时繁忙，请稍后再拍一次");
            return AjaxResult.success(state);
        }
        if (res.isPass()) {
            int matchedIdx = autoMatch ? parseMatchedTreeIndex(res.getReason()) : treeIndex;
            if (matchedIdx < 1 || matchedIdx > SH_TREE_COUNT) {
                Map<String, Object> state = shTreeState(mine.run.getId());
                state.put("pass", false);
                state.put("degraded", false);
                state.put("treeIndex", 0);
                state.put("reason", "不太像那 5 棵神秘圣诞树，靠近拍正面再试试？");
                return AjaxResult.success(state);
            }
            Map<String, Object> before = shTreeState(mine.run.getId());
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> prevItems = (List<Map<String, Object>>) before.get("items");
            boolean already = prevItems != null && matchedIdx <= prevItems.size()
                    && Boolean.TRUE.equals(prevItems.get(matchedIdx - 1).get("passed"));
            Map<String, Object> after = new LinkedHashMap<>();
            after.put("treeIndex", matchedIdx);
            if (!already && photoUsedForOtherTree(mine.run.getId(), photoKey, matchedIdx)) {
                Map<String, Object> state = shTreeState(mine.run.getId());
                state.put("pass", false);
                state.put("degraded", false);
                state.put("treeIndex", matchedIdx);
                state.put("reason", "这张照片已经点亮过另一棵了，换一棵树拍吧");
                return AjaxResult.success(state);
            }
            after.put("photo", photoKey);
            after.put("confidence", res.getConfidence());
            record(mine, SH_TREE_DOMAIN, SH_TREE_PASS, TARGET, mine.run.getId(),
                    "xmas-sh-tree-" + matchedIdx, JSON.toJSONString(after));
            Map<String, Object> state = shTreeState(mine.run.getId());
            state.put("pass", true);
            state.put("degraded", false);
            state.put("treeIndex", matchedIdx);
            state.put("alreadyCollected", already);
            state.put("reason", already ? ("第 " + matchedIdx + " 棵已经收好啦") : ("识别通过 · 第 " + matchedIdx + " 棵圣诞树"));
            return AjaxResult.success(state);
        }
        Map<String, Object> state = shTreeState(mine.run.getId());
        state.put("pass", false);
        state.put("degraded", false);
        state.put("treeIndex", autoMatch ? 0 : treeIndex);
        state.put("reason", res.getReason() != null && !res.getReason().isEmpty() ? res.getReason() : "没认出圣诞树，靠近拍正面再试试");
        return AjaxResult.success(state);
    }

    /** 下一个还没拍到的格子(1..5);都拍到了回 0 */
    private int nextFreeTree(Long runId) {
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items = (List<Map<String, Object>>) shTreeState(runId).get("items");
        for (Map<String, Object> it : items) if (!Boolean.TRUE.equals(it.get("passed"))) return ((Number) it.get("index")).intValue();
        return 0;
    }

    /** 同一张照片只能点亮一棵树 */
    private boolean photoUsedForOtherTree(Long runId, String photoKey, int treeIndex) {
        List<BusinessAuditEvent> rows = auditMapper.selectByTarget(TARGET, runId);
        if (rows == null) return false;
        for (BusinessAuditEvent r : rows) {
            if (!SH_TREE_DOMAIN.equals(r.getDomainType()) || !SH_TREE_PASS.equals(r.getAction())) continue;
            JSONObject after = parse(r.getAfterJson());
            if (after == null) continue;
            Integer idx = after.getInteger("treeIndex");
            String p = after.getString("photo");
            if (idx != null && idx != treeIndex && p != null && p.contains(photoKey)) return true;
        }
        return false;
    }

    private static int parseMatchedTreeIndex(String reason) {
        if (reason == null) return 0;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("TREE_([1-5])", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(reason);
        return m.find() ? Integer.parseInt(m.group(1)) : 0;
    }

    /** 上海 5 棵圣诞树千元礼品领取码：必须通关且 5 棵树全部服务端核验通过才签发。 */
    public AjaxResult issueTreeGift(long memberId, Long routeSessionId) {
        Mine mine = shMine(memberId, routeSessionId);
        if (mine.error != null) return mine.error;
        Boolean drawClosed = drawClosedFor(mine.run.getTopicId());   // null = 参数读不出来
        if (!Boolean.FALSE.equals(drawClosed) && treeGiftRun(memberId) == null) {   // 已登记过的人照旧
            return AjaxResult.error(drawClosed == null ? "抽奖登记暂时没成功，请稍后再试" : "这条路线不参加抽奖");
        }
        if (!Integer.valueOf(TopicRouteSession.STATUS_COMPLETED).equals(mine.run.getStatus())) {
            return AjaxResult.error("走完全程后才能参加千元抽奖");
        }
        Map<String, Object> state = shTreeState(mine.run.getId());
        int found = ((Number) state.get("found")).intValue();
        if (found < SH_TREE_COUNT) {
            return AjaxResult.error("还差 " + (SH_TREE_COUNT - found) + " 棵圣诞树");
        }
        Long giftRun = claimTreeGift(memberId, mine.run.getId());
        if (giftRun == null) return AjaxResult.error("抽奖登记暂时没成功，请稍后再试");
        if (!giftRun.equals(mine.run.getId())) {   // 每人一次抽奖机会:已在另一局登记过
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("routeSessionId", mine.run.getId());
            data.put("entered", true);
            data.put("alreadyEntered", true);
            TopicRouteSession firstRun = routeMapper.selectAccessibleById(giftRun, memberId);   // 2026-12-18 业主:换局也给回第一局的凭证,截图私信用
            if (firstRun != null) data.put("code", XmasCardClaimCode.issueTreeGift(firstRun.getId(), memberId, firstRun.getTopicId(), secret));
            data.put("treesFound", found);
            data.put("treesTotal", SH_TREE_COUNT);
            return AjaxResult.success(data);
        }
        String code = XmasCardClaimCode.issueTreeGift(mine.run.getId(), memberId, mine.run.getTopicId(), secret);
        Map<String, Object> data = facts(code, mine.run, mine.topic, true);
        data.put("routeSessionId", mine.run.getId());
        data.put("treesFound", found);
        data.put("treesTotal", SH_TREE_COUNT);
        data.put("entered", true);
        return AjaxResult.success(data);
    }

    static final String DRAW_CLOSED_TOPICS_KEY = "xmas.draw.closedTopicIds";
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(XmasCardClaimApplication.class);
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.chengyinhub.system.service.ISysConfigService configService;

    /** 参数 xmas.draw.closedTopicIds 里的主题不接受新的抽奖登记;每次请求现读。true/false;null = 读参数出错。 */
    private Boolean drawClosedFor(Long topicId) {
        String value;
        try {
            value = configService == null ? null : configService.selectConfigByKey(DRAW_CLOSED_TOPICS_KEY);
        } catch (RuntimeException e) {
            log.warn("{} could not be read: {}", DRAW_CLOSED_TOPICS_KEY, e.getClass().getSimpleName());
            return null;
        }
        if (value == null || value.isBlank()) return false;
        boolean closed = false;
        int ignored = 0;
        for (String part : value.split("[,，]")) {
            String id = part.strip();
            if (id.isEmpty()) continue;
            long parsed = id.matches("[0-9]{1,18}") ? Long.parseLong(id) : 0L;
            if (parsed <= 0) ignored++;
            else if (topicId != null && parsed == topicId) closed = true;
        }
        if (ignored > 0) log.warn("{}: {} entries ignored, not a positive whole number", DRAW_CLOSED_TOPICS_KEY, ignored);
        return closed;
    }

    /** 这位会员占住千元礼品名额的那一局;还没人占就由 runId 占。返回 null = 写入失败。 */
    private Long claimTreeGift(long memberId, Long runId) {
        Long owner = treeGiftRun(memberId);
        if (owner != null) return owner;
        BusinessAuditEvent e = new BusinessAuditEvent();
        e.setDomainType(SH_TREE_DOMAIN);
        e.setDomainId(memberId);
        e.setOwnerMemberId(memberId);
        e.setActorType("MEMBER");
        e.setActorMemberId(memberId);
        e.setActorRoleCode("PLAYER");
        e.setAction(TREE_GIFT_CLAIM);
        e.setTargetType(TARGET);
        e.setTargetId(runId);
        e.setRelationId(null);   // 2026-12-18:抽奖登记不限路线(每人一次)
        e.setAfterJson("{\"routeSessionId\":" + runId + "}");
        e.setRequestId("xmastree-gift-" + memberId);
        e.setCreateTime(new Date());
        try {
            auditMapper.insertBusinessAuditEvent(e);
        } catch (DuplicateKeyException concurrent) {
            // 另一局同时取码:先写入的那局占住名额
        }
        return treeGiftRun(memberId);
    }

    private Long treeGiftRun(long memberId) {
        BusinessAuditEvent row = auditMapper.selectByDomainActionRequest(SH_TREE_DOMAIN, memberId, TREE_GIFT_CLAIM, "xmastree-gift-" + memberId);
        return row == null ? null : row.getTargetId();
    }

    private Map<String, Object> shTreeState(Long runId) {
        List<BusinessAuditEvent> rows = auditMapper.selectByTarget(TARGET, runId);
        Map<Integer, String> passed = new LinkedHashMap<>();
        if (rows != null) {
            for (BusinessAuditEvent r : rows) {
                if (!SH_TREE_DOMAIN.equals(r.getDomainType()) || !SH_TREE_PASS.equals(r.getAction())) continue;
                JSONObject after = parse(r.getAfterJson());
                if (after == null) continue;
                Integer idx = after.getInteger("treeIndex");
                if (idx != null && idx >= 1 && idx <= SH_TREE_COUNT) {
                    passed.putIfAbsent(idx, freshPhotoUrl(after.getString("photo")));
                }
            }
        }
        List<Map<String, Object>> items = new java.util.ArrayList<>();
        for (int i = 1; i <= SH_TREE_COUNT; i++) {
            Map<String, Object> it = new LinkedHashMap<>();
            it.put("index", i);
            it.put("passed", passed.containsKey(i));
            it.put("photo", passed.getOrDefault(i, ""));
            items.add(it);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", SH_TREE_COUNT);
        out.put("found", passed.size());
        out.put("left", SH_TREE_COUNT - passed.size());
        out.put("done", passed.size() >= SH_TREE_COUNT);
        out.put("items", items);
        return out;
    }

    /** 回读实拍图：若是站内 OSS 私有对象 key 则动态重签，避免隔天或 2 小时后结局白卡裂图。 */
    private String freshPhotoUrl(String stored) {
        if (stored == null || stored.isEmpty()) return "";
        if (stored.startsWith("http://") || stored.startsWith("https://")) return stored;
        try {
            String signed = presign.apply(stored);
            return (signed != null && !signed.isEmpty()) ? signed : stored;
        } catch (RuntimeException e) {
            return stored;
        }
    }

    /** 本人的这一局 + 上海《圣诞颂歌》路线;别的城市没有 5 棵树支线。 */
    private Mine shMine(long memberId, Long routeSessionId) {
        return mine(memberId, routeSessionId);   // 2026-12-18 业主:每条圣诞颂歌路线都有「5 棵圣诞树」,集齐 + 走完 = 参加千元抽奖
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
        boolean card = XmasCardClaimCode.matches(code, run.getId(), run.getMemberId(), run.getTopicId(), secret);
        boolean treeGift = !card && XmasCardClaimCode.matchesTreeGift(code, run.getId(), run.getMemberId(), run.getTopicId(), secret);
        if (!card && !treeGift) return null;
        CmsTopic topic = topicMapper.selectCmsTopicById(run.getTopicId());
        if (!isXmasTopic(topic)) return null;
        // 千元礼品码:核销时再按服务端事实复核上海路线 + 5/5 棵树,不只信签名
        if (treeGift && (!isXmasTopic(topic)
                || ((Number) shTreeState(run.getId()).get("found")).intValue() < SH_TREE_COUNT
                || !run.getId().equals(treeGiftRun(run.getMemberId())))) return null;
        return new Resolved(run, topic, treeGift);
    }

    private Map<String, Object> facts(String code, TopicRouteSession run, CmsTopic topic) {
        return facts(code, run, topic, false);
    }

    private Map<String, Object> facts(String code, TopicRouteSession run, CmsTopic topic, boolean treeGift) {
        String action = treeGift ? TREE_GIFT_ACTION : ACTION;
        List<BusinessAuditEvent> rows = auditMapper.selectByTarget(TARGET, run.getId());
        BusinessAuditEvent redeemed = rows == null ? null : rows.stream()
                .filter(r -> DOMAIN.equals(r.getDomainType()) && action.equals(r.getAction()) && run.getId().equals(r.getDomainId()))
                .findFirst().orElse(null);
        return facts(code, run, topic, treeGift, redeemed);
    }

    private Map<String, Object> facts(String code, TopicRouteSession run, CmsTopic topic, boolean treeGift, BusinessAuditEvent redeemed) {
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
        // 店员/人工核销看这里分辨:CARD = 普通圣诞卡;SH_TREE_GIFT = 上海 5 棵树千元礼品(已复核 5/5)
        data.put("gift", treeGift ? "SH_TREE_GIFT" : "CARD");
        if (treeGift) data.put("treesFound", SH_TREE_COUNT);
        return data;
    }

    /** 圣诞寻树:look_json 配色 XMAS(looks 线);或 31 个官方主题的种子标记(looks 线接通前)。 */
    static boolean isXmasTopic(CmsTopic topic) {
        if (topic == null) return false;
        if (SEED_MARK.equals(topic.getCreateBy())) return true;
        Long id = topic.getId();   // 圣诞颂歌 16 条路线的 id 段(同客户端 xmas-gate.isCarol:9920001–9923100,每条隔 100)
        if (id != null && id >= CAROL_MIN && id <= CAROL_MAX && (id - CAROL_MIN) % 100 == 0) return true;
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
        final boolean treeGift;
        Resolved(TopicRouteSession run, CmsTopic topic, boolean treeGift) { this.run = run; this.topic = topic; this.treeGift = treeGift; }
    }
}
