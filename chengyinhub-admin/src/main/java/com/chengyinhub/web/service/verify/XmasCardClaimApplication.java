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
