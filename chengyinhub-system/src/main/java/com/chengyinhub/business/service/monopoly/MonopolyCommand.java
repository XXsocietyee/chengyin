package com.chengyinhub.business.service.monopoly;

/**
 * 一次写操作的公共入参。
 *
 * @param requestId 幂等键(Idempotency-Key 头或 body.requestId)
 * @param deviceId  设备标识(X-Device-Id 头),反小号用
 * @param location  此刻定位(需要到场的操作必填)
 * @param photoUrl  打卡照片(打卡必填,已经过上传接口的内容安全)
 * @param raise     抢夺时是否加注
 */
public record MonopolyCommand(String requestId, String deviceId, MonopolyGuardService.Location location,
                              String photoUrl, boolean raise)
{
}
