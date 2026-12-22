package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.OmsTicket;
import com.chengyinhub.business.mapper.ClubLeaderMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.OmsTicketMapper;
import com.chengyinhub.business.service.support.TopicPublishCheckService.PublishCheckIssue;
import com.chengyinhub.common.constant.ProductType;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 城市自玩路线的开售预告:开售审核通过时才会拒的问题,在 publish-check 里先以 warn 列出。
 * 每条用例都同时用开售终检的同一份规则({@link TopicSaleTimeValidator})核对「预告 = 终检会拒」。
 */
class CitySelfPlaySaleReadinessTest {

    private static final Instant NOW = Instant.parse("2026-12-22T04:00:00Z");
    private static final Supplier<List<CoopOrderLineupSource.LineupEntry>> NO_LINEUP = Collections::emptyList;

    @Test
    void goodClubRouteHasNoSaleWarning() {
        assertEquals(Set.of(), codes(route(), true, NO_LINEUP));
    }

    @Test
    void missingDatesWithoutSaleEndIsSaleDatesMissing() {
        CmsTopic topic = route();
        topic.setStartDate(null); topic.setEndDate(null); topic.setSaleEndAt(null);
        List<PublishCheckIssue> issues = warnings(topic, true, NO_LINEUP);
        assertEquals(Set.of(CitySelfPlaySaleReadiness.CODE_SALE_DATES_MISSING), codes(issues));
        PublishCheckIssue issue = issues.get(0);
        assertEquals(PublishCheckIssue.LEVEL_WARN, issue.getLevel());
        assertEquals("startDate/endDate", issue.getField());
        assertEquals(CitySelfPlaySaleReadiness.SOURCE, issue.getSource());
        assertTrue(!issue.getMessage().isEmpty());
        assertRefusedAtSale(topic, "主题没有售票截止时间");
    }

    @Test
    void onlyOneDateMissingIsAlsoSaleDatesMissing() {
        CmsTopic topic = route();
        topic.setStartDate(null);
        assertEquals(Set.of(CitySelfPlaySaleReadiness.CODE_SALE_DATES_MISSING), codes(topic, true, NO_LINEUP));
        assertRefusedAtSale(topic, "topic.startDate 与 topic.endDate 必须同时存在");
    }

    @Test
    void datesWithoutSaleEndIsSaleEndMissing() {
        CmsTopic topic = route();
        topic.setSaleEndAt(null);
        List<PublishCheckIssue> issues = warnings(topic, true, NO_LINEUP);
        assertEquals(Set.of(CitySelfPlaySaleReadiness.CODE_SALE_END_MISSING), codes(issues));
        assertEquals("saleEndAt", issues.get(0).getField());
        assertRefusedAtSale(topic, "主题没有售票截止时间");
    }

    @Test
    void saleEndAfterRouteEndIsReported() {
        CmsTopic topic = route();
        topic.setSaleEndAt(Date.from(topic.getEndDate().toInstant().plusSeconds(2 * 86400L)));
        List<PublishCheckIssue> issues = warnings(topic, true, NO_LINEUP);
        assertEquals(Set.of(CitySelfPlaySaleReadiness.CODE_SALE_END_AFTER_ROUTE_END), codes(issues));
        assertEquals("saleEndAt", issues.get(0).getField());
        assertRefusedAtSale(topic, "售票截止时间不能晚于主题结束时间");
    }

    /** 结束日当天 23:59 仍在主题结束(次日 0 点,上海)之内:不报。与终检同一个边界。 */
    @Test
    void saleEndOnTheLastDayIsNotAfterRouteEnd() {
        CmsTopic topic = route();
        topic.setSaleEndAt(Date.from(topic.getEndDate().toInstant().plusSeconds(86400L - 60L)));
        assertEquals(Set.of(), codes(topic, true, NO_LINEUP));
    }

    @Test
    void saleEndInThePastIsSaleEndPassed() {
        CmsTopic topic = route();
        topic.setStartDate(Date.from(NOW.minusSeconds(10 * 86400L)));
        topic.setSaleEndAt(Date.from(NOW.minusSeconds(60)));
        List<PublishCheckIssue> issues = warnings(topic, true, NO_LINEUP);
        assertEquals(Set.of(CitySelfPlaySaleReadiness.CODE_SALE_END_PASSED), codes(issues));
        assertEquals("saleEndAt", issues.get(0).getField());
        assertRefusedAtSale(topic, "开售时间必须早于售票截止时间");
    }

    @Test
    void noOwnClubAndNoOrganizerIsSaleClubRequired() {
        CmsTopic topic = route();
        topic.setClubId(null);
        topic.setOpenClubPool(0);
        List<PublishCheckIssue> issues = warnings(topic, false, NO_LINEUP);
        assertEquals(Set.of(CitySelfPlaySaleReadiness.CODE_SALE_CLUB_REQUIRED), codes(issues));
        assertEquals("clubId", issues.get(0).getField());
    }

