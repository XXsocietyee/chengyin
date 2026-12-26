package com.chengyinhub.business.service.impl;

import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.AuditTask;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.dto.AuditReviewDTO;
import com.chengyinhub.business.domain.dto.ChapterDTO;
import com.chengyinhub.business.domain.dto.NodeDTO;
import com.chengyinhub.business.domain.dto.RegistrationRequest;
import com.chengyinhub.business.domain.dto.TopicCreateDTO;
import com.chengyinhub.business.domain.vo.PublicationProblem;
import com.chengyinhub.business.domain.vo.TopicBundleSubmitResultVO;
import com.chengyinhub.business.domain.vo.TopicPublicationStatusVO;
import com.chengyinhub.business.exception.TopicPublicationContentException;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.platformpass.PlatformPassProperties;
import com.chengyinhub.business.platformpass.PlatformPassService;
import com.chengyinhub.business.platformpass.XpayGateway;
import com.chengyinhub.business.platformpass.mapper.PlatformPassMapper;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.*;
import com.chengyinhub.business.service.support.*;
import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.P0AcceptanceSchema;
import org.apache.ibatis.session.LocalCacheScope;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import javax.sql.DataSource;
import java.lang.reflect.Field;
import java.lang.reflect.ParameterizedType;
import java.math.BigDecimal;
import java.sql.Connection;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * 美国自玩路线「作者手机发布 → 平台两道商业审核 → 通行证会员 0 元开局」服务端全链路证明。
 *
 * <p>真实 MySQL 8 + 生产 mapper XML + 生产服务:建题(v2/create 的服务层)、place-country、publish-draft 的
 * 服务层(publishDraftWithReview)、AuditTaskServiceImpl.review(立项审 / 开售审)、TopicCommercialReviewServiceImpl、
 * TopicSaleFinalizationServiceImpl、CmsRegistrationServiceImpl 建单 + 零元完成、RegistrationCheckoutServiceImpl、
 * PlatformPassService(coverage / recordClaim)、CurrentPlayRegistration(开局资格)、
 * CmsRegistrationMapper.hasActiveTopicStoryAccess(全章节可读)、TopicPublicationService.publicationStatus(publish-status),
 * 以及 TopicPublishCheckService 的开售预告(CitySelfPlaySaleReadiness,读开售终检同一批真表)。
 *
 * <p>每个在开售审核通过时才被拒的用例,都先断言 publish-check 恰好报出对应的 SALE_* warn;
 * 好路线与别的主题一条都没有;publish-status 每一步都给 nextStepCode。
 *
 * <p>Mock 只用于外部系统与本链路不触达的旁支:微信支付 / 虚拟支付网关、通知、内容安全、额度、媒体、IM、
 * 结算/成长/积分等支付后下游、内容修订存档、票种复制(本路线没有票)。建题读俱乐部归属用一个直接转发 ClubMapper 的
 * IClubService 替身(与 ClubServiceImpl 同一 SQL)。控制器层(登录、实名、封面上传、内容安全送检)不在本类里,
 * 见 docs/api/route-outside-china.md。
 *
 * <p>两个 MyBatis 工厂共用同一个 Spring 事务连接;本类把两边的一级缓存都设为 STATEMENT,
 * 免得一个工厂里的旧读把另一个工厂刚写的行盖住(生产只有一个工厂,不存在这个问题)。
 */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_MYBATIS_IT", matches = "1")
class UsRoutePassSaleMySqlIT {
    private static final long AUTHOR = TopicContentGraphMySqlFixture.OWNER;
    private static final long AUTHOR_CLUB = 6100L;
    private static final long PASS_MEMBER = 8801L, PLAIN_MEMBER = 8802L;
    private static final long REVIEWER = 9001L;
    private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");

    // ------------------------------------------------------------------ 主路径

