package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.BizEventLog;
import com.chengyinhub.business.domain.vo.RecommendationItemVO;

import java.util.List;

/**
 * P3 推荐服务。
 */
public interface IRecommendationService {
    void updateProfileFromEvent(BizEventLog event);

    /**
     * 推荐列表。本人的「使用数据」不允许采集时（关掉、App 会话里没同意过、或开关读不到），只给通用列表（冷启动），
     * 不读本人的推荐分。
     *
     * @param loginChannel 发起请求的会话渠道（LoginAppUser.loginChannel）；读不到时传 IAnalyticsPreferenceService.CHANNEL_UNREADABLE
     */
    List<RecommendationItemVO> listForMember(Long memberId, String candidateType, int limit, String loginChannel);
}
