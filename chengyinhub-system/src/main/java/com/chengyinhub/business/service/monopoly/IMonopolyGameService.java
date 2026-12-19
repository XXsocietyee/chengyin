package com.chengyinhub.business.service.monopoly;

import java.util.Map;

/** 城市大富翁玩家侧:地图、打卡、圈店、到店、护盾、地契、今日路线、机会卡、设置、流水。 */
public interface IMonopolyGameService
{
    Map<String, Object> me(Long memberId);

    Map<String, Object> nearby(Long memberId, double lat, double lng, Double radiusMeters);

    Map<String, Object> shop(Long memberId, Long shopId);

    Map<String, Object> checkin(Long memberId, Long shopId, MonopolyCommand cmd);

    Map<String, Object> claimStart(Long memberId, Long shopId, MonopolyCommand cmd);

    Map<String, Object> claimConfirm(Long memberId, Long shopId, MonopolyCommand cmd);

    Map<String, Object> arrivalStart(Long memberId, Long shopId, MonopolyCommand cmd);

    Map<String, Object> arrivalConfirm(Long memberId, Long shopId, MonopolyCommand cmd);

    Map<String, Object> shield(Long memberId, Long shopId, MonopolyCommand cmd);

    Map<String, Object> deeds(Long memberId);

    Map<String, Object> myShops(Long memberId);

    Map<String, Object> routeToday(Long memberId, Double lat, Double lng);

    Map<String, Object> drawChance(Long memberId, MonopolyCommand cmd);

    Map<String, Object> updateSettings(Long memberId, boolean showStatus);

    Map<String, Object> ledger(Long memberId, Long beforeId, Integer limit);
}