    @Test
    void usSelfPlayRouteReachesSellingWithoutPricingConfirmAndPassMemberStartsForFree() throws Exception {
        try (Rig r = new Rig(true)) {
            // 1) v2/create(saveDraft=1)+ place-country US
            long id = r.createDraft(route(true));
            Map<String, Object> created = r.topicRow(id);
            assertEquals(1, ((Number) created.get("is_draft")).intValue());
            assertEquals(0, ((Number) created.get("lifecycle")).intValue(), "草稿 = DRAFT");
            assertNull(created.get("fee_platform_rate"));
            assertNull(created.get("recruit_deadline"));
            assertEquals(0, new BigDecimal("29").compareTo((BigDecimal) created.get("self_play_price")));
            r.placeCountry(id, "US", "America/New_York");
            r.record("1 draft + US", id);
            TopicPublicationStatusVO draft = r.status(id);
            assertTrue(draft.getDraft().isDraft());
            assertFalse(draft.getSale().isOnSale());
            assertFalse(draft.getSale().isAwaitingReview());
            assertNull(draft.getSale().getNextStep());
            assertNull(draft.getSale().getNextStepCode());
            assertTrue(r.publishCheck(id).stream().noneMatch(p -> "error".equals(p.getLevel())),
                    "publish-check 在发布前不报任何 error: " + codes(r.publishCheck(id)));
            assertEquals(Set.of(), saleWarnings(r.publishCheck(id)), "好路线没有任何开售预告");

            // 2) publish-draft(专业版):先公开、内容审核单 + 立项审核单同时开着
            TopicBundleSubmitResultVO published = r.publish(id);
            assertTrue(published.isPublished());
            assertEquals("PENDING", published.getReviewState());
            Map<String, Object> afterPublish = r.topicRow(id);
            assertEquals(1, ((Number) afterPublish.get("status")).intValue());
            assertEquals(1, ((Number) afterPublish.get("user_status")).intValue());
            assertEquals(7, ((Number) afterPublish.get("lifecycle")).intValue(), "PENDING_REVIEW");
            long project = r.openTask(AuditTask.BIZ_TOPIC_PROJECT_REVIEW, id);
            assertTrue(r.openTask(AuditTask.BIZ_TOPIC, id) > 0, "内容审核单另开");
            assertEquals(0, r.count("select count(*) from audit_task where biz_type=? and biz_id=?",
                    AuditTask.BIZ_TOPIC_SALE_REVIEW, id));
            r.record("2 published, project review open", id);
            TopicPublicationStatusVO s2 = r.status(id);
            assertTrue(s2.getVisibility().isVisible());
            assertFalse(s2.getSale().isOnSale());
            assertTrue(s2.getSale().isAwaitingReview());
            assertEquals("已提交立项审核，审核与定价完成前尚未开售", s2.getSale().getNextStep());
            assertEquals(s2.getSale().isOnSale(), published.isSaleOpen());
            assertEquals(s2.getSale().getNextStep(), published.getCommercialNextStep());
            assertEquals("PROJECT_REVIEW", s2.getSale().getNextStepCode());
            assertEquals(s2.getSale().getNextStepCode(), published.getCommercialNextStepCode());

            // 3) 立项审核通过 → PRICING,同一事务里按已存价格提交开售审核(不经 pricing/confirm)
            r.approve(project);
            Map<String, Object> pricing = r.topicRow(id);
            assertEquals(2, ((Number) pricing.get("lifecycle")).intValue(), "PRICING");
            assertEquals(0, ((Number) pricing.get("is_draft")).intValue());
            long sale = r.openTask(AuditTask.BIZ_TOPIC_SALE_REVIEW, id);
            JSONObject saleParameters = JSONObject.parseObject(r.snapshot(sale)).getJSONObject("saleParameters");
            assertEquals("29", saleParameters.getString("selfPlayPrice"), "开售审核快照冻结作者存的价格");
            assertNull(saleParameters.get("feePlatformRate"), "没有走 pricing/confirm ⇒ 费率为空");
            assertTrue(saleParameters.getJSONArray("tickets").isEmpty());
            r.record("3 project approved, sale review open", id);
            TopicPublicationStatusVO s3 = r.status(id);
            assertFalse(s3.getSale().isOnSale());
            assertTrue(s3.getSale().isAwaitingReview());
            assertEquals("已提交开售审核，审核通过前尚未开售", s3.getSale().getNextStep(),
                    "开售审核单已开着:不再叫作者去定价工作台");
            assertEquals("SALE_REVIEW", s3.getSale().getNextStepCode());

            // 4) 开售审核通过 → finalizeForSale → SELLING(fee_platform_rate 仍为空,因为没有门票)
            r.approve(sale);
            Map<String, Object> selling = r.topicRow(id);
            assertEquals(3, ((Number) selling.get("lifecycle")).intValue(), "SELLING");
            assertNotNull(selling.get("selling_started_at"));
            assertNull(selling.get("fee_platform_rate"));
            r.assertOnSaleAtOnce(id);
            r.record("4 sale approved, selling", id);
            TopicPublicationStatusVO s4 = r.status(id);
            assertTrue(s4.getSale().isOnSale(), "blockReason=" + s4.getSale().getBlockReason() + " row=" + selling);
            assertTrue(s4.getSale().isLifecycleSaleOpen());
            assertFalse(s4.getSale().isAwaitingReview());
            assertNull(s4.getSale().getNextStep());
            assertNull(s4.getSale().getNextStepCode());
            assertNull(s4.getSale().getBlockReason());

            // 5) 通行证会员:coverage 非空 → 0 元单立即完成 → 能开局、能读全部章节,恰好一条领取记录
            r.activePass(PASS_MEMBER);
            assertNotNull(r.pass.coverage(PASS_MEMBER, id, new Date()));
            RegistrationCheckoutResult paid = r.checkout(PASS_MEMBER, id, "us-pass-0001");
            assertEquals(0, BigDecimal.ZERO.compareTo((BigDecimal) paid.getData().get("payableAmount")));
            assertNull(paid.getData().get("payParams"), "0 元单没有支付动作");
            Map<String, Object> passOrder = r.db.queryForMap("select * from cms_registration where member_id=? and topic_id=?",
                    PASS_MEMBER, id);
            assertEquals(2, ((Number) passOrder.get("payment_status")).intValue(), "立即完成");
            assertEquals(2, ((Number) passOrder.get("registration_status")).intValue());
            assertEquals(0, BigDecimal.ZERO.compareTo((BigDecimal) passOrder.get("payable_amount")));
            assertEquals(0, new BigDecimal("29").compareTo((BigDecimal) passOrder.get("original_amount")));
            assertEquals(1, r.count("select count(*) from platform_pass_claim where member_id=? and topic_id=?", PASS_MEMBER, id));
            assertEquals("America/New_York", passOrder.get("timezone"), "下单时复制已发布路线冻结的时区");
            CmsRegistration start = CurrentPlayRegistration.require(r.activities, r.registrations, PASS_MEMBER, 1L, id,
                    null, new Date(), false, null);
            assertEquals(((Number) passOrder.get("id")).longValue(), start.getId());
            assertTrue(r.registrations.hasActiveTopicStoryAccess(id, PASS_MEMBER), "两章都能读");
            // 重放同一 requestId:同一张单,不多一条领取
            r.checkout(PASS_MEMBER, id, "us-pass-0001");
            assertEquals(1, r.count("select count(*) from cms_registration where member_id=? and topic_id=?", PASS_MEMBER, id));
            assertEquals(1, r.count("select count(*) from platform_pass_claim where member_id=? and topic_id=?", PASS_MEMBER, id));
            r.record("5 pass member claimed", id);
            assertNull(r.status(id).getSale().getNextStepCode());

            // 6) 没有通行证的会员:要付 29,被拒且不留半张单
            assertNull(r.pass.coverage(PLAIN_MEMBER, id, new Date()));
            RuntimeException refused = assertThrows(RuntimeException.class, () -> r.checkout(PLAIN_MEMBER, id, "us-plain-0001"));
            r.facts.put("6 plain member refused", refused.getClass().getSimpleName() + ": " + refused.getMessage());
            assertEquals("支付费率快照缺失或非法,暂不可支付", refused.getMessage());
            assertEquals(0, r.count("select count(*) from cms_registration where member_id=?", PLAIN_MEMBER));
            assertEquals(0, r.count("select count(*) from platform_pass_claim where member_id=?", PLAIN_MEMBER));
            assertThrows(CurrentPlayRegistration.Denied.class, () -> CurrentPlayRegistration.require(r.activities,
                    r.registrations, PLAIN_MEMBER, 1L, id, null, new Date(), false, null));
            assertFalse(r.registrations.hasActiveTopicStoryAccess(id, PLAIN_MEMBER));

            // 7) 路线再发布换成芝加哥:之后的新单是芝加哥,先前那张单仍是买的时候的纽约
            r.republishWithZone(id, "America/Chicago");
            r.activePass(PLAIN_MEMBER);
            r.checkout(PLAIN_MEMBER, id, "us-plain-0002");
            assertEquals("America/Chicago", r.db.queryForObject(
                    "select timezone from cms_registration where member_id=? and topic_id=?", String.class, PLAIN_MEMBER, id));
            assertEquals("America/New_York", r.db.queryForObject(
                    "select timezone from cms_registration where member_id=? and topic_id=?", String.class, PASS_MEMBER, id),
                    "订单保留下单时的时区");
            // 订单列表 / 详情的回填走真 SQL;截止文案按订单自己的时区写
            List<CmsRegistration> rows = new ArrayList<>(r.db.query(
                    "select id from cms_registration where topic_id=? order by id", (rs, i) -> {
                        CmsRegistration row = new CmsRegistration(); row.setId(rs.getLong(1)); return row;
                    }, id));
            r.registrationService.attachTimezones(rows);
            assertEquals(List.of("America/New_York", "America/Chicago"),
                    rows.stream().map(CmsRegistration::getTimezone).collect(java.util.stream.Collectors.toList()));
            r.record("7 republished, orders keep their zone", id);
            r.print();
        }
    }

    // ------------------------------------------------------------------ 拒绝点

    /**
     * 作者没有自己的俱乐部(普通会员无俱乐部直发):发布与立项都过,开售审核通过时被拒,整笔回滚。
     * 三种入参各给一句不同的拒绝 —— 没有任何一种能走到 SELLING。publish-check 事先以 SALE_CLUB_REQUIRED 等 warn 预告。
     */
    @Test
    void routeWithoutTheAuthorsClubNeverReachesSelling() throws Exception {
        try (Rig r = new Rig(false)) {
            // a) 不传 openClubPool:服务端默认开公开承接池 ⇒ 要求招商截止
            TopicCreateDTO pool = route(false);
            refusedAtSaleApproval(r, pool, "no club, pool default", "开放商家或俱乐部承接的主题必须有招商截止日期", 1,
                    Set.of(CitySelfPlaySaleReadiness.CODE_SALE_CLUB_REQUIRED));
            // b) openClubPool=0:没有合作俱乐部当主办方
            TopicCreateDTO closed = route(false);
            closed.setOpenClubPool(0);
            refusedAtSaleApproval(r, closed, "no club, pool closed", "GUIDED_TICKET 必须恰好一个 ORGANIZER，当前=0", 0,
                    Set.of(CitySelfPlaySaleReadiness.CODE_SALE_CLUB_REQUIRED));
            // c) 不传 saleEndAt:无俱乐部时服务端不补,先撞售票截止
            TopicCreateDTO noSaleEnd = route(false);
            noSaleEnd.setOpenClubPool(0);
            noSaleEnd.setSaleEndAt(null);
            // 两处都要改:先撞售票截止,补上后再撞主办方 —— 预告两条都列
            refusedAtSaleApproval(r, noSaleEnd, "no club, no saleEndAt", "主题没有售票截止时间", 0,
                    Set.of(CitySelfPlaySaleReadiness.CODE_SALE_END_MISSING, CitySelfPlaySaleReadiness.CODE_SALE_CLUB_REQUIRED));
            r.print();
        }
    }

