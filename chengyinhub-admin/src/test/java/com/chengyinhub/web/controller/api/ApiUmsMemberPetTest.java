package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.vo.PublicMemberVO;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.impl.UmsMemberServiceImpl;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

/** 换伙伴:POST /api/user/pet。服务用真的,只把数据库那层换成假的。 */
class ApiUmsMemberPetTest {

    private static final long ME = 42L;
    private final UmsMemberMapper mapper = mock(UmsMemberMapper.class);
    private final UmsMemberServiceImpl members = new UmsMemberServiceImpl();

    ApiUmsMemberPetTest() {
        ReflectionTestUtils.setField(members, "umsMemberMapper", mapper);
        when(mapper.updatePet(anyLong(), anyString())).thenReturn(1);
    }

    @Test
    void missingPetColumnDoesNotBlockProfileOrAcknowledgeUnsavedChoice() {
        var missing = new org.springframework.jdbc.BadSqlGrammarException("pet", "",
                new java.sql.SQLException("Unknown column 'pet' in 'field list'", "42S22", 1054));
        when(mapper.selectPetById(ME)).thenThrow(missing).thenReturn("peng");
        when(mapper.updatePet(ME, "peng")).thenThrow(missing).thenReturn(1);

        assertNull(members.selectPetById(ME));
        org.junit.jupiter.api.Assertions.assertThrows(com.chengyinhub.common.exception.ServiceException.class,
                () -> choose(ME, "peng"));
        assertEquals("peng", members.selectPetById(ME));
        assertEquals(200, choose(ME, "peng").get(AjaxResult.CODE_TAG));
    }

    @Test
    void otherDatabaseFailuresRemainVisible() {
        var other = new org.springframework.jdbc.BadSqlGrammarException("pet", "",
                new java.sql.SQLException("Unknown column 'del_flag' in 'where clause'", "42S22", 1054));
        when(mapper.updatePet(ME, "peng")).thenThrow(other);
        when(mapper.selectPetById(ME)).thenThrow(other);
        org.junit.jupiter.api.Assertions.assertThrows(other.getClass(), () -> members.selectPetById(ME));
        org.junit.jupiter.api.Assertions.assertThrows(other.getClass(), () -> choose(ME, "peng"));
    }

    private AjaxResult choose(Long login, String pet) {
        ApiUmsMemberController controller = new ApiUmsMemberController() {
            @Override public Long getAppUserId() {
                if (login == null) throw new IllegalStateException("没登录");
                return login;
            }
        };
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        return controller.choosePet(Collections.singletonMap("pet", pet));
    }

    @ParameterizedTest
    @ValueSource(strings = {"peng", "douya", "gudu", "mashu", "mian"})
    void eachOfTheFivePetsIsSavedOnMyOwnRowOnly(String pet) {
        AjaxResult res = choose(ME, pet);

        assertEquals(200, res.get(AjaxResult.CODE_TAG));
        assertEquals(Collections.singletonMap("pet", pet), res.get(AjaxResult.DATA_TAG));
        verify(mapper).updatePet(ME, pet);
        verifyNoMoreInteractions(mapper);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", "citou", "PENG", "peng ", "peng' or '1'='1"})
    void anythingElseIsRejectedWithoutTouchingTheDatabase(String pet) {
        assertEquals(400, choose(ME, pet).get(AjaxResult.CODE_TAG));
        verifyNoInteractions(mapper);
    }

    @Test
    void notLoggedInIsRejected() {
        assertEquals("请先登录", choose(null, "mian").get(AjaxResult.MSG_TAG));
        assertEquals("请先登录", choose(0L, "mian").get(AjaxResult.MSG_TAG));
        verifyNoInteractions(mapper);
    }

    @Test
    void sendingTheSameChoiceTwiceGivesTheSameAnswer() {
        assertEquals(choose(ME, "mian").get(AjaxResult.DATA_TAG), choose(ME, "mian").get(AjaxResult.DATA_TAG));
        verify(mapper, times(2)).updatePet(ME, "mian");
    }

    @Test
    void neverChosenOrUnknownReadsAsNull() {
        assertNull(members.selectPetById(ME));
        assertNull(members.selectPetById(null));
        when(mapper.selectPetById(ME)).thenReturn("citou");
        assertNull(members.selectPetById(ME));
        when(mapper.selectPetById(ME)).thenReturn("gudu");
        assertEquals("gudu", members.selectPetById(ME));
    }

    @Test
    void otherPeoplesPublicProfileHasNoPet() {
        assertFalse(Arrays.stream(PublicMemberVO.class.getDeclaredFields()).anyMatch(f -> f.getName().equals("pet")));
    }
}
