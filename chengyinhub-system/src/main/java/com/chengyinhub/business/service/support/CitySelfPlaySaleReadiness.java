package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.OmsTicket;
import com.chengyinhub.business.service.support.TopicPublishCheckService.PublishCheckIssue;
import com.chengyinhub.common.constant.ProductType;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Date;
import java.util.List;
import java.util.function.BooleanSupplier;
import java.util.function.Supplier;

/**
 * 发布前试检查的开售预告:只看「城市定向 + 自玩 + 自玩价 &gt; 0 + 没有有效票种」的路线,
 * 把开售审核通过时({@code TopicSaleFinalizationServiceImpl.finalizeForSale})才会拒绝的问题提前列成 warn。
 *
 * <p>为什么是 warn 不是 error:publish-draft 与立项审核照旧接受这样的路线,老客户端也照旧能发;
 * 这里只是让作者在发布前就知道「开售审核会被拒,要改哪个字段」。判断全部调开售终检的同一份规则
 * ({@link TopicSaleTimeValidator}、{@link FulfillmentWindowResolver}、{@link SaleOrganizerRule}),
 * 不另写一套,也不按中文文案判断。只读。
 */
public final class CitySelfPlaySaleReadiness {

    public static final String SOURCE = "saleReadiness";
    /** 没有开始或结束日期:找不到售票截止(或主题履约窗),开售审核必拒。 */
    public static final String CODE_SALE_DATES_MISSING = "SALE_DATES_MISSING";
    /** 日期齐全但 saleEndAt 为空,服务端也补不出(无俱乐部路线不补)。 */
    public static final String CODE_SALE_END_MISSING = "SALE_END_MISSING";
    public static final String CODE_SALE_END_AFTER_ROUTE_END = "SALE_END_AFTER_ROUTE_END";
    public static final String CODE_SALE_END_PASSED = "SALE_END_PASSED";
    /** 既无作者本人俱乐部,也无冻结阵容里的主办俱乐部,也不是「开放承接池 + 招商截止」。 */
    public static final String CODE_SALE_CLUB_REQUIRED = "SALE_CLUB_REQUIRED";

    public static final String FIELD_DATES = "startDate/endDate";
    public static final String FIELD_SALE_END = "saleEndAt";
    public static final String FIELD_CLUB = "clubId";

    private CitySelfPlaySaleReadiness() {
    }

    /** 只对城市定向的付费自玩、且没有有效票种的路线出预告;其余主题一条都不加。 */
    public static boolean applies(CmsTopic topic, Collection<OmsTicket> tickets) {
        if (topic == null || !Integer.valueOf(ProductType.ORIENTEERING).equals(topic.getProductType())
                || !Integer.valueOf(1).equals(topic.getSelfPlay())
                || topic.getSelfPlayPrice() == null || topic.getSelfPlayPrice().compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }
        if (tickets != null) for (OmsTicket ticket : tickets) {
            if (TopicSaleTimeValidator.isActiveTicket(ticket)) return false;
        }
        return true;
    }

    /**
     * @param now      判断「售票截止已过」用的时刻(开售终检用开售时刻,这里用当前时刻)
     * @param ownsClub 主题绑定的俱乐部归发布者本人({@link SaleOrganizerRule#publishingClubOwnsTopic})
     * @param lineup   冻结阵容;读失败时不出俱乐部这一条(不猜)
     */
    public static List<PublishCheckIssue> warnings(CmsTopic topic, Collection<OmsTicket> tickets, Date now,
                                                   BooleanSupplier ownsClub,
                                                   Supplier<List<CoopOrderLineupSource.LineupEntry>> lineup) {
        List<PublishCheckIssue> issues = new ArrayList<PublishCheckIssue>();
        if (!applies(topic, tickets)) return issues;

        boolean dates = FulfillmentWindowResolver.hasTopicDates(topic);
        if (!dates) {
            issues.add(warn(CODE_SALE_DATES_MISSING, FIELD_DATES,
                    "自玩路线开售需要开始日期和结束日期；缺少后找不到售票截止时间，开售审核会被拒绝"));
        } else if (topic.getSaleEndAt() == null) {
            issues.add(warn(CODE_SALE_END_MISSING, FIELD_SALE_END,
                    "缺少售票截止时间，服务端无法补出，开售审核会被拒绝；请填写不晚于结束日期的售票截止时间"));
        }
        if (topic.getSaleEndAt() != null) {
            if (TopicSaleTimeValidator.saleEndReached(topic, now)) {
                issues.add(warn(CODE_SALE_END_PASSED, FIELD_SALE_END,
                        "售票截止时间已过，开售审核会被拒绝；请改到未来的时间"));
            }
            if (dates && saleEndAfterTopicEnd(topic)) {
                issues.add(warn(CODE_SALE_END_AFTER_ROUTE_END, FIELD_SALE_END,
                        "售票截止时间不能晚于主题结束时间，开售审核会被拒绝"));
            }
        }
        if (clubRequired(topic, ownsClub, lineup)) {
            issues.add(warn(CODE_SALE_CLUB_REQUIRED, FIELD_CLUB,
                    "开售需要你本人的俱乐部承办；未绑定本人俱乐部、也没有主办俱乐部时开售审核会被拒绝"));
        }
        return issues;
    }

    /** 开始晚于结束等非法日期由履约窗解析拒绝;那不是这几条预告要说的事,这里不报。 */
    private static boolean saleEndAfterTopicEnd(CmsTopic topic) {
        try {
            return TopicSaleTimeValidator.saleEndAfterTopicEnd(topic);
        } catch (IllegalStateException invalidWindow) {
            return false;
        }
    }

    /**
     * 开售终检的两道:{@code assertOrganizer}(城市定向须恰好一个 ORGANIZER,或 0 个且绑定的是发布者本人俱乐部)
     * 与 {@code TopicSaleTimeValidator} 的「开放承接须有招商截止」。开放承接池且已有招商截止的路线
     * 会先进招募期去找主办俱乐部,这里不预告。
     */
    private static boolean clubRequired(CmsTopic topic, BooleanSupplier ownsClub,
                                        Supplier<List<CoopOrderLineupSource.LineupEntry>> lineup) {
        if (TopicSaleTimeValidator.isOpenRecruitment(topic) && topic.getRecruitDeadline() != null) return false;
        int organizers;
        try {
            organizers = SaleOrganizerRule.organizerCount(lineup == null ? null : lineup.get());
        } catch (RuntimeException unreadable) {
            return false;
        }
        return organizers == 0 && (ownsClub == null || !ownsClub.getAsBoolean());
    }

    private static PublishCheckIssue warn(String code, String field, String message) {
        return PublishCheckIssue.warn(code, null, message).at(field, SOURCE);
    }
}