    private static void refusedAtSaleApproval(Rig r, TopicCreateDTO dto, String label, String message, int pool,
                                              Set<String> warnings) {
        long id = r.createDraft(dto);
        assertNull(r.topicRow(id).get("club_id"), "作者没有自己的俱乐部 ⇒ 主题不挂俱乐部");
        assertEquals(pool, ((Number) r.topicRow(id).get("open_club_pool")).intValue());
        r.placeCountry(id, "US");
        r.facts.put(label + ": publish-check", codes(r.publishCheck(id)));
        assertWarnedBeforehand(r, id, warnings);
        r.publish(id);
        assertEquals("PROJECT_REVIEW", r.status(id).getSale().getNextStepCode());
        r.approve(r.openTask(AuditTask.BIZ_TOPIC_PROJECT_REVIEW, id));
        assertEquals(2, ((Number) r.topicRow(id).get("lifecycle")).intValue(), "立项照样通过,停在 PRICING");
        long sale = r.openTask(AuditTask.BIZ_TOPIC_SALE_REVIEW, id);
        assertEquals("SALE_REVIEW", r.status(id).getSale().getNextStepCode());
        Map<String, Object> before = r.topicRow(id);
        Map<String, Object> taskBefore = r.db.queryForMap("select status,version from audit_task where id=?", sale);
        RuntimeException refused = assertThrows(RuntimeException.class, () -> r.approve(sale));
        r.facts.put(label + ": sale approval", refused.getClass().getSimpleName() + ": " + refused.getMessage());
        assertEquals(message, refused.getMessage());
        assertEquals(before, r.topicRow(id), "主题行不动");
        assertEquals(taskBefore, r.db.queryForMap("select status,version from audit_task where id=?", sale), "开售审核单仍待审");
        assertEquals(0, r.count("select count(*) from audit_record where task_id=? and action<>'SUBMIT'", sale));
        TopicPublicationStatusVO s = r.status(id);
        assertFalse(s.getSale().isOnSale());
        assertTrue(s.getSale().isAwaitingReview());
        assertEquals("SALE_REVIEW", s.getSale().getNextStepCode(), "被拒后开售审核单仍未结");
        r.record(label + ": publish-status after refusal", id);
    }

    /**
     * 一站在所选国家之外(墨西哥城,国家仍选 US):publish-check 先报,publish-draft 拒绝,什么都不落。
     * 同时记下:美国判定是矩形框,多伦多落在本土 48 州框内,会被当成「在美国」放行(见 PR 开放问题)。
     */
    @Test
    void stopOutsideTheChosenCountryIsRefusedAtPublishWithNothingHalfDone() throws Exception {
        try (Rig r = new Rig(true)) {
            TopicCreateDTO toronto = route(true);
            place(toronto, "CN Tower", "290 Bremner Blvd, Toronto", "43.642566", "-79.387057");
            long torontoId = r.createDraft(toronto);
            r.placeCountry(torontoId, "US");
            r.facts.put("Toronto stop with US: publish-check", codes(r.publishCheck(torontoId)));
            assertTrue(r.publishCheck(torontoId).stream().noneMatch(p -> p.getCode().startsWith("NODE_")),
                    "已知局限:矩形框把多伦多算进美国本土");

            TopicCreateDTO dto = route(true);
            place(dto, "Zocalo", "Plaza de la Constitucion, Mexico City", "19.432608", "-99.133209");
            long id = r.createDraft(dto);
            r.placeCountry(id, "US");
            TopicPublishCheckService.PublishCheckIssue preview = r.publishCheck(id).stream()
                    .filter(p -> PublicationProblem.CODE_NODE_POSITION_OUTSIDE_COUNTRY.equals(p.getCode()))
                    .findFirst().orElseThrow(() -> new AssertionError("publish-check 必须先报: " + issues(r.publishCheck(id))));
            Map<String, Object> before = r.topicRow(id);
            RuntimeException refused = assertThrows(RuntimeException.class, () -> r.publish(id));
            PublicationProblem problem = TopicPublicationContentException.dataOf(refused).getIssues().get(0);
            r.facts.put("outside country: publish", problem.getCode() + " / " + problem.getMessage());
            assertEquals(PublicationProblem.CODE_NODE_POSITION_OUTSIDE_COUNTRY, problem.getCode());
            assertEquals(preview.getNodeId(), problem.getNodeId());
            assertEquals("站点「Zocalo」的位置不在所选国家或地区（US）范围内，请检查地图选点，或经纬度是否填反",
                    problem.getMessage());
            assertEquals(before, r.topicRow(id), "仍是草稿,生命周期不动");
            assertEquals(0, r.count("select count(*) from audit_task where biz_id=?", id));
            assertEquals(0, r.count("select count(*) from cms_activity where topic_id=?", id));
            r.print();
        }
    }

    /** 俱乐部路线不传 saleEndAt:建题时服务端按结束日补上,整条路照样走到 SELLING。 */
    @Test
    void clubRouteWithoutSaleEndAtGetsTheEndDateAndStillSells() throws Exception {
        try (Rig r = new Rig(true)) {
            TopicCreateDTO dto = route(true);
            dto.setSaleEndAt(null);
            long id = r.createDraft(dto);
            Map<String, Object> created = r.topicRow(id);
            assertEquals(created.get("end_date"), created.get("sale_end_at"), "defaultClubSaleEnd:售票截止 = 结束日");
            r.placeCountry(id, "US");
            assertEquals(Set.of(), saleWarnings(r.publishCheck(id)), "服务端已补出售票截止,不预告");
            r.publish(id);
            r.approve(r.openTask(AuditTask.BIZ_TOPIC_PROJECT_REVIEW, id));
            r.approve(r.openTask(AuditTask.BIZ_TOPIC_SALE_REVIEW, id));
            assertEquals(3, ((Number) r.topicRow(id).get("lifecycle")).intValue(), "SELLING");
            r.assertOnSaleAtOnce(id);
            assertTrue(r.status(id).getSale().isOnSale());
            r.record("club, no saleEndAt: selling", id);
            r.print();
        }
    }

    /**
     * 日期:作者必须送 startDate / endDate,saleEndAt 不得晚于结束日、也不能已过。拒绝仍在开售审核通过时发生
     * (发布与立项照旧接受),但 publish-check 事先给出对应的 SALE_* warn。另证别的主题不加预告。
     */
    @Test
    void datesAreOnlyCheckedWhenTheSaleReviewIsApproved() throws Exception {
        try (Rig r = new Rig(true)) {
            TopicCreateDTO noDates = route(true);
            noDates.setStartDate(null); noDates.setEndDate(null); noDates.setSaleEndAt(null);
            // 没有结束日 ⇒ 服务端也补不出售票截止,先撞这一句
            datesRefused(r, noDates, "club, no dates", "主题没有售票截止时间",
                    Set.of(CitySelfPlaySaleReadiness.CODE_SALE_DATES_MISSING));

            TopicCreateDTO late = route(true);
            late.setSaleEndAt(day(LocalDate.now(SHANGHAI).plusDays(62)));
            datesRefused(r, late, "club, saleEndAt after endDate", "售票截止时间不能晚于主题结束时间",
                    Set.of(CitySelfPlaySaleReadiness.CODE_SALE_END_AFTER_ROUTE_END));

            TopicCreateDTO passed = route(true);
            passed.setStartDate(day(LocalDate.now(SHANGHAI).minusDays(5)));
            passed.setSaleEndAt(day(LocalDate.now(SHANGHAI).minusDays(1)));
            datesRefused(r, passed, "club, saleEndAt already passed", "开售时间必须早于售票截止时间",
                    Set.of(CitySelfPlaySaleReadiness.CODE_SALE_END_PASSED));

            // 别的主题(自由探索,同样缺日期、无俱乐部)一条开售预告都没有
            TopicCreateDTO explore = route(false);
            explore.setProductType(2);
            explore.setSelfPlayPrice(BigDecimal.ZERO);
            explore.setStartDate(null); explore.setEndDate(null); explore.setSaleEndAt(null);
            long exploreId = r.createDraft(explore);
            r.facts.put("free explore draft: publish-check", codes(r.publishCheck(exploreId)));
            assertEquals(Set.of(), saleWarnings(r.publishCheck(exploreId)), "其他主题不加开售预告");
            r.print();
        }
    }