    @Test
    void openPoolWithoutRecruitDeadlineIsSaleClubRequired() {
        CmsTopic topic = route();
        topic.setClubId(null);
        topic.setOpenClubPool(1);
        assertEquals(Set.of(CitySelfPlaySaleReadiness.CODE_SALE_CLUB_REQUIRED), codes(topic, false, NO_LINEUP));
        assertRefusedAtSale(topic, "开放商家或俱乐部承接的主题必须有招商截止日期");
    }

    /** 开放承接池 + 招商截止:先进招募期找主办俱乐部,不预告。 */
    @Test
    void openPoolWithRecruitDeadlineNeedsNoClubWarning() {
        CmsTopic topic = route();
        topic.setClubId(null);
        topic.setOpenClubPool(1);
        topic.setRecruitDeadline(Date.from(NOW.plusSeconds(86400L)));
        assertEquals(Set.of(), codes(topic, false, NO_LINEUP));
    }

    @Test
    void anOrganizerInTheFrozenLineupIsEnough() {
        CmsTopic topic = route();
        topic.setClubId(null);
        topic.setOpenClubPool(0);
        Supplier<List<CoopOrderLineupSource.LineupEntry>> organizer = () -> Collections.singletonList(
                new CoopOrderLineupSource.LineupEntry("CLUB", 7L, SaleOrganizerRule.ROLE_ORGANIZER, "TOPIC", 1L,
                        "COOP_ORDER", 107L, false));
        assertEquals(Set.of(), codes(topic, false, organizer));
    }

    /** 阵容读不出来(缺冻结快照等)时不猜:不报俱乐部这一条,其余照报。 */
    @Test
    void unreadableLineupDoesNotGuessAClubWarning() {
        CmsTopic topic = route();
        topic.setClubId(null);
        topic.setOpenClubPool(0);
        topic.setSaleEndAt(null);
        assertEquals(Set.of(CitySelfPlaySaleReadiness.CODE_SALE_END_MISSING),
                codes(topic, false, () -> { throw new IllegalStateException("lineup"); }));
    }

    /** 两个问题同时存在时两条都报(无俱乐部 + 无售票截止 = 开售审核会先撞售票截止,改完再撞主办方)。 */
    @Test
    void severalProblemsAreAllListed() {
        CmsTopic topic = route();
        topic.setClubId(null);
        topic.setOpenClubPool(0);
        topic.setSaleEndAt(null);
        assertEquals(Set.of(CitySelfPlaySaleReadiness.CODE_SALE_END_MISSING,
                CitySelfPlaySaleReadiness.CODE_SALE_CLUB_REQUIRED), codes(topic, false, NO_LINEUP));
    }

    @Test
    void otherKindsOfTopicsGetNoSaleWarning() {
        CmsTopic broken = route();
        broken.setClubId(null); broken.setOpenClubPool(0);
        broken.setStartDate(null); broken.setEndDate(null); broken.setSaleEndAt(null);

        CmsTopic explore = copy(broken); explore.setProductType(ProductType.FREE_EXPLORE);
        CmsTopic notSelfPlay = copy(broken); notSelfPlay.setSelfPlay(0);
        CmsTopic free = copy(broken); free.setSelfPlayPrice(BigDecimal.ZERO);
        CmsTopic noPrice = copy(broken); noPrice.setSelfPlayPrice(null);
        CmsTopic noType = copy(broken); noType.setProductType(null);
        for (CmsTopic topic : List.of(explore, notSelfPlay, free, noPrice, noType)) {
            assertEquals(Set.of(), codes(topic, false, NO_LINEUP), "productType=" + topic.getProductType()
                    + " selfPlay=" + topic.getSelfPlay() + " price=" + topic.getSelfPlayPrice());
        }
        OmsTicket ticket = new OmsTicket();
        ticket.setDelFlag(0);
        assertEquals(Set.of(), codes(CitySelfPlaySaleReadiness.warnings(broken, List.of(ticket), Date.from(NOW),
                () -> false, NO_LINEUP)), "有有效票种的路线走票种规则,不在本预告范围");
        OmsTicket deleted = new OmsTicket();
        deleted.setDelFlag(2);
        assertTrue(!codes(CitySelfPlaySaleReadiness.warnings(broken, List.of(deleted), Date.from(NOW),
                () -> false, NO_LINEUP)).isEmpty(), "已删除的票种不算(与开售终检同一口径)");
    }

