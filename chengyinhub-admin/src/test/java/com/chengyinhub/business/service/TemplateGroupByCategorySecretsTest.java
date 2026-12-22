package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.vo.CategoryTemplatesVO;
import com.chengyinhub.business.domain.vo.TemplateLibraryVO;
import com.chengyinhub.business.service.impl.TemplatePublishServiceImpl;
import com.chengyinhub.system.domain.SysCategory;
import com.chengyinhub.system.service.ISysCategoryService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** K3-1224:POST /api/template/groupByCategory 对任意登录玩家开放,不得带出谜底、提示、揭晓或商家指引。 */
class TemplateGroupByCategorySecretsTest {

    @Test
    void categoryCatalogNeverCarriesAnswersOrHints() {
        SysCategory category = new SysCategory();
        category.setId(4L);
        category.setCategoryName("解谜");
        category.setSortId(1L);
        ISysCategoryService categories = mock(ISysCategoryService.class);
        when(categories.selectSysCategoryList(any())).thenReturn(Collections.singletonList(category));

        TemplateLibraryVO row = new TemplateLibraryVO();
        row.setCategoryId(4L);
        row.setTitle("公开题面");
        row.setQuestionAnswer("谜底");
        row.setCorrectAnswer("B");
        row.setHint1("付费提示1");
        row.setHint2("付费提示2");
        row.setAnswerReveal("揭晓");
        row.setMerchantGuide("商家指引");
        ICmsTemplateLibraryService libraries = mock(ICmsTemplateLibraryService.class);
        when(libraries.selectTemplatesByCategoryIds(anyList())).thenReturn(new java.util.ArrayList<>(List.of(row)));

        TemplatePublishServiceImpl service = new TemplatePublishServiceImpl();
        ReflectionTestUtils.setField(service, "categoryService", categories);
        ReflectionTestUtils.setField(service, "templateLibraryService", libraries);

        List<CategoryTemplatesVO> result = service.getTemplatesGroupByCategory();

        TemplateLibraryVO served = result.get(0).getTemplates().get(0);
        assertEquals("公开题面", served.getTitle());
        assertNull(served.getQuestionAnswer());
        assertNull(served.getCorrectAnswer());
        assertNull(served.getHint1());
        assertNull(served.getHint2());
        assertNull(served.getAnswerReveal());
        assertNull(served.getMerchantGuide());
    }
}
