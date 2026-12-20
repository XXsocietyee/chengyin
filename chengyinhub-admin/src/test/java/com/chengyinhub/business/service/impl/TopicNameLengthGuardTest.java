package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.vo.PublicationProblem;
import com.chengyinhub.business.exception.TopicPublicationContentException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** B30(theme-pass 1219):创作者主题名最多 30 字(码点),草稿与发布同口径;老主题名原样回传不拦。 */
class TopicNameLengthGuardTest {

    @Test
    void newNameOverThirtyCharactersIsRefusedWithTheFieldIssue() {
        TopicPublicationContentException.InvalidArgument refused = assertThrows(
                TopicPublicationContentException.InvalidArgument.class,
                () -> CmsTopicServiceImpl.assertTopicNameLength("名".repeat(31), null));
        assertEquals("主题名称最多 30 字", refused.getMessage());
        assertEquals(PublicationProblem.CODE_SIZE_LIMIT_EXCEEDED, refused.getData().getIssues().get(0).getCode());
    }

    @Test
    void thirtyEmojiAndSurroundingSpacesStillFit() {
        assertDoesNotThrow(() -> CmsTopicServiceImpl.assertTopicNameLength("  " + "😀".repeat(30) + " ", null));
        assertDoesNotThrow(() -> CmsTopicServiceImpl.assertTopicNameLength(null, "任意"), "不改名不校验");
    }

    @Test
    void anUnchangedLegacyLongNameKeepsSavingButRenamingToALongOneDoesNot() {
        String legacy = "老".repeat(60);
        assertDoesNotThrow(() -> CmsTopicServiceImpl.assertTopicNameLength(legacy, legacy));
        assertThrows(TopicPublicationContentException.InvalidArgument.class,
                () -> CmsTopicServiceImpl.assertTopicNameLength(legacy + "新", legacy));
    }
}