    /** publish-check 接线:城市自玩路线走预告,其它主题连票种都不查;读源齐全才跑,且生产必填注入。 */
    @Test
    void publishCheckRunsTheSaleReadinessOnlyForCitySelfPlay() throws Exception {
        TopicPublishCheckService service = new TopicPublishCheckService(mock(CmsTopicNodeMapper.class),
                mock(CmsMemberTemplateMapper.class), mock(ThemeStateKeyService.class),
                new TopicStateKeyRefService(mock(CmsTopicNodeMapper.class), mock(CmsMemberTemplateMapper.class),
                        mock(com.chengyinhub.business.mapper.CmsTopicChapterMapper.class)),
                mock(TopicBundleReviewService.class));
        OmsTicketMapper tickets = mock(OmsTicketMapper.class);
        when(tickets.selectOmsTicketList(any(OmsTicket.class))).thenReturn(new ArrayList<OmsTicket>());
        CoopOrderLineupSource lineup = mock(CoopOrderLineupSource.class);
        when(lineup.readEffectiveLineup(any())).thenReturn(new CoopOrderLineupSource.ReadResult(
                Collections.emptyList(), Collections.emptyList()));
        service.setSaleReadinessSources(tickets, lineup, mock(ClubMapper.class), mock(ClubLeaderMapper.class));

        CmsTopic topic = route();
        topic.setId(55L);
        topic.setPublishMode("simple");
        topic.setClubId(null);
        topic.setOpenClubPool(0);
        Set<String> found = new LinkedHashSet<String>();
        for (PublishCheckIssue issue : service.check(topic)) found.add(issue.getCode());
        assertTrue(found.contains(CitySelfPlaySaleReadiness.CODE_SALE_CLUB_REQUIRED), "found=" + found);

        CmsTopic explore = route();
        explore.setId(56L);
        explore.setPublishMode("simple");
        explore.setProductType(ProductType.FREE_EXPLORE);
        for (PublishCheckIssue issue : service.check(explore)) {
            assertTrue(!issue.getCode().startsWith("SALE_"), issue.getCode());
        }
        verify(tickets, never()).selectOmsTicketList(org.mockito.ArgumentMatchers.argThat(
                q -> q != null && Long.valueOf(56L).equals(q.getOwnerId())));

        for (String name : List.of("omsTicketMapper", "coopOrderLineupSource", "clubMapper", "clubLeaderMapper")) {
            Field field = TopicPublishCheckService.class.getDeclaredField(name);
            Autowired autowired = field.getAnnotation(Autowired.class);
            assertNotNull(autowired, name);
            assertTrue(autowired.required(), "开售预告的读源必须必填注入,生产不能静默少报: " + name);
        }
    }

    // ------------------------------------------------------------------

    /** 城市定向、自玩 29、无票、绑定本人俱乐部、日期从明天起 60 天(上海 0 点)、售票截止 = 结束日。 */
    private static CmsTopic route() {
        CmsTopic topic = new CmsTopic();
        topic.setId(1L);
        topic.setMemberId(9L);
        topic.setProductType(ProductType.ORIENTEERING);
        topic.setSelfPlay(1);
        topic.setSelfPlayPrice(new BigDecimal("29"));
        topic.setClubId(6100L);
        topic.setOpenClubPool(0);
        Instant start = Instant.parse("2026-12-22T16:00:00Z");   // 2026-12-23 00:00 上海
        topic.setStartDate(Date.from(start));
        topic.setEndDate(Date.from(start.plusSeconds(59 * 86400L)));
        topic.setSaleEndAt(topic.getEndDate());
        return topic;
    }

    private static CmsTopic copy(CmsTopic source) {
        CmsTopic topic = new CmsTopic();
        topic.setId(source.getId()); topic.setMemberId(source.getMemberId());
        topic.setProductType(source.getProductType()); topic.setSelfPlay(source.getSelfPlay());
        topic.setSelfPlayPrice(source.getSelfPlayPrice()); topic.setClubId(source.getClubId());
        topic.setOpenClubPool(source.getOpenClubPool()); topic.setStartDate(source.getStartDate());
        topic.setEndDate(source.getEndDate()); topic.setSaleEndAt(source.getSaleEndAt());
        return topic;
    }

    private static List<PublishCheckIssue> warnings(CmsTopic topic, boolean ownsClub,
                                                    Supplier<List<CoopOrderLineupSource.LineupEntry>> lineup) {
        List<PublishCheckIssue> issues = CitySelfPlaySaleReadiness.warnings(topic, Collections.<OmsTicket>emptyList(),
                Date.from(NOW), () -> ownsClub, lineup);
        for (PublishCheckIssue issue : issues) assertEquals(PublishCheckIssue.LEVEL_WARN, issue.getLevel());
        return issues;
    }

    private static Set<String> codes(CmsTopic topic, boolean ownsClub,
                                     Supplier<List<CoopOrderLineupSource.LineupEntry>> lineup) {
        return codes(warnings(topic, ownsClub, lineup));
    }

    private static Set<String> codes(List<PublishCheckIssue> issues) {
        Set<String> codes = new LinkedHashSet<String>();
        for (PublishCheckIssue issue : issues) codes.add(issue.getCode());
        return codes;
    }

    /** 同一份规则在开售终检里确实会拒(时间与承接部分;主办方由 assertOrganizer 判,见 TopicSaleFinalizationServiceImplTest)。 */
    private static void assertRefusedAtSale(CmsTopic topic, String message) {
        IllegalStateException refused = org.junit.jupiter.api.Assertions.assertThrows(IllegalStateException.class,
                () -> TopicSaleTimeValidator.assertValid(topic, Collections.<OmsTicket>emptyList(), Date.from(NOW)));
        assertEquals(message, refused.getMessage());
    }
}
