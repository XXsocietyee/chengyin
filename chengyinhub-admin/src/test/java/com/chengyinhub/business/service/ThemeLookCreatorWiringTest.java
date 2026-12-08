package com.chengyinhub.business.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** proto-1208 theme 车道:圣诞外观只属于官方圣诞寻树主题 —— 作者建题 / 编辑两条写入口都要走 ThemeLook.normalizeForCreator。 */
class ThemeLookCreatorWiringTest
{
    /** 建题 / 编辑两条写入口都必须走 normalizeForCreator(源码接线,同 ProductSourceWiringTest 的做法)。 */
    @Test
    void topicServiceUsesCreatorRuleOnBothWritePaths() throws Exception
    {
        String src = WiringSource.read("chengyinhub-system/src/main/java/com/chengyinhub/business/service/impl/CmsTopicServiceImpl.java");
        assertEquals(true, src.contains("topic.setLookJson(com.chengyinhub.business.util.ThemeLook.normalizeForCreator(dto.getLook(), null))"));
        assertEquals(true, src.contains("patch.setLookJson(com.chengyinhub.business.util.ThemeLook.normalizeForCreator(dto.getLook(), exist.getLookJson()))"));
        assertEquals(false, src.contains("ThemeLook.normalize(dto.getLook())"));
    }

}
