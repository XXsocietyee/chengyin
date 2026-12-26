package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.AuditAppeal;
import com.chengyinhub.business.domain.MyAppealRow;
import com.chengyinhub.business.mapper.MemberAccountMapper;
import com.chengyinhub.common.exception.ServiceException;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 文档二 L8:玩家「我的申诉」跨局列表(C1,计分申诉与成绩争议;到达申诉另按 kind=arrival 单独分页)与账号信誉(X7,只有正常 / 受限)。
 * 只读本人数据;不返回分数、门槛或封禁原因。
 */
@Service
public class MemberAccountService {

    public static final String STATUS_OPEN = "open";
    public static final String STATUS_CLOSED = "closed";
    public static final String STATUS_ACCEPTED = "accepted";
    public static final String STATUS_REJECTED = "rejected";
    /** 仅到达申诉会出现:申诉已自动撤回,算「已有结论」(closed)。 */
    public static final String STATUS_WITHDRAWN = "withdrawn";
    /** 请求参数 kind 的唯一取值,也是到达申诉行的 kind。 */
    public static final String KIND_ARRIVAL = "arrival";
    public static final String REPUTATION_NORMAL = "normal";
    public static final String REPUTATION_RESTRICTED = "restricted";

    static final int DEFAULT_PAGE_SIZE = 20;
    static final int MAX_PAGE_SIZE = 50;

    private final MemberAccountMapper mapper;

    public MemberAccountService(MemberAccountMapper mapper) {
        this.mapper = mapper;
    }

    /**
     * kind:不传 = 原有计分申诉与成绩争议列表(旧客户端的回答不变);arrival = 只列本人的到达申诉;其它值拒。
     * 两种列表分开查、分开分页,到达申诉不混进旧列表。
     */
    public Map<String, Object> myAppeals(Long memberId, String kind, String status, Integer pageNum, Integer pageSize) {
        if (kind == null || kind.trim().isEmpty()) return myAppeals(memberId, status, pageNum, pageSize);
        if (!KIND_ARRIVAL.equals(kind)) throw new ServiceException("参数不合规");
        Boolean open = openFilter(status);
        int size = pageSize(pageSize);
        int offset = offset(pageNum, size);
        List<Map<String, Object>> rows = new ArrayList<Map<String, Object>>();
        List<MyAppealRow> found = mapper.selectMyArrivalAppeals(memberId, open, offset, size);
        if (found != null) for (MyAppealRow row : found) rows.add(arrivalView(row));
        Map<String, Object> result = new LinkedHashMap<String, Object>();
        result.put("rows", rows);
        result.put("total", Integer.valueOf(mapper.countMyArrivalAppeals(memberId, open)));
        return result;
    }

    /** status:null 全部 / open 处理中 / closed 已有结论;其它值拒。 */
    public Map<String, Object> myAppeals(Long memberId, String status, Integer pageNum, Integer pageSize) {
        Boolean open = openFilter(status);
        int size = pageSize(pageSize);
        int offset = offset(pageNum, size);
        List<Map<String, Object>> rows = new ArrayList<Map<String, Object>>();
        List<MyAppealRow> found = mapper.selectMyAppeals(memberId, open, offset, size);
        if (found != null) for (MyAppealRow row : found) rows.add(view(row));
        Map<String, Object> result = new LinkedHashMap<String, Object>();
        result.put("rows", rows);
        result.put("total", Integer.valueOf(mapper.countMyAppeals(memberId, open)));
        return result;
    }

    private static Boolean openFilter(String status) {
        if (status == null || status.trim().isEmpty()) return null;
        if (STATUS_OPEN.equals(status)) return Boolean.TRUE;
        if (STATUS_CLOSED.equals(status)) return Boolean.FALSE;
        throw new ServiceException("参数不合规");
    }

    private static int pageSize(Integer pageSize) {
        return pageSize == null || pageSize <= 0 ? DEFAULT_PAGE_SIZE : Math.min(MAX_PAGE_SIZE, pageSize);
    }

    private static int offset(Integer pageNum, int size) {
        int page = pageNum == null || pageNum <= 0 ? 1 : pageNum;
        long offset = (long) (page - 1) * size;
        if (offset > Integer.MAX_VALUE) throw new ServiceException("参数不合规");
        return (int) offset;
    }

    public Map<String, Object> reputation(Long memberId) {
        Map<String, Object> result = new LinkedHashMap<String, Object>();
        result.put("status", mapper.countEffectiveBans(memberId, new Date()) > 0 ? REPUTATION_RESTRICTED : REPUTATION_NORMAL);
        return result;
    }

    static String status(Integer status) {
        if (status == null || status.intValue() == 0) return STATUS_OPEN;
        return status.intValue() == 1 ? STATUS_ACCEPTED : STATUS_REJECTED;
    }

    /** audit_appeal.state → 与计分申诉同一套状态词;作者改内容自动撤回的 WITHDRAWN 记为 withdrawn(已结束)。 */
    static String arrivalStatus(String state) {
        if (AuditAppeal.STATE_ACCEPTED.equals(state)) return STATUS_ACCEPTED;
        if (AuditAppeal.STATE_REJECTED.equals(state)) return STATUS_REJECTED;
        if (AuditAppeal.STATE_WITHDRAWN.equals(state)) return STATUS_WITHDRAWN;
        return STATUS_OPEN;
    }

    /** 到达申诉一行:不带申诉理由、处理说明、处理人、坐标与守卫判定细节。 */
    private static Map<String, Object> arrivalView(MyAppealRow row) {
        Map<String, Object> view = new LinkedHashMap<String, Object>();
        view.put("kind", KIND_ARRIVAL);
        view.put("id", row.getId());
        view.put("status", arrivalStatus(row.getState()));
        view.put("topicId", row.getTopicId());
        view.put("topicName", row.getTopicName());
        view.put("nodeId", row.getNodeId());
        view.put("createTime", row.getCreateTime());
        return view;
    }

    private static Map<String, Object> view(MyAppealRow row) {
        Map<String, Object> view = new LinkedHashMap<String, Object>();
        view.put("kind", row.getKind());
        view.put("id", row.getId());
        view.put("status", status(row.getStatus()));
        view.put("sessionId", row.getSessionId());
        view.put("topicId", row.getTopicId());
        view.put("topicName", row.getTopicName());
        view.put("nodeId", row.getNodeId());
        view.put("createTime", row.getCreateTime());
        view.put("resolutionNote", row.getResolutionNote());
        return view;
    }
}
