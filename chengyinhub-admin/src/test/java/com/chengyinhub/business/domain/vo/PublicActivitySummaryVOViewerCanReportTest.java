package com.chengyinhub.business.domain.vo;

import com.chengyinhub.business.domain.CmsActivity;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * F2 P1:场次「能否举报」与俱乐部治理举报同一判据 —— 只看场次创建者,不看主题作者。
 * 俱乐部转让后 B 在 A 的主题下开的场次:B 不能举报自己的场次,A 可以举报 B 的场次。
 */
class PublicActivitySummaryVOViewerCanReportTest {

    private static CmsActivity session(Long creator) {
        CmsActivity a = new CmsActivity();
        a.setId(400L);
        a.setMemberId(creator);
        return a;
    }

    @Test
    void sessionCreatorCannotReportOwnSessionEvenUnderSomeoneElsesTopic() {
        assertFalse(PublicActivitySummaryVO.viewerCanReport(session(22L), 22L));
    }

    @Test
    void topicAuthorCanReportSessionCreatedByTheNewOwner() {
        assertTrue(PublicActivitySummaryVO.viewerCanReport(session(22L), 11L));
    }

    @Test
    void guestsCannotReport() {
        assertFalse(PublicActivitySummaryVO.viewerCanReport(session(22L), 0L));
        assertFalse(PublicActivitySummaryVO.viewerCanReport(session(22L), null));
        assertFalse(PublicActivitySummaryVO.viewerCanReport(null, 11L));
    }
}
