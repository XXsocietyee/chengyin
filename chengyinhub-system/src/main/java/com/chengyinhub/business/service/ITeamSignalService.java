package com.chengyinhub.business.service;

import java.util.Map;
import java.util.UUID;

/**
 * r17 L34 普通队伍的定向互动与本队短句。所有方法都先按 ActivityTeamScope 认定「本人这一场在哪支队」;
 * 席位号只在这支队里有意义,成员编号不下发。
 */
public interface ITeamSignalService {

    /** 本人视角;不在队伍里(或只剩自己)返回 {available:false}。 */
    Map<String, Object> state(Long memberId, Long activityId);

    Map<String, Object> send(Long memberId, Long activityId, Integer toSlot, String kind, UUID requestId);

    Map<String, Object> mute(Long memberId, Long activityId, Integer slot, Boolean muted,
                             Integer expectedRevision, UUID requestId);

    /** 举报送达本人的一条互动,进现有审核工作台(audit_task,bizType=TEAM_SIGNAL)。 */
    Map<String, Object> report(Long memberId, Long activityId, String signalId, String reason, UUID requestId);

    /** 发一句平台短句到本队群聊。 */
    Map<String, Object> phrase(Long memberId, Long activityId, String phraseId, UUID requestId);
}
