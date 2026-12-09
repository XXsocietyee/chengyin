package com.chengyinhub.business.util;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ThemeLookTest
{
    @Test
    void storyReadoutsForTheBriefPage()
    {
        assertEquals("{\"style\":\"STARDUST\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"story\":{\"year\":1930,\"guide\":\"白袜团长\",\"povs\":[\"周伯\",\"林眠\"]}}",
                ThemeLook.normalize("{\"style\":\"STARDUST\",\"story\":{\"year\":1930,\"guide\":\" 白袜团长 \",\"povs\":[\"周伯\",\"林眠\"]}}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"STARDUST\",\"story\":{\"year\":0}}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"STARDUST\",\"story\":{\"x\":1}}"));
    }

    /** audit AU-X11:与小程序 theme-look.js storyOf 同口径(tests/unit/theme-look-universal-1208.test.js 用同一组输入断言同一结果)。 */
    @Test
    void storyTruncatesLikeTheClient()
    {
        assertEquals("{\"style\":\"STARDUST\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"story\":{\"guide\":\"一二三四五六七八九十一二\",\"povs\":[\"甲\",\"一二三四五六七八\",\"丙\",\"丁\",\"戊\"]}}",
                ThemeLook.normalize("{\"style\":\"STARDUST\",\"story\":{\"guide\":\" 一二三四五六七八九十一二三 \",\"povs\":[\"甲\",\"一二三四五六七八九\",\" \",\"丙\",\"丁\",\"戊\",\"己\"]}}"));
        assertEquals("{\"style\":\"STARDUST\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\"}",
                ThemeLook.normalize("{\"style\":\"STARDUST\",\"story\":{\"guide\":\" \",\"povs\":[]}}"));
        // proto/finale-r7:通关页「收下……」(20 字)与纪念卡印记(6 字)
        assertEquals("{\"style\":\"PAPER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"story\":{\"keep\":\"收下这封终于送到的信\",\"mark\":\"一二三四五六\"}}",
                ThemeLook.normalize("{\"style\":\"PAPER\",\"story\":{\"keep\":\" 收下这封终于送到的信 \",\"mark\":\"一二三四五六七\"}}"));
    }

    @Test
    void absentKeepsOldValueAndBlankResetsToDefault()
    {
        assertNull(ThemeLook.normalize(null));
        assertEquals("", ThemeLook.normalize("  "));
    }

    @Test
    void canonicalizesCaseAndFillsTransitionAndFont()
    {
        assertEquals("{\"style\":\"CYBER\",\"params\":{\"neon\":\"CYAN_PINK\",\"current\":\"HIGH\"},\"transition\":\"AUTO\",\"storyFont\":\"HAND\"}",
                ThemeLook.normalize("{\"style\":\"cyber\",\"params\":{\"current\":\"high\",\"neon\":\"cyan_pink\"}}"));
        assertEquals("{\"style\":\"PAPER\",\"params\":{},\"transition\":\"WARP\",\"storyFont\":\"KAI\"}",
                ThemeLook.normalize("{\"style\":\"PAPER\",\"transition\":\"warp\",\"storyFont\":\"kai\"}"));
    }

    @Test
    void everyStyleAcceptsItsOwnParams()
    {
        ThemeLook.normalize("{\"style\":\"STARDUST\",\"params\":{\"density\":\"DENSE\",\"drift\":\"FAST\",\"tone\":\"COOL\"}}");
        ThemeLook.normalize("{\"style\":\"PAPER\",\"params\":{\"paper\":\"XUAN\",\"grain\":\"HEAVY\",\"stamp\":\"SEAL\"}}");
        ThemeLook.normalize("{\"style\":\"SURVIVAL\",\"params\":{\"climate\":\"SAND\",\"volatility\":\"VIOLENT\",\"edge\":\"OFF\"}}");
        ThemeLook.normalize("{\"style\":\"CYBER\",\"params\":{\"neon\":\"RED_CYAN\",\"current\":\"LOW\",\"glitch\":\"OFF\"}}");
    }

    @Test
    void rejectsAnythingOutsideTheCatalog()
    {
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"SUN\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"params\":{\"climate\":\"STORM\"}}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"params\":{\"neon\":\"#FF00FF\"}}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"transition\":\"EXPLODE\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"storyFont\":\"COMIC\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"color\":\"red\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":1}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("[\"CYBER\"]"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("not json"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"palette\":\"GREEN\"}"));
    }

    @Test
    void themePaletteIsOptionalAndBoldItalicFontIsAccepted()
    {
        assertEquals("{\"style\":\"PAPER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"BOLD\",\"palette\":\"YELLOW\"}",
                ThemeLook.normalize("{\"style\":\"paper\",\"storyFont\":\"bold\",\"palette\":\"yellow\"}"));
        // 不传 / 空串 = 各章沿用自己的章节配色,输出里不出现 palette
        assertEquals("{\"style\":\"PAPER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\"}",
                ThemeLook.normalize("{\"style\":\"PAPER\",\"palette\":\"\"}"));
    }

    @Test
    void survivalWeatherAndChapterTimes()
    {
        assertEquals("{\"style\":\"SURVIVAL\",\"params\":{\"climate\":\"SAND\"},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"times\":[\"DAWN\",\"\",\"DUSK\"]}",
                ThemeLook.normalize("{\"style\":\"SURVIVAL\",\"params\":{\"climate\":\"sand\"},\"times\":[\"dawn\",\"\",\"dusk\",\"\"]}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"SURVIVAL\",\"params\":{\"climate\":\"WINTER\"}}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"SURVIVAL\",\"times\":[\"NOON\",\"MIDNIGHT\"]}"));
        // proto-1208 theme 车道:每章时间段放开到所有风格(原先只有末世,旧断言「纸本带 times 拒绝」改为接受)
        assertEquals("{\"style\":\"PAPER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"times\":[\"NOON\"]}",
                ThemeLook.normalize("{\"style\":\"PAPER\",\"times\":[\"NOON\"]}"));
    }

    /** proto-1208 theme 车道:每章天气 / 时段对所有风格开放,键序与小程序 serializeLook 一致(weathers 在 companion 之后、story 之前)。 */
    @Test
    void perChapterWeatherAndTimeForEveryStyle()
    {
        for (String style : new String[]{"STARDUST", "PAPER", "SURVIVAL", "CYBER"})
        {
            assertEquals("{\"style\":\"" + style + "\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"times\":[\"DAWN\",\"\",\"NIGHT\"],\"weathers\":[\"\",\"SNOW\"]}",
                    ThemeLook.normalize("{\"style\":\"" + style.toLowerCase() + "\",\"times\":[\"dawn\",\"\",\"night\",\"\"],\"weathers\":[\"\",\"snow\",\"\"]}"));
        }
        assertEquals("{\"style\":\"CYBER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"companion\":\"CAT\",\"weathers\":[\"RAIN\"],\"story\":{\"year\":1999}}",
                ThemeLook.normalize("{\"story\":{\"year\":1999},\"weathers\":[\"rain\"],\"companion\":\"cat\",\"style\":\"CYBER\"}"));
        assertEquals("{\"style\":\"CYBER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\"}",
                ThemeLook.normalize("{\"style\":\"CYBER\",\"weathers\":[\"\",\"\"]}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"weathers\":[\"SAND\"]}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"weathers\":\"RAIN\"}"));
        StringBuilder many = new StringBuilder("{\"style\":\"CYBER\",\"weathers\":[");
        for (int i = 0; i < 61; i++)
        {
            many.append(i == 0 ? "" : ",").append("\"\"");
        }
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize(many.append("]}").toString()));
    }

    /** proto-1208 theme 车道:圣诞只属于官方圣诞寻树主题 —— 作者新建 / 编辑不能选上,已是圣诞的主题可原样保存。 */
    @Test
    void creatorCannotPickXmasUnlessTopicAlreadyHasIt()
    {
        String xmas = "{\"style\":\"STARDUST\",\"palette\":\"XMAS\"}";
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalizeForCreator(xmas, null));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalizeForCreator(xmas, ""));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalizeForCreator(xmas, "{\"style\":\"STARDUST\",\"palette\":\"RED\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalizeForCreator(xmas, "not json"));
        String stored = "{\"style\":\"STARDUST\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"palette\":\"XMAS\"}";
        assertEquals(stored, ThemeLook.normalizeForCreator(xmas, stored));
        // 其余配色与「不改 / 恢复默认」照常;已是圣诞的主题也可以换走
        assertNull(ThemeLook.normalizeForCreator(null, stored));
        assertEquals("", ThemeLook.normalizeForCreator(" ", null));
        assertEquals("{\"style\":\"PAPER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"palette\":\"RED\"}",
                ThemeLook.normalizeForCreator("{\"style\":\"PAPER\",\"palette\":\"RED\"}", stored));
    }

    @Test
    void textFxIsOptionalLowercaseAndFromTheCatalog()
    {
        assertEquals("{\"style\":\"CYBER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"textFx\":\"decode\"}",
                ThemeLook.normalize("{\"style\":\"CYBER\",\"textFx\":\"Decode\"}"));
        assertEquals("{\"style\":\"CYBER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\"}",
                ThemeLook.normalize("{\"style\":\"CYBER\",\"textFx\":\"\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"PAPER\",\"textFx\":\"page\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"PAPER\",\"textFx\":\"stamp\"}"));
    }

    /** 2026-11-22 业主:主题底图可单独选(look.map),与小程序 theme-look.js MAPS 同口径;不传 = 按风格。 */
    @Test
    void optionalMapOverridesStyleMapAndIsLowercase()
    {
        for (String map : new String[]{"white", "black", "paper", "2077"})
        {
            assertEquals("{\"style\":\"STARDUST\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"map\":\"" + map + "\"}",
                    ThemeLook.normalize("{\"style\":\"STARDUST\",\"map\":\"" + map.toUpperCase() + "\"}"));
        }
        // 与 palette / textFx 同排:palette 在前、textFx 在后,规范输出与小程序 serializeLook 键序一致
        assertEquals("{\"style\":\"PAPER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"palette\":\"RED\",\"map\":\"2077\",\"textFx\":\"ink\"}",
                ThemeLook.normalize("{\"style\":\"PAPER\",\"textFx\":\"ink\",\"map\":2077,\"palette\":\"red\"}"));
        assertEquals("{\"style\":\"CYBER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\"}",
                ThemeLook.normalize("{\"style\":\"CYBER\",\"map\":\"\"}"));
        assertEquals("{\"style\":\"CYBER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\"}",
                ThemeLook.normalize("{\"style\":\"CYBER\",\"map\":null}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"map\":\"night\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"map\":{}}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"map\":1}"));
    }

    @Test
    void xmasPaletteOnlyOnStardustAndSurvivalHasSnowAndFog()
    {
        // xfer-20261207:第 5 种外观「圣诞」= 星尘 + XMAS;别的风格配 XMAS 拒绝
        assertEquals("{\"style\":\"STARDUST\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"palette\":\"XMAS\"}",
                ThemeLook.normalize("{\"style\":\"stardust\",\"palette\":\"xmas\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"PAPER\",\"palette\":\"XMAS\"}"));
        assertEquals("{\"style\":\"SURVIVAL\",\"params\":{\"climate\":\"SNOW\"},\"transition\":\"AUTO\",\"storyFont\":\"HAND\"}",
                ThemeLook.normalize("{\"style\":\"SURVIVAL\",\"params\":{\"climate\":\"snow\"}}"));
        assertEquals("{\"style\":\"SURVIVAL\",\"params\":{\"climate\":\"FOG\"},\"transition\":\"AUTO\",\"storyFont\":\"HAND\"}",
                ThemeLook.normalize("{\"style\":\"SURVIVAL\",\"params\":{\"climate\":\"FOG\"}}"));
    }
    /** xfer-20261207 HOME 编辑器:通用外观项任何主题可配,不设 = 跟随风格;键序与小程序 serializeLook 一致;圣诞不是可选的一款。 */
    @Test
    void universalLookOptionsAreOptionalUppercaseAndOrdered()
    {
        assertEquals("{\"style\":\"PAPER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\",\"palette\":\"RED\","
                        + "\"gate\":\"CYBER\",\"pop\":\"STARDUST\",\"bag\":\"SURVIVAL\",\"answer\":\"PAPER\",\"weather\":\"SNOW\",\"tod\":\"DUSK\","
                        + "\"press\":\"PLAIN\",\"intro\":\"OFF\",\"companion\":\"CAT\"}",
                ThemeLook.normalize("{\"companion\":\"cat\",\"intro\":\"off\",\"press\":\"plain\",\"tod\":\"dusk\",\"weather\":\"snow\",\"answer\":\"paper\","
                        + "\"bag\":\"survival\",\"pop\":\"stardust\",\"gate\":\"cyber\",\"palette\":\"red\",\"style\":\"paper\"}"));
        assertEquals("{\"style\":\"CYBER\",\"params\":{},\"transition\":\"AUTO\",\"storyFont\":\"HAND\"}",
                ThemeLook.normalize("{\"style\":\"CYBER\",\"gate\":\"\",\"companion\":null}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"pop\":\"XMAS\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"gate\":\"PYRAMID\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"weather\":\"SAND\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"SURVIVAL\",\"weather\":\"RAIN\"}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"intro\":true}"));
        assertThrows(IllegalArgumentException.class, () -> ThemeLook.normalize("{\"style\":\"CYBER\",\"companion\":\"DOG\"}"));
    }
}
