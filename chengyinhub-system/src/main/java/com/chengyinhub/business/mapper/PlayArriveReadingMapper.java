package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.PlayArriveReading;

/**
 * L05 /arrive 定位读数留痕。唯一写入方:ArriveLocationReadingRecorder。
 */
public interface PlayArriveReadingMapper {
    int insertReading(PlayArriveReading reading);
}
