package com.chengyinhub.business.service.author;

import com.chengyinhub.business.mapper.AuthorTopicInsightMapper;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * r17-L16 §6 UGC 先通关再发布：作者在这条路线上至少有一局已完成（topic_route_session status=1）才可提交发布。
 * 只用于会员端（小程序/App）作者发布口；后台官方 / 运营路径不经过这里。
 *
 * <p>默认关闭：只有 sys_config {@code chengyin.author.clear.required} 严格为 {@code true} 才拦（草稿
 * sql/draft_20261222_author_clear_gate_switch.sql，业主确认后执行）。配置缺失、读失败或其他值一律放行，
 * 老客户端与现有首发流程不受影响。
 */
@Service
public class AuthorClearGate {

    public static final String MESSAGE = "请先自己完整玩一遍这条路线再发布";
    public static final String CODE = "AUTHOR_CLEAR_REQUIRED";
    public static final String CONFIG_KEY = "chengyin.author.clear.required";

    private final AuthorTopicInsightMapper insightMapper;
    private final ISysConfigService configService;

    /** 无配置来源 = 闸门关闭（只供单元测试直接构造）。 */
    public AuthorClearGate(AuthorTopicInsightMapper insightMapper) {
        this(insightMapper, null);
    }

    @Autowired
    public AuthorClearGate(AuthorTopicInsightMapper insightMapper, ISysConfigService configService) {
        this.insightMapper = insightMapper;
        this.configService = configService;
    }

    /** 闸门是否开启：仅当配置值严格为 true。 */
    public boolean isEnforced() {
        if (configService == null) return false;
        try {
            String value = configService.selectConfigByKey(CONFIG_KEY);
            return value != null && "true".equalsIgnoreCase(value.trim());
        } catch (Exception ignored) {
            return false;
        }
    }

    /** 发布口用：闸门关闭直接放行（不查通关事实）；开启时要求 owner 或操作人完成过一局。 */
    public boolean allowsPublish(Long topicId, Long... memberIds) {
        return !isEnforced() || hasCleared(topicId, memberIds);
    }

    /**
     * @param topicId   主题
     * @param memberIds 作者本人（主题 owner）及实际操作人；任一人完成过一局即可
     */
    public boolean hasCleared(Long topicId, Long... memberIds) {
        if (topicId == null || topicId <= 0 || memberIds == null) return false;
        List<Long> ids = new ArrayList<>();
        for (Long id : memberIds) {
            if (id != null && id > 0 && !ids.contains(id)) ids.add(id);
        }
        if (ids.isEmpty()) return false;
        return insightMapper.countCompletedRunsByMembers(topicId, ids) > 0;
    }

    /** 拒绝回执的 data：{code:"AUTHOR_CLEAR_REQUIRED"}。 */
    public static Map<String, Object> refusalData() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("code", CODE);
        return data;
    }
}
