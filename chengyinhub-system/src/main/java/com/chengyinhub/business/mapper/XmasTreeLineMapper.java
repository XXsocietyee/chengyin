package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.XmasTreeLine;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/** 圣诞颂歌:树下留给下一个陌生人的一句。 */
public interface XmasTreeLineMapper {
    /** 唯一键 (route_session_id, node_id):一局一棵树一句,重复插入抛 DuplicateKeyException */
    int insertXmasTreeLine(XmasTreeLine line);

    /** 这一局在这棵树下留过的那句(任何状态) */
    XmasTreeLine selectByRunAndNode(@Param("routeSessionId") Long routeSessionId, @Param("nodeId") Long nodeId);

    /** 第 stopNo 棵树下最近 100 句可展示的(status=1),排除自己;cityCode 为空 = 全国 */
    List<XmasTreeLine> selectShownForStop(@Param("stopNo") Integer stopNo, @Param("cityCode") String cityCode,
                                          @Param("memberId") Long memberId);

    /** 这个据点在路线里排第几(按 sort_id, id;1 起)。只数有坐标的据点:章内时刻(T+60..,无坐标)不算树,否则后面的树号会被时刻撑大(集成 2026-12-14) */
    int selectStopNo(@Param("topicId") Long topicId, @Param("nodeId") Long nodeId);
}
