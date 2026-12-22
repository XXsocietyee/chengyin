package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.vo.PublicTopicListVO;
import com.chengyinhub.business.domain.vo.TopicInfoVO;
import com.chengyinhub.common.utils.bean.BeanUtils;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** c1-P1-3:/api/topic/info-to-user 新增 difficulty —— 与公开列表同一推导;推不出时整字段不下发(老客户端不受影响)。 */
class TopicInfoDifficultyTest {

    @Test
    void detailCarriesTheSameDifficultyAsThePublicList() throws Exception {
        CmsTopic topic = new CmsTopic();
        topic.setSubtitle("★★★ 硬核推理");
        TopicInfoVO vo = new TopicInfoVO();
        BeanUtils.copyBeanProp(vo, topic);
        vo.setDifficulty(PublicTopicListVO.resolveTierAndDifficulty(topic)[1]);
        assertEquals("hard", vo.getDifficulty());
        assertEquals(PublicTopicListVO.from(topic).getDifficulty(), vo.getDifficulty());
        assertTrue(new ObjectMapper().writeValueAsString(vo).contains("\"difficulty\":\"hard\""));
    }

    @Test
    void unknownDifficultyIsOmitted() throws Exception {
        TopicInfoVO vo = new TopicInfoVO();
        vo.setDifficulty(null);
        assertFalse(new ObjectMapper().writeValueAsString(vo).contains("difficulty"));
    }
}
