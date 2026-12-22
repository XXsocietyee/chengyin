package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** r17-L18 round-2:lint 自身出错时给自己的码,不借用「判错回复泄露答案」。 */
class GameplayContentLintGuardEntryTest {

    @Test
    void lintCrashIsReportedUnderItsOwnCodeNotAsAnAnswerLeak() {
        TopicPublicationContentGuard guard = new TopicPublicationContentGuard();
        CmsTopicNodeMapper nodes = mock(CmsTopicNodeMapper.class);
        when(nodes.selectCmsTopicNodeList(any())).thenThrow(new IllegalStateException("db down"));
        ReflectionTestUtils.setField(guard, "cmsTopicNodeMapper", nodes);
        ReflectionTestUtils.setField(guard, "cmsMemberTemplateMapper", mock(CmsMemberTemplateMapper.class));
        CmsTopic topic = new CmsTopic();
        topic.setId(7L);

        List<TopicPublicationContentGuard.PublicationProblem> problems = new ArrayList<>();
        guard.collectGameplayContentLint(problems, topic);

        assertEquals(1, problems.size());
        assertEquals(GameplayContentLint.CODE_LINT_UNAVAILABLE, problems.get(0).getCode());
        assertNotEquals(GameplayContentLint.CODE_FAIL_REPLY_LEAK, problems.get(0).getCode());
        assertEquals("WARN", problems.get(0).getLevel().toUpperCase());
        assertTrue(problems.get(0).getMessage().contains("没有完成"));
    }
}
