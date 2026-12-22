package com.chengyinhub.business.service.author;

import com.chengyinhub.business.mapper.AuthorTopicInsightMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * r17-L16 §6 UGC 先通关再发布：作者在这条路线上至少有一局已完成（topic_route_session status=1）才可提交发布。
 * 只用于会员端（小程序/App）作者发布口；后台官方 / 运营路径不经过这里。
 */
@Service
public class AuthorClearGate {

    public static final String MESSAGE = "请先自己完整玩一遍这条路线再发布";
    public static final String CODE = "AUTHOR_CLEAR_REQUIRED";

    private final AuthorTopicInsightMapper insightMapper;

    @Autowired
    public AuthorClearGate(AuthorTopicInsightMapper insightMapper) {
        this.insightMapper = insightMapper;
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
