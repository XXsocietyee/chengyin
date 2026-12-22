package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.mapper.monopoly.MonopolyBattleMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** 所有随机数在服务端产生并逐次落审计表。 */
class MonopolyDiceServiceTest
{
    @Test
    void everyRollIsRecordedAndInRange()
    {
        MonopolyBattleMapper mapper = mock(MonopolyBattleMapper.class);
        MonopolyDiceService dice = new MonopolyDiceService();
        ReflectionTestUtils.setField(dice, "battleMapper", mapper);
        ReflectionTestUtils.setField(dice, "clock", new MonopolyClock());
        for (int i = 0; i < 500; i++) {
            int v = dice.roll("ATTACK", 9L, 7L, 20, 1);
            assertTrue(v >= 1 && v <= 20);
        }
        verify(mapper, times(500)).insertRoll(eq("ATTACK"), eq(9L), eq(7L), eq(20), anyInt(), eq(1), any());
    }

    @Test
    void outOfRangeSourceIsRefused()
    {
        MonopolyDiceService dice = new MonopolyDiceService();
        ReflectionTestUtils.setField(dice, "battleMapper", mock(MonopolyBattleMapper.class));
        ReflectionTestUtils.setField(dice, "clock", new MonopolyClock());
        dice.setSource(sides -> sides + 1);
        assertThrows(IllegalStateException.class, () -> dice.roll("ATTACK", 1L, 1L, 20, 0));
        assertThrows(IllegalArgumentException.class, () -> dice.draw(0));
    }
}
