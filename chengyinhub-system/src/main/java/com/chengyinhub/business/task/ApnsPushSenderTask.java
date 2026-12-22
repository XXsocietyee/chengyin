package com.chengyinhub.business.task;

import com.chengyinhub.business.service.push.ApnsPushSender;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * APNs 推送发送任务(sys_job「APNs 推送发送」,默认暂停;经 MySqlSchedulerCoordinator 只在调度主节点执行)。
 * 开关 feature.flag.apnsPush 关或 APNs 未配置时不调用苹果。
 */
@Component("apnsPushSenderTask")
public class ApnsPushSenderTask
{
    @Autowired
    private ApnsPushSender sender;

    public void run()
    {
        if (com.chengyinhub.common.config.RestoreDispatchGuard.isRestoreMode()) return;
        sender.runOnce();
    }
}
