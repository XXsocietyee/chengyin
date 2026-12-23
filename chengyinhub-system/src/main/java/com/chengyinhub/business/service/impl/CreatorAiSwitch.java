package com.chengyinhub.business.service.impl;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.chengyinhub.business.service.ai.AiServiceException;
import com.chengyinhub.system.service.ISysConfigService;

/**
 * 俱乐部/商家创作文本助手(组题、主题草稿、节点/模板/章节、任务建议、活动策划、店铺参谋解读、
 * 发布预检里的模型评估)的总开关,每次请求现读 sys_config。
 *
 * <p>与其它 feature.flag.* 相反:无此行或值为空 = 开(保持现状);只有明确的其它值才关
 * ("false"/"0" 等)。非空值按 NpcFeatureFlags.flagOn 同口径:"true"(忽略大小写)或 "1" 为开。
 * 读配置本身失败也按开处理,只记一行日志。
 *
 * <p>不管拍照识别、门店角色对话/语音、ai.model.enabled、ai.vision.enabled 与额度。
 */
@Component
public class CreatorAiSwitch
{
    private static final Logger log = LoggerFactory.getLogger(CreatorAiSwitch.class);

    static final String CONFIG_KEY = "feature.flag.creatorAi";

    /** 关闭时给用户的唯一一句话。 */
    public static final String OFF_MESSAGE = "AI 辅助暂未开放";

    @Autowired
    private ISysConfigService configService;

    public boolean isOn()
    {
        String value;
        try
        {
            value = configService.selectConfigByKey(CONFIG_KEY);
        }
        catch (RuntimeException e)
        {
            log.warn("[CreatorAi] 开关读取失败,按开处理: {}", e.toString());
            return true;
        }
        if (value == null || value.trim().isEmpty()) return true;
        return "true".equalsIgnoreCase(value) || "1".equals(value);
    }

    /** 关闭时抛与现有 AI 拒绝同形的异常;调用方须在额度、候选查询、写库之前调用。 */
    public void requireOn()
    {
        if (!isOn()) throw new AiServiceException(OFF_MESSAGE);
    }
}
