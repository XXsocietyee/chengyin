package com.chengyinhub.business.service.author;

import com.chengyinhub.business.mapper.AuthorTopicInsightMapper;
import org.springframework.test.util.ReflectionTestUtils;

import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** r17-L16 §6 测试夹具：真实 {@link AuthorClearGate} + 打桩的通关事实。 */
public final class AuthorClearGateFixtures {
    private AuthorClearGateFixtures() {
    }

    public static AuthorClearGate gate(boolean cleared) {
        AuthorTopicInsightMapper mapper = mock(AuthorTopicInsightMapper.class);
        when(mapper.countCompletedRunsByMembers(anyLong(), anyList())).thenReturn(cleared ? 1 : 0);
        return new AuthorClearGate(mapper);
    }

    /** 给作者发布口注入“作者已完整通关”的事实，原有发布用例保持原断言。 */
    public static <T> T cleared(T controller) {
        ReflectionTestUtils.setField(controller, "authorClearGate", gate(true));
        return controller;
    }
}