    private static void datesRefused(Rig r, TopicCreateDTO dto, String label, String message, Set<String> warnings) {
        long id = r.createDraft(dto);
        r.placeCountry(id, "US");
        r.facts.put(label + ": publish-check", codes(r.publishCheck(id)));
        assertWarnedBeforehand(r, id, warnings);
        r.publish(id);
        r.approve(r.openTask(AuditTask.BIZ_TOPIC_PROJECT_REVIEW, id));
        assertEquals(2, ((Number) r.topicRow(id).get("lifecycle")).intValue(), "立项不看日期,停在 PRICING");
        long sale = r.openTask(AuditTask.BIZ_TOPIC_SALE_REVIEW, id);
        Map<String, Object> before = r.topicRow(id);
        RuntimeException refused = assertThrows(RuntimeException.class, () -> r.approve(sale));
        r.facts.put(label + ": sale approval", refused.getClass().getSimpleName() + ": " + refused.getMessage());
        assertEquals(message, refused.getMessage());
        assertEquals(before, r.topicRow(id), "主题行不动");
        assertEquals(AuditTask.STATUS_PENDING,
                r.db.queryForObject("select status from audit_task where id=?", Integer.class, sale), "开售审核单仍待审");
        assertFalse(r.status(id).getSale().isOnSale());
    }

    /**
     * 开售审核会拒的路线:publish-check 事先恰好报出对应的开售预告(warn,不是 error —— publish-draft 照样接受),
     * 且每条都带字段。
     */
    private static void assertWarnedBeforehand(Rig r, long id, Set<String> expected) {
        List<TopicPublishCheckService.PublishCheckIssue> found = r.publishCheck(id);
        assertTrue(found.stream().noneMatch(p -> "error".equals(p.getLevel())), "发布不被拦: " + issues(found));
        assertEquals(expected, saleWarnings(found), issues(found));
        for (TopicPublishCheckService.PublishCheckIssue p : found) {
            if (!p.getCode().startsWith("SALE_")) continue;
            assertEquals("warn", p.getLevel());
            assertNotNull(p.getField(), p.getCode());
            assertFalse(p.getMessage().isEmpty(), p.getCode());
        }
    }

    /** publish-check 里的开售预告码(五个 SALE_*)。 */
    private static Set<String> saleWarnings(List<TopicPublishCheckService.PublishCheckIssue> problems) {
        Set<String> sale = new LinkedHashSet<>();
        for (TopicPublishCheckService.PublishCheckIssue p : problems) {
            if (Set.of(CitySelfPlaySaleReadiness.CODE_SALE_DATES_MISSING, CitySelfPlaySaleReadiness.CODE_SALE_END_MISSING,
                    CitySelfPlaySaleReadiness.CODE_SALE_END_AFTER_ROUTE_END, CitySelfPlaySaleReadiness.CODE_SALE_END_PASSED,
                    CitySelfPlaySaleReadiness.CODE_SALE_CLUB_REQUIRED).contains(p.getCode())) sale.add(p.getCode());
        }
        return sale;
    }

    private static void place(TopicCreateDTO dto, String name, String address, String lat, String lng) {
        NodeDTO node = dto.getChapters().get(1).getNodes().get(0);
        node.setName(name); node.setAddress(address); node.setLatitude(lat); node.setLongitude(lng);
    }

    // ------------------------------------------------------------------ 输入

    /** 三站纽约(两章):自由女神像、埃利斯岛 | 时代广场。日期:明天起 60 天,售票截止 = 结束日 00:00(上海)。 */
    private static TopicCreateDTO route(boolean withClub) {
        TopicCreateDTO dto = new TopicCreateDTO();
        dto.setName("New York harbor walk"); dto.setSaveDraft(1); dto.setProductType(1); dto.setPublishMode("pro");
        // imgUrl: 控制器要求必填,且服务层媒体闸只认经上传接口登记过的地址(见文档);上传链不在本证明里。
        dto.setSelfPlay(1); dto.setSelfPlayPrice(new BigDecimal("29"));
        dto.setCollaboratorIds(new ArrayList<>()); dto.setTickets(new ArrayList<>());
        LocalDate today = LocalDate.now(SHANGHAI);
        dto.setStartDate(day(today.plusDays(1)));
        dto.setEndDate(day(today.plusDays(60)));
        dto.setSaleEndAt(day(today.plusDays(60)));
        if (withClub) dto.setClubId(AUTHOR_CLUB);
        dto.setChapters(new ArrayList<>(List.of(
                chapter(10, "Harbor", stop("liberty", "Statue of Liberty", "Liberty Island, New York, NY", "40.689247", "-74.044502"),
                        stop("ellis", "Ellis Island Immigration Museum", "Ellis Island, New York, NY", "40.699192", "-74.039554")),
                chapter(20, "Midtown", stop("times", "Times Square", "Manhattan, New York, NY", "40.758896", "-73.985130")))));
        return dto;
    }

    private static Date day(LocalDate date) { return Date.from(date.atStartOfDay(SHANGHAI).toInstant()); }

    private static ChapterDTO chapter(long id, String name, NodeDTO... nodes) {
        ChapterDTO chapter = new ChapterDTO(); chapter.setName(name); chapter.setRequired(1);
        chapter.setTermsMode("PERK"); chapter.setRecruitEnabled(0); chapter.setMaxMerchant(0);
        chapter.setNodes(new ArrayList<>(Arrays.asList(nodes)));
        chapter.setSchemaVersion(1);
        List<com.chengyinhub.business.domain.dto.ChapterBlockDTO> flow = new ArrayList<>();
        com.chengyinhub.business.domain.dto.ChapterBlockDTO text = new com.chengyinhub.business.domain.dto.ChapterBlockDTO();
        text.setType("text"); text.setContent(name + " intro"); flow.add(text);
        for (int i = 0; i < nodes.length; i++) {
            com.chengyinhub.business.domain.dto.ChapterBlockDTO block = new com.chengyinhub.business.domain.dto.ChapterBlockDTO();
            block.setType("node"); block.setNodeIndex(i); flow.add(block);
        }
        chapter.setBlocks(flow);
        return chapter;
    }

    private static NodeDTO stop(String key, String name, String address, String lat, String lng) {
        NodeDTO node = new NodeDTO();
        node.setClientNodeKey(key); node.setName(name); node.setAddress(address);
        node.setTemplateId(701L); node.setLatitude(lat); node.setLongitude(lng); node.setNodeTime(3);
        return node;
    }

    private static String issues(List<TopicPublishCheckService.PublishCheckIssue> problems) {
        StringBuilder out = new StringBuilder();
        for (TopicPublishCheckService.PublishCheckIssue p : problems)
            out.append(p.getLevel()).append(':').append(p.getCode()).append(':').append(p.getMessage()).append(" | ");
        return out.toString();
    }

    private static String codes(List<TopicPublishCheckService.PublishCheckIssue> problems) {
        StringBuilder out = new StringBuilder();
        for (TopicPublishCheckService.PublishCheckIssue p : problems) out.append(p.getLevel()).append(':').append(p.getCode()).append(' ');
        return out.toString().trim();
    }

    // ------------------------------------------------------------------ 装配

    /** 在 TopicContentGraphMySqlFixture 的库上补齐商业审核 / 报名 / 通行证所需的真实表,并接上真实服务。 */
    static final class Rig implements AutoCloseable {
        final TopicContentGraphMySqlFixture f = new TopicContentGraphMySqlFixture();
        final Map<String, Object> facts = new LinkedHashMap<>();
        JdbcTemplate db;
        SqlSessionTemplate sql;
        CmsRegistrationMapper registrations;
        CmsActivityMapper activities;
        AuditTaskMapper tasks;
        IAuditTaskService audit;
        TopicPublicationService publication;
        TopicPublishCheckService checks;
        TopicLocationBindingService places;
        PlatformPassService pass;
        XpayGateway xpay;
        IRegistrationCheckoutService checkout;
        CmsRegistrationServiceImpl registrationService;
        TopicContentRevisionServiceImpl revisions;
        int requests;

