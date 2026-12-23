package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.UmsCommentMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.*;

/** 开关与跳表的边界;真实 SQL 由 AccountPublicContentErasureMySqlIT 验证。 */
class AccountPublicContentEraserTest {

    private final List<Object> mocks = new ArrayList<>();

    private AccountPublicContentEraser eraser(boolean enabled) {
        AccountPublicContentEraser eraser = new AccountPublicContentEraser();
        for (Field field : AccountPublicContentEraser.class.getDeclaredFields()) {
            if (!field.isAnnotationPresent(org.springframework.beans.factory.annotation.Autowired.class)) continue;
            Object mock = mock(field.getType());
            mocks.add(mock);
            ReflectionTestUtils.setField(eraser, field.getName(), mock);
        }
        ReflectionTestUtils.setField(eraser, "enabled", enabled);
        return eraser;
    }

    @Test
    void theSwitchIsOffByDefaultAndThenNothingIsReadOrWritten() {
        AccountPublicContentEraser eraser = eraser(false);
        assertFalse(new AccountPublicContentEraser().enabled(), "默认关");

        eraser.erase(5101L);
        assertEquals(0, eraser.releaseHeld(new Date()));

        mocks.forEach(mock -> verifyNoInteractions(mock));
    }

    @Test
    void aMissingTableSkipsItsStepButAnSqlErrorFailsTheDeletion() {
        AccountPublicContentEraser eraser = eraser(true);
        AccountDeregistrationMapper tables = (AccountDeregistrationMapper) ReflectionTestUtils.getField(eraser, "deregistrationMapper");
        UmsCommentMapper comments = (UmsCommentMapper) ReflectionTestUtils.getField(eraser, "commentMapper");
        when(tables.selectExistingTables(anyCollection())).thenReturn(List.of("coop_review"));

        eraser.erase(5101L);
        verifyNoInteractions(comments);

        when(tables.selectExistingTables(anyCollection())).thenReturn(List.of("ums_comment", "audit_task"));
        when(comments.eraseByMember(any(), any())).thenThrow(new IllegalStateException("fixture"));
        assertThrows(IllegalStateException.class, () -> eraser.erase(5101L), "不得吞掉错误,整笔注销要回滚");
    }
}
