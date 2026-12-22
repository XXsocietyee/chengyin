package com.chengyinhub.business.service.trusted;

import com.chengyinhub.business.service.support.TrustedPublisherList;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 名单解析:空 = 关闭;任何一项不是正整数都让启动失败,报错只指位置、不回显内容。会员号全是合成值。 */
class TrustedPublisherListTest {

    @Test
    void emptyOrBlankMeansOff() {
        for (String raw : new String[]{null, "", "   "}) {
            TrustedPublisherList list = new TrustedPublisherList(raw);
            assertFalse(list.isEnabled());
            assertEquals(0, list.size());
            assertFalse(list.contains(1L));
            assertFalse(list.contains(null));
        }
    }

    @Test
    void positiveNumbersAreAccepted() {
        TrustedPublisherList list = new TrustedPublisherList(" 101, 202 ,101");
        assertTrue(list.isEnabled());
        assertEquals(2, list.size());
        assertTrue(list.contains(101L));
        assertTrue(list.contains(202L));
        assertFalse(list.contains(303L));
    }

    @Test
    void wrongEntriesStopTheStartWithAClearMessageWithoutEchoingTheValue() {
        String[] wrong = {"0", "-5", "12a34", "1.5", "101,,202", "101,", "abc", "1234567890123456789012"};
        for (String raw : wrong) {
            IllegalStateException e = assertThrows(IllegalStateException.class, () -> new TrustedPublisherList(raw), raw);
            assertTrue(e.getMessage().startsWith(TrustedPublisherList.PROPERTY), e.getMessage());
            assertTrue(e.getMessage().contains("不是正整数会员号"), e.getMessage());
            assertFalse(e.getMessage().contains("12a34"), "报错不回显名单内容");
        }
        IllegalStateException second = assertThrows(IllegalStateException.class,
                () -> TrustedPublisherList.parse("101,x"));
        assertTrue(second.getMessage().contains("第 2 项"), second.getMessage());
    }
}
