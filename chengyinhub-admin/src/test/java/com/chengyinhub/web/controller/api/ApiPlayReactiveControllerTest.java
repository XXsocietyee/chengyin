package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.IReactiveLineService;
import com.chengyinhub.business.service.support.reactive.ReactiveLineRequest;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** L13:客户端只能问非判定类触发点;活动局的主题以活动为准。 */
class ApiPlayReactiveControllerTest {

    private ApiPlayReactiveController controller(IReactiveLineService service, ICmsActivityService activities, long member) {
        ApiPlayReactiveController c = Mockito.spy(new ApiPlayReactiveController());
        ReflectionTestUtils.setField(c, "reactiveLineService", service);
        ReflectionTestUtils.setField(c, "cmsActivityService", activities);
        Mockito.doReturn(member).when(c).getAppUserId();
        return c;
    }

    @Test
    void judgementConceptsAreServerOnly() {
        IReactiveLineService service = mock(IReactiveLineService.class);
        ApiPlayReactiveController c = controller(service, mock(ICmsActivityService.class), 9L);
        for (String concept : new String[] { "KIT_FAIL", "KIT_PASS", "HINT_REQUEST" }) {
            AjaxResult r = c.line(null, 3L, 7L, concept, "wrongReply");
            assertEquals(500, r.get(AjaxResult.CODE_TAG), concept);
        }
        verify(service, never()).query(any());
    }

    @Test
    void activityScopeWinsAndTopicMismatchIsRejected() {
        IReactiveLineService service = mock(IReactiveLineService.class);
        ICmsActivityService activities = mock(ICmsActivityService.class);
        CmsActivity activity = new CmsActivity();
        activity.setTopicId(3L);
        when(activities.selectCmsActivityById(70L)).thenReturn(activity);
        when(service.query(any())).thenReturn(Map.of("text", "到啦"));
        ApiPlayReactiveController c = controller(service, activities, 9L);
        assertEquals(500, c.line(70L, 4L, null, "ARRIVE", "npc").get(AjaxResult.CODE_TAG));
        AjaxResult ok = c.line(70L, null, 12L, "ARRIVE", "npc");
        assertEquals(200, ok.get(AjaxResult.CODE_TAG));
        ArgumentCaptor<ReactiveLineRequest> request = ArgumentCaptor.forClass(ReactiveLineRequest.class);
        verify(service).query(request.capture());
        assertEquals(9L, request.getValue().getMemberId());
        assertEquals(70L, request.getValue().getActivityId());
        assertEquals(3L, request.getValue().getTopicId());
        assertEquals(12L, request.getValue().getNodeId());
    }

    @Test
    void anonymousIsRejected() {
        IReactiveLineService service = mock(IReactiveLineService.class);
        assertEquals(500, controller(service, mock(ICmsActivityService.class), 0L)
                .line(null, 3L, null, "ARRIVE", "npc").get(AjaxResult.CODE_TAG));
        verify(service, never()).query(any());
    }
}