        Rig(boolean authorOwnsClub) throws Exception {
            new PiiCryptoService(java.util.Base64.getEncoder().encodeToString(new byte[32]), "us-route-it-hmac").register();
            f.open();
            f.tx.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
            db = f.db;
            DataSource source = f.manager.getDataSource();
            schema(source);
            db.update("update cms_member_template set validation_method=5 where id=701");
            seedPeople(authorOwnsClub);
            f.sql.getConfiguration().setLocalCacheScope(LocalCacheScope.STATEMENT);
            sql = mappers(source);
            sql.getConfiguration().setLocalCacheScope(LocalCacheScope.STATEMENT);
            wire();
        }

        // ---------------- 表

        private void schema(DataSource source) throws Exception {
            // 发布可见性 / 通行证覆盖 SQL 引用的 cms_topic 列(fixture 的 cms_topic 是精简 DDL)
            db.execute("alter table cms_topic add column circle_reviewed_at datetime null");
            P0AcceptanceSchema.baseTables(db, "audit_task", "audit_record", "oms_ticket", "cms_registration",
                    "cms_registration_merchant", "ums_member", "ums_member_address", "club", "club_leader", "club_member",
                    "coop_order", "coop_invite", "merchant_chapter_application", "mms_merchant", "cms_activity", "sys_job",
                    "settlement_rule");
            try (Connection connection = source.getConnection()) {
                // fixture 的 merchant_chapter_offer 只是几列的草稿表;换成完整供给表 + 其后续迁移
                ItSchema.apply(connection, "it-schema/merchant-chapter-offer-it-schema.sql");
                // migration_terms_mode_20260716 / migration_club_direct_merchant_receivable_20261004 / migration_chapter_merchant_node 的供给表列
                //(两份原文还改 cms_topic_chapter / 建别的表,fixture 已有,不整份执行)
                connection.createStatement().execute("ALTER TABLE merchant_chapter_offer"
                        + " ADD COLUMN terms_mode VARCHAR(16) NOT NULL DEFAULT 'PERK', ADD COLUMN per_head_fee DECIMAL(10,2) NULL,"
                        + " MODIFY COLUMN perk_id BIGINT NULL, ADD COLUMN payer_club_id BIGINT NULL,"
                        // migration_chapter_merchant_node.sql ②
                        + " ADD COLUMN allowed_validation_methods VARCHAR(32) DEFAULT NULL, ADD COLUMN max_node_xp INT DEFAULT NULL");
                ItSchema.applyMigrations(connection,
                        "sql/migration_ordinary_chapter_offer_withdraw_20261003.sql",
                        "sql/migration_20261003_merchant_offer_withdrawal_columns.sql",
                        "sql/migration_20261118_chapter_offer_author_self_supply.sql",
                        "sql/migration_20261118_family_ticket.sql",
                        "sql/migration_20261119_chapter_offer_display_terms.sql",
                        "sql/migration_20261122_fe_offer_shop_terms.sql",
                        "sql/migration_20261123_fe_offer_daily_used.sql",
                        "sql/migration_business_audit_event_20260823.sql",
                        "sql/migration_20260919_cms_registration_selfplay_ticket_columns_nullable.sql",
                        "sql/migration_topic_sale_canonical15_20260815.sql",
                        "sql/migration_20261110_platform_pass.sql",
                        "sql/migration_20261113_platform_pass_hardening.sql",
                        "sql/migration_20261222_apple_pass.sql",
                        // 订单时区读「最新发布修订」与订单列,两者都走真 DDL
                        "sql/migration_20261108_topic_content_revision.sql",
                        "sql/migration_20261226_registration_timezone.sql");
            }
            // 全章节可读(hasActiveTopicStoryAccess)引用的权益表:migration_perk_ledger_20260716.sql 原文 CREATE TABLE
            String perk = new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("sql", "migration_perk_ledger_20260716.sql")),
                    java.nio.charset.StandardCharsets.UTF_8);
            int from = perk.indexOf("CREATE TABLE IF NOT EXISTS registration_entitlement");
            int to = perk.indexOf(";\n", perk.indexOf("\n) ENGINE", from));
            assertTrue(from >= 0 && to > from, "registration_entitlement DDL");
            db.execute(perk.substring(from, to));
            // migration_approval_governance_20260828.sql 给 business_audit_event 的列(原文还建触发器/改菜单,不整份执行)
            db.execute("alter table business_audit_event add column actor_type VARCHAR(16) NOT NULL DEFAULT 'UNKNOWN',"
                    + " modify column request_id VARCHAR(64) NOT NULL");
            db.update("update platform_pass_plan set status=1, xpay_product_id=concat('prod_', lower(plan_code))");
            // 基线快照之后各 migration 给这些表加的列(mapper 已在读),列定义抄自所注 migration。
            for (String[] c : new String[][]{
                    {"club", "public_visible TINYINT(1) NOT NULL DEFAULT 1", "migration_club_open_settings_20260909"},
                    {"club", "merchant_undertake_open TINYINT(1) NOT NULL DEFAULT 1", "migration_club_open_settings_20260909"},
                    {"club", "member_post_allowed TINYINT(1) NOT NULL DEFAULT 1", "migration_club_open_settings_20260909"},
                    {"club", "welcome_note VARCHAR(600) NULL DEFAULT NULL", "migration_club_welcome_note_20261022"},
                    {"club_member", "review_reason VARCHAR(500) NOT NULL DEFAULT ''", "migration_20261012_club_join_review"},
                    {"club_member", "reviewer_member_id BIGINT NULL", "migration_20261012_club_join_review"},
                    {"club_member", "reviewed_at DATETIME(6) NULL", "migration_20261012_club_join_review"},
                    {"club_member", "join_message VARCHAR(200) NULL DEFAULT NULL", "migration_club_join_message_20260910"},
                    {"ums_member", "hero_bg VARCHAR(512) NULL DEFAULT NULL", "migration_20261217_member_hero_bg"},
                    {"ums_member", "app_open_id VARCHAR(64) NULL", "migration_app_open_id"},
                    {"audit_record", "reverted_record_id BIGINT NULL", "migration_approval_governance_20260828"},
                    {"audit_record", "reason_codes_json JSON NULL", "migration_audit_followup_20261020"},
                    {"oms_ticket", "source_ticket_id BIGINT NULL", "migration_20260817_tandianri_r6_product_contracts"},
                    {"oms_ticket", "sale_start_time DATETIME NULL", "migration_oms_ticket_sale_fields_20260918"},
                    {"oms_ticket", "sale_end_time DATETIME NULL", "migration_oms_ticket_sale_fields_20260918"},
                    {"oms_ticket", "meeting_point_address VARCHAR(255) NULL", "migration_oms_ticket_sale_fields_20260918"},
                    {"oms_ticket", "refund_supported TINYINT(1) NULL", "migration_oms_ticket_sale_fields_20260918"},
                    {"oms_ticket", "sync_with_theme TINYINT(1) NULL", "migration_oms_ticket_sale_fields_20260918"},
                    {"cms_registration", "source_club_id BIGINT NULL", "migration_20260815_tandianri_batch3_funds_core"},
                    {"cms_registration", "source_frozen_at DATETIME(3) NULL", "migration_20260815_tandianri_batch3_funds_core"},
                    {"cms_registration", "source_channel_code VARCHAR(64) NULL", "migration_20260815_tandianri_batch3_funds_core"},
                    {"cms_registration", "first_successful_scan_at DATETIME NULL", "migration_20260930_registration_first_successful_scan"},
                    {"cms_activity", "cancellation_receipt_json JSON NULL", "migration_20261029_activity_cancellation_receipt"},
                    {"cms_activity", "content_safety_hold TINYINT NOT NULL DEFAULT 0", "migration_content_safety_hold_20261020"},
                    {"cms_activity", "city_code VARCHAR(32) NULL DEFAULT NULL", "migration_o14_cms_activity_city_code_20261022"},
                    {"coop_invite", "supply_station_id BIGINT NULL", "migration_20261025_coop_order_station_fulfillment"},
                    {"coop_invite", "read_time DATETIME NULL", "migration_20261031_coop_invite_read_time"},
                    {"mms_merchant", "disable_reason VARCHAR(500) NULL", "migration_20260915_merchant_disable_reason"},
                    {"mms_merchant", "category_ids VARCHAR(255) NULL DEFAULT NULL", "migration_merchant_category_ids_20261022"},
                    {"mms_merchant", "derivative_benefits VARCHAR(100) NULL", "migration_merchant_derivative_benefits_20260912"},
                    {"mms_merchant", "service_tag VARCHAR(8) NULL", "migration_merchant_service_line_20260820"},
                    {"mms_merchant", "service_text VARCHAR(64) NULL", "migration_merchant_service_line_20260820"},
                    {"mms_merchant", "wechat_qrcode VARCHAR(512) NULL DEFAULT NULL", "migration_merchant_wechat_qrcode_20261022"},
                    {"merchant_chapter_application", "application_round BIGINT NULL DEFAULT NULL", "migration_20261024_d_chapter_application_round"},
                    {"cms_registration_merchant", "audit_time DATETIME NULL DEFAULT NULL", "migration_registration_merchant_audit_time_20260910"},
                    {"ums_member_address", "request_id VARCHAR(64) NULL", "migration_20260821_member_address_idempotency"}}) {
                assertTrue(java.nio.file.Files.exists(java.nio.file.Paths.get("sql", c[2] + ".sql")), c[2]);
                db.execute("alter table " + c[0] + " add column " + c[1]);
            }
        }

        private void seedPeople(boolean authorOwnsClub) {
            for (long member : new long[]{AUTHOR, PASS_MEMBER, PLAIN_MEMBER}) {
                // 购买前置:已绑定手机号(虚构号段,不是任何真实号码)
                db.update("insert into ums_member(id,nickname,status,phone) values(?,?,1,?)", member, "member-" + member,
                        String.format("000000%05d", member % 100000));
                db.update("insert into ums_member_address(id,member_id,full_name,is_default,del_flag) values(?,?,?,1,0)",
                        member, member, "Player " + member);
            }
            db.update("insert into club(id,member_id,name,del_flag) values(?,?,?,0)", AUTHOR_CLUB, authorOwnsClub ? AUTHOR : 77L, "Author club");
            if (authorOwnsClub) db.update("insert into club_leader(id,member_id,status) values(1,?,1)", AUTHOR);
        }

        private SqlSessionTemplate mappers(DataSource source) throws Exception {
            SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
            factory.setDataSource(source);
            factory.setConfigLocation(new ClassPathResource("mybatis/mybatis-config.xml"));
            factory.setTypeAliasesPackage("com.chengyinhub.business.domain,com.chengyinhub.system.domain");
            List<Resource> xml = new ArrayList<>();
            for (String name : List.of("CmsTopicMapper", "CmsTopicChapterMapper", "CmsTopicNodeMapper", "OmsTicketMapper",
                    "MerchantChapterOfferMapper", "AuditTaskMapper", "AuditRecordMapper", "BusinessAuditEventMapper",
                    "CoopOrderMapper", "CoopInviteMapper", "MerchantChapterApplicationMapper", "MmsMerchantMapper",
                    "ClubMapper", "ClubLeaderMapper", "ClubMemberMapper", "CmsRegistrationMapper",
                    "CmsRegistrationMerchantMapper", "CmsActivityMapper", "TopicSaleSnapshotMapper", "UmsMemberMapper",
                    "UmsMemberAddressMapper", "PlatformPassMapper", "PublicContentCatalogMapper",
                    "CmsTopicContentRevisionMapper")) {
                xml.add(new ClassPathResource("mapper/business/" + name + ".xml"));
            }
            factory.setMapperLocations(xml.toArray(new Resource[0]));
            return new SqlSessionTemplate(factory.getObject());
        }

        // ---------------- 服务

        private <T> T m(Class<T> type) { return sql.getMapper(type); }

        @SuppressWarnings("unchecked")
        private <T> T tx(Object target, Class<?>... interfaces) {
            ProxyFactory proxy = new ProxyFactory(target);
            if (interfaces.length == 0) proxy.setProxyTargetClass(true); else proxy.setInterfaces(interfaces);
            proxy.addAdvice(new TransactionInterceptor(f.manager, new AnnotationTransactionAttributeSource()));
            return (T) proxy.getProxy();
        }

        private void wire() throws Exception {
            CmsTopicMapper topics = m(CmsTopicMapper.class);
            CmsTopicChapterMapper chapters = m(CmsTopicChapterMapper.class);
            OmsTicketMapper tickets = m(OmsTicketMapper.class);
            MerchantChapterOfferMapper offers = m(MerchantChapterOfferMapper.class);
            tasks = m(AuditTaskMapper.class);
            registrations = m(CmsRegistrationMapper.class);
            activities = m(CmsActivityMapper.class);
            ClubMapper clubs = m(ClubMapper.class);

            CommercialTopicPolicy policy = new CommercialTopicPolicy(tickets, chapters, offers, topics);
            CommercialReviewStatusSource reviewStatus = new CommercialReviewStatusSourceImpl(tasks, topics, policy);
            ITopicLifecycleService lifecycle = tx(new TopicLifecycleServiceImpl(topics, policy, reviewStatus), ITopicLifecycleService.class);
            CoopOrderLineupSource lineup = new FailClosedCoopOrderLineupSource(m(CoopOrderMapper.class), m(CoopInviteMapper.class));
            MerchantPublishedTopicTransferGate transfer = new MerchantPublishedTopicTransferGate(m(MmsMerchantMapper.class), clubs, lineup);
            PendingRecruitWorkflowTerminator terminator = new PendingRecruitWorkflowTerminatorImpl(m(CoopInviteMapper.class),
                    m(MerchantChapterApplicationMapper.class));

            TopicSaleFinalizationServiceImpl finalization = new TopicSaleFinalizationServiceImpl(topics, tickets, chapters, offers,
                    lineup, provider(terminator), policy, reviewStatus, transfer);
            autowireMocks(finalization);
            ReflectionTestUtils.setField(finalization, "saleSnapshotMapper", m(TopicSaleSnapshotMapper.class));
            ReflectionTestUtils.setField(finalization, "activityMapper", activities);
            ReflectionTestUtils.setField(finalization, "productRoleService", f.roles);
            ReflectionTestUtils.setField(finalization, "clubMapper", clubs);
            ReflectionTestUtils.setField(finalization, "clubLeaderMapper", m(ClubLeaderMapper.class));
            ReflectionTestUtils.setField(finalization, "registrationMerchantMapper", m(CmsRegistrationMerchantMapper.class));
            ReflectionTestUtils.setField(finalization, "topicNodeMapper", m(CmsTopicNodeMapper.class));
            ITopicSaleFinalizationService sale = tx(finalization, ITopicSaleFinalizationService.class);

            AuditTaskServiceImpl auditTarget = new AuditTaskServiceImpl();
            autowireMocks(auditTarget);
            ReflectionTestUtils.setField(auditTarget, "auditTaskMapper", tasks);
            ReflectionTestUtils.setField(auditTarget, "auditRecordMapper", m(AuditRecordMapper.class));
            ReflectionTestUtils.setField(auditTarget, "businessAuditEventMapper", m(BusinessAuditEventMapper.class));
            ReflectionTestUtils.setField(auditTarget, "cmsTopicMapper", topics);
            ReflectionTestUtils.setField(auditTarget, "cmsActivityMapper", activities);
            ReflectionTestUtils.setField(auditTarget, "topicLifecycleService", lifecycle);
            ReflectionTestUtils.setField(auditTarget, "topicSaleFinalizationService", sale);
            audit = tx(auditTarget, IAuditTaskService.class);

            TopicCommercialReviewServiceImpl commercialTarget = new TopicCommercialReviewServiceImpl(topics, lifecycle, audit,
                    policy, transfer, m(TopicSaleSnapshotMapper.class), mock(TopicSaleCanonicalBuilder.class));
            ITopicCommercialReviewService commercial = tx(commercialTarget, ITopicCommercialReviewService.class);
            ReflectionTestUtils.setField(auditTarget, "commercialReviewServiceProvider", provider(commercial));

            // 发布服务:fixture 已装好真实建题 / 发布内容闸;把商业审核相关协作者换成真的
            TopicBundleReviewService bundle = new TopicBundleReviewService(f.topics, f.chapters, f.nodes, f.templateMapper);
            ReflectionTestUtils.setField(bundle, "themeStateKeyMapper", f.sql.getMapper(ThemeStateKeyMapper.class));
            f.set("topicBundleReviewService", bundle);
            f.set("auditTaskService", audit);
            f.set("commercialTopicPolicy", policy);
            f.set("topicCommercialReviewService", commercial);
            f.set("omsTicketMapper", tickets);
            f.set("cmsActivityMapper", activities);        // 专业版发布时建自办活动壳(真表)
            f.set("cmsRegistrationMapper", registrations);
            // 建题读俱乐部归属:ClubServiceImpl 这两个方法就是直接转发 ClubMapper(同一 SQL)
            IClubService clubReads = mock(IClubService.class);
            when(clubReads.selectClubByIdForUpdate(anyLong())).thenAnswer(i -> clubs.selectClubByIdForUpdate(i.getArgument(0)));
            when(clubReads.selectClubByMemberId(anyLong())).thenAnswer(i -> clubs.selectClubByMemberId(i.getArgument(0)));
            when(clubReads.selectClubById(anyLong())).thenAnswer(i -> clubs.selectClubById(i.getArgument(0)));
            f.set("clubService", clubReads);
            publication = (TopicPublicationService) f.get("topicPublicationService");
            // 发布修订落真表:订单复制的路线时区只认最新发布修订
            revisions = new TopicContentRevisionServiceImpl();
            ReflectionTestUtils.setField(revisions, "revisionMapper",
                    m(com.chengyinhub.business.mapper.CmsTopicContentRevisionMapper.class));
            ReflectionTestUtils.setField(revisions, "cmsTopicMapper", topics);
            ReflectionTestUtils.setField(publication, "contentRevisionService", revisions);
            checks = new TopicPublishCheckService(f.nodes, f.templateMapper,
                    new ThemeStateKeyService(f.sql.getMapper(ThemeStateKeyMapper.class)),
                    new TopicStateKeyRefService(f.nodes, f.templateMapper, f.chapters), bundle);
            // 开售预告读的就是开售终检那几个真源:票种表、冻结阵容、俱乐部 / 主理人表
            checks.setSaleReadinessSources(tickets, lineup, clubs, m(ClubLeaderMapper.class));
            places = new TopicLocationBindingService();
            ReflectionTestUtils.setField(places, "cmsTopicMapper", f.topics);
            ReflectionTestUtils.setField(places, "cmsTopicNodeMapper", f.nodes);
            ReflectionTestUtils.setField(places, "contentWriteGuard", f.guard);

            // 通行证
            PlatformPassProperties props = new PlatformPassProperties();
            props.setEnabled(true);
            props.getXpay().setEnabled(true); props.getXpay().setOfferId("OFFER_IT");
            props.getXpay().setAppKey("it-only-key"); props.getXpay().setEnv(1);
            pass = new PlatformPassService(m(PlatformPassMapper.class), props, f.manager);
            xpay = mock(XpayGateway.class);
            UmsMemberMapper members = mock(UmsMemberMapper.class);
            when(members.selectUmsMemberById(anyLong())).thenAnswer(i -> {
                UmsMember member = new UmsMember(); member.setId(i.getArgument(0)); member.setWxOpenId("openid-" + i.getArgument(0));
                return member;
            });
            ReflectionTestUtils.setField(pass, "xpay", xpay);
            ReflectionTestUtils.setField(pass, "memberMapper", members);
            ReflectionTestUtils.setField(pass, "miniSessions", mock(IWeChatMiniSessionService.class));

            // 报名
            CmsRegistrationServiceImpl registrationTarget = new CmsRegistrationServiceImpl();
            autowireMocks(registrationTarget);
            ReflectionTestUtils.setField(registrationTarget, "cmsRegistrationMapper", registrations);
            ReflectionTestUtils.setField(registrationTarget, "cmsTopicMapper", topics);
            ReflectionTestUtils.setField(registrationTarget, "omsTicketMapper", tickets);
            ReflectionTestUtils.setField(registrationTarget, "umsMemberMapper", m(UmsMemberMapper.class));
            ReflectionTestUtils.setField(registrationTarget, "cmsActivityMapper", activities);
            ReflectionTestUtils.setField(registrationTarget, "topicSaleSnapshotMapper", m(TopicSaleSnapshotMapper.class));
            ReflectionTestUtils.setField(registrationTarget, "clubMapper", clubs);
            ReflectionTestUtils.setField(registrationTarget, "clubMemberMapper", m(ClubMemberMapper.class));
            ReflectionTestUtils.setField(registrationTarget, "commercialTopicPolicy", policy);
            ReflectionTestUtils.setField(registrationTarget, "productRoleService", f.roles);
            ReflectionTestUtils.setField(registrationTarget, "platformPassService", pass);
            ReflectionTestUtils.setField(registrationTarget, "clubWaitlistOrderBridge", null);
            registrationService = registrationTarget;
            // 通知是外部系统:意图存储用替身,但按真实存储的形状回(未登记 = null,登记后给正 id)
            ISystemNotificationIntentService intents = mock(ISystemNotificationIntentService.class);
            when(intents.findIntentId(anyString())).thenReturn(null);
            when(intents.enqueue(anyLong(), any(), any(), any(), anyString())).thenReturn(1L);
            ReflectionTestUtils.setField(registrationTarget, "systemNotificationIntents", intents);
            Object registrationProxy = tx(registrationTarget, ICmsRegistrationService.class, IRegistrationCreationTransaction.class);

            IWechatPayService wechat = mock(IWechatPayService.class);
            when(wechat.isReady()).thenReturn(true);
            RegistrationOrderCreateGateImpl gate = new RegistrationOrderCreateGateImpl();
            autowireMocks(gate);
            ICmsTopicService topicReads = mock(ICmsTopicService.class);
            when(topicReads.selectCmsTopicById(anyLong())).thenAnswer(i -> topics.selectCmsTopicById(i.getArgument(0)));
            ReflectionTestUtils.setField(gate, "registrationService", registrationProxy);
            ReflectionTestUtils.setField(gate, "topicService", topicReads);
            ReflectionTestUtils.setField(gate, "wechatPayService", wechat);
            ReflectionTestUtils.setField(gate, "umsMemberMapper", m(UmsMemberMapper.class));
            ReflectionTestUtils.setField(gate, "umsMemberAddressMapper", m(UmsMemberAddressMapper.class));
            ReflectionTestUtils.setField(gate, "selfPlayXpay", null);
            RegistrationOrderServiceImpl orders = new RegistrationOrderServiceImpl();
            ReflectionTestUtils.setField(orders, "registrationService", registrationProxy);
            ReflectionTestUtils.setField(orders, "registrationCreationTransaction", registrationProxy);
            ReflectionTestUtils.setField(orders, "registrationOrderCreateGate", gate);
            RegistrationCheckoutServiceImpl checkoutTarget = new RegistrationCheckoutServiceImpl();
            WechatPaymentOperations payments = mock(WechatPaymentOperations.class);
            when(payments.isReady()).thenReturn(false); // 外部支付通道:本测试里不可用
            ReflectionTestUtils.setField(checkoutTarget, "registrationService", registrationProxy);
            ReflectionTestUtils.setField(checkoutTarget, "registrationOrderService", orders);
            ReflectionTestUtils.setField(checkoutTarget, "wechatPayService", payments);
            ReflectionTestUtils.setField(checkoutTarget, "cmsRegistrationMapper", registrations);
            ReflectionTestUtils.setField(checkoutTarget, "registrationOrderCreateGate", gate);
            checkout = tx(checkoutTarget, IRegistrationCheckoutService.class);
        }

        // ---------------- 步骤

        long createDraft(TopicCreateDTO dto) { return f.create(dto, true); }

        void placeCountry(long id, String code) {
            assertEquals(code, f.tx.execute(t -> places.setPlaceCountry(id, code, AUTHOR, AUTHOR)).get("placeCountryCode"));
        }

        /** 带第一站时区(写入总闸只对地点服务打开;发布审核不要求时区,与闸关时同)。 */
        void placeCountry(long id, String code, String zone) {
            ReflectionTestUtils.setField(places, "timezoneGate", new ClubEventTimezoneFeatureGate() {
                @Override public boolean isEnabled() { return true; }
            });
            assertEquals(zone, f.tx.execute(t -> places.setPlaceCountry(id, code, zone, AUTHOR, AUTHOR)).get("placeTimezone"));
        }

        /** 路线再发布一版:合同里换成另一个时区,按当前发布头字节记一条新的发布修订(生产 recordPublishedRevision)。 */
        void republishWithZone(long id, String zone) {
            db.update("update cms_topic set content_contract_json = json_set(content_contract_json, '$.placeTimezone', ?)"
                    + " where id = ?", zone, id);
            String head = db.queryForObject("select published_route_graph_json from cms_topic where id = ?", String.class, id);
            assertNotNull(head, "已有发布头");
            f.tx.execute(t -> revisions.recordPublishedRevision(
                    com.chengyinhub.business.domain.dto.TopicContentRevisionWrite.of(id, head, "it-republish-" + zone)));
        }

        List<TopicPublishCheckService.PublishCheckIssue> publishCheck(long id) {
            f.sql.clearCache();
            return checks.check(f.topics.selectCmsTopicById(id));
        }

        TopicBundleSubmitResultVO publish(long id) { return f.service.publishDraftWithReview(id, AUTHOR, null); }

        void approve(long taskId) {
            AuditReviewDTO request = new AuditReviewDTO();
            request.setStatus(AuditTask.STATUS_APPROVED);
            request.setRequestId("it-review-" + taskId + "-" + (++requests));
            assertEquals(1, audit.review(taskId, REVIEWER, request));
        }

        long openTask(String bizType, long topicId) {
            return db.queryForObject("select id from audit_task where biz_type=? and biz_id=? and status in (0,3)",
                    Long.class, bizType, topicId);
        }

        String snapshot(long taskId) {
            return db.queryForObject("select snapshot_json from audit_task where id=?", String.class, taskId);
        }

        TopicPublicationStatusVO status(long id) {
            return f.tx.execute(t -> publication.publicationStatus(f.topics.selectCmsTopicById(id)));
        }

        /**
         * selling_started_at 是 DATETIME(秒)。finalizeForSale 先把开售时刻截到整秒再写,所以存下的时刻不会被
         * MySQL 进位到「下一秒」:开售审核一通过,publish-status 就是 onSale=true,不用等。
         */
        void assertOnSaleAtOnce(long id) {
            TopicPublicationStatusVO first = status(id);
            assertTrue(first.getSale().isOnSale(), "开售后立刻可售, blockReason=" + first.getSale().getBlockReason());
            Date started = f.tx.execute(t -> f.topics.selectCmsTopicById(id)).getSellingStartedAt();  // 与服务同一读法
            assertEquals(0L, started.getTime() % 1000L, "整秒");
            assertFalse(started.after(new Date()), "存下的开售时刻不在未来");
        }

        void activePass(long member) {
            Map<String, Object> created = pass.createOrder(member, "YEAR", "XPAY", "it-pass-" + member);
            String no = (String) created.get("orderNo");
            long fee = ((Number) created.get("priceFen")).longValue();
            JSONObject order = new JSONObject();
            order.put("order_id", no); order.put("status", 4); order.put("paid_fee", fee); order.put("order_fee", fee);
            order.put("refund_fee", fee); order.put("wx_order_id", "WX-" + no);
            JSONObject reply = new JSONObject(); reply.put("errcode", 0); reply.put("order", order);
            when(xpay.queryOrder(eq("openid-" + member), eq(no), anyInt())).thenReturn(reply);
            assertEquals("PAID", pass.confirmXpay(member, no).get("status"));
        }

        RegistrationCheckoutResult checkout(long member, long topicId, String requestId) {
            RegistrationRequest request = new RegistrationRequest();
            request.setOwnerType(1); request.setOwnerId(topicId);
            request.setRealName("Player " + member); request.setPhone("10000000000");
            request.setIsUsePoint(0); request.setRequestId(requestId);
            return checkout.createOrReplay(member, request);
        }

        Map<String, Object> topicRow(long id) {
            return db.queryForMap("select cast(is_draft as signed) is_draft,cast(status as signed) status,"
                    + "cast(user_status as signed) user_status,cast(check_status as signed) check_status,cast(lifecycle as signed) lifecycle,"
                    + "selling_started_at,sale_end_at,start_date,end_date,fee_platform_rate,recruit_deadline,self_play,"
                    + "self_play_price,club_id,cast(merchant_status as signed) merchant_status,cast(open_club_pool as signed) open_club_pool from cms_topic where id=?", id);
        }

        int count(String query, Object... args) { return db.queryForObject(query, Integer.class, args); }

        void record(String step, long id) {
            TopicPublicationStatusVO s = status(id);
            facts.put(step, "onSale=" + s.getSale().isOnSale() + " lifecycleSaleOpen=" + s.getSale().isLifecycleSaleOpen()
                    + " awaitingReview=" + s.getSale().isAwaitingReview() + " nextStep=" + s.getSale().getNextStep()
                    + " nextStepCode=" + s.getSale().getNextStepCode()
                    + " blockReason=" + s.getSale().getBlockReason() + " review=" + s.getReview().getState()
                    + " visible=" + s.getVisibility().isVisible() + " playable=" + s.getPlayable().isPlayable());
        }

        void print() { facts.forEach((k, v) -> System.out.println("US_ROUTE_PASS_PROOF " + k + " | " + v)); }

        @Override public void close() { f.close(); }
    }

    // ------------------------------------------------------------------ 工具

    @SuppressWarnings("unchecked")
    static <T> ObjectProvider<T> provider(T value) {
        ObjectProvider<T> p = mock(ObjectProvider.class);
        when(p.getObject()).thenReturn(value);
        when(p.getIfAvailable()).thenReturn(value);
        return p;
    }

    /** 所有尚未赋值的 @Autowired 字段先放 Mockito 默认替身(ObjectProvider 给出对应类型的替身);真实协作者随后覆盖。 */
    static void autowireMocks(Object target) throws Exception {
        for (Class<?> type = target.getClass(); type != null && type != Object.class; type = type.getSuperclass()) {
            for (Field field : type.getDeclaredFields()) {
                if (!field.isAnnotationPresent(Autowired.class)) continue;
                field.setAccessible(true);
                if (field.get(target) != null) continue;
                if (field.getType() == ObjectProvider.class) {
                    Class<?> inner = (Class<?>) ((ParameterizedType) field.getGenericType()).getActualTypeArguments()[0];
                    field.set(target, provider(mock(inner)));
                } else if (!field.getType().isPrimitive() && !java.lang.reflect.Modifier.isFinal(field.getType().getModifiers())) {
                    field.set(target, mock(field.getType()));
                }
            }
        }
    }
}
