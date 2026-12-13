package com.chengyinhub.business.task;

import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.service.IWxSubscribeMsgService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Component;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.TimeZone;

/**
 * 圣诞颂歌「明年的今天」(Lane D,2026-12-14):玩家走完时写下给明年的约定、同意一次性订阅后,
 * 满一年那天提醒一次。微信小程序一次性订阅 = 一次授权发一条,不限下发时间;长期订阅只开放给政务 / 医疗 / 交通 / 金融 / 教育类目,本场景不适用。
 *
 * <p>先在 business_audit_event 领取(XMAS_REMIND_SENT,唯一键挡重复),再发;发失败也不重发(授权只有一次,失败多半是已退订)。
 * 模板 tplXmasPromise 未配置时整批跳过、不领取。注册迁移只建暂停的任务行,启用需业主另行批准。
 */
@Component("xmasPromiseRemindTask")
public class XmasPromiseRemindTask {
    private static final Logger log = LoggerFactory.getLogger(XmasPromiseRemindTask.class);
    static final String DOMAIN = "XMAS_PROMISE";
    static final String SENT = "XMAS_REMIND_SENT";

    private final BusinessAuditEventMapper auditMapper;
    private final IWxSubscribeMsgService subscribe;

    public XmasPromiseRemindTask(BusinessAuditEventMapper auditMapper, IWxSubscribeMsgService subscribe) {
        this.auditMapper = auditMapper;
        this.subscribe = subscribe;
    }

    public void run() {
        if (!subscribe.isXmasPromiseReady()) return;
        List<BusinessAuditEvent> due = auditMapper.selectDueXmasReminders();
        if (due == null) return;
        int sent = 0;
        for (BusinessAuditEvent remind : due) {
            if (remind == null || remind.getDomainId() == null || remind.getOwnerMemberId() == null) continue;
            if (!claim(remind)) continue;
            if (subscribe.notifyXmasPromise(remind.getOwnerMemberId(), today())) sent++;
        }
        if (!due.isEmpty()) log.info("[圣诞颂歌] 明年的今天 due={} sent={}", due.size(), sent);
    }

    /** 领取:同一局只发一次;并发 / 重跑由唯一键 (domain_type, domain_id, action, request_id) 挡下 */
    private boolean claim(BusinessAuditEvent remind) {
        BusinessAuditEvent e = new BusinessAuditEvent();
        e.setDomainType(DOMAIN);
        e.setDomainId(remind.getDomainId());
        e.setOwnerMemberId(remind.getOwnerMemberId());
        e.setActorType("SYSTEM");
        e.setActorMemberId(remind.getOwnerMemberId());
        e.setActorRoleCode("SYSTEM");
        e.setAction(SENT);
        e.setTargetType("ROUTE_SESSION");
        e.setTargetId(remind.getDomainId());
        e.setRelationId(remind.getRelationId());
        e.setRequestId("xmasremindsent-" + remind.getDomainId());
        e.setCreateTime(new Date());
        try {
            return auditMapper.insertBusinessAuditEvent(e) == 1;
        } catch (DuplicateKeyException already) {
            return false;
        }
    }

    private static String today() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd");
        f.setTimeZone(TimeZone.getTimeZone("Asia/Shanghai"));
        return f.format(new Date());
    }
}
