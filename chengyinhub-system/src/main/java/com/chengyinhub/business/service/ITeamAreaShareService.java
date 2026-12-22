package com.chengyinhub.business.service;

import java.util.List;
import java.util.Map;

/**
 * 队内大致位置(2026-12-22 业主批准):场次进行中,玩家把约 500 米的大致区域只给【本队队友】看,
 * 每次同意 30 分钟,到点服务端自动结束;至少一位队友也同意时才存、才看。不是路线,不给别队。
 * 与同场路线(ITeamTrailService,给别队看、约 11 米)是两项功能:路由、表态、存储全部分开,互不顶替。
 */
public interface ITeamAreaShareService {

    /** 能否使用、本人是否正在分享、是否已表态、是否有队友正在分享、本人分享到期时间。 */
    Map<String, Object> state(Long memberId, Long activityId);

    /** 本人表态。share=true 从现在起 30 分钟;share=false 立即删除本人表态与已存区域。 */
    Map<String, Object> consent(Long memberId, Long activityId, boolean share);

    /**
     * 上报本人最新一个点(服务端吸附到 500 米格心后才存),取回正在分享的本队队友。
     * points 每项 [lat, lng],只用最新一个可用点;为空时保留已存区域。finished=true 删除本人表态与区域。
     */
    Map<String, Object> sync(Long memberId, Long activityId, List<List<Double>> points, boolean finished);
}
