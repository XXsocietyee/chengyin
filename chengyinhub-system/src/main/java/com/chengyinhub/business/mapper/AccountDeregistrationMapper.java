package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.AccountDeregistration;
import org.apache.ibatis.annotations.Param;

import java.util.Date;
import java.util.List;

public interface AccountDeregistrationMapper {
    AccountDeregistration selectLatestByMemberId(@Param("memberId") Long memberId);

    AccountDeregistration selectByIdForUpdate(@Param("id") Long id);

    int insert(AccountDeregistration deregistration);

    int cancelPending(@Param("memberId") Long memberId, @Param("cancelTime") Date cancelTime);

    int markMemberPending(@Param("memberId") Long memberId,
                          @Param("applyTime") Date applyTime,
                          @Param("executeAfter") Date executeAfter);

    int markMemberNormal(@Param("memberId") Long memberId);

    List<AccountDeregistration> selectDue(@Param("now") Date now);

    int countUnsettledRefunds(@Param("memberId") Long memberId);

    /** 通行证待支付、退款中，或退款复核未完成。已支付/已取消/已退款的历史单不挡注销。 */
    int countBlockingPlatformPassOrders(@Param("memberId") Long memberId);

    /** 店铺仍生效的路线供给(status=1 且未过期)。 */
    int countActiveShopOffers(@Param("memberId") Long memberId);

    /** 店铺作为受邀方仍生效的合作单;口径同 ClubMapper.countActiveCooperationsByClub。 */
    int countActiveShopCooperations(@Param("memberId") Long memberId);

    /** 店主名下未打款的合作结算;金额未知也算未结。 */
    int countUnpaidShopCoopSettlements(@Param("memberId") Long memberId);

    /** 未到确认终态的合作保证金;口径同 ClubMapper.selectPendingDepositsByClub。 */
    int countPendingShopDeposits(@Param("memberId") Long memberId);

    /** 店主应得、还没进余额的报名收入(按报名单去重)。 */
    int countUnpaidShopShares(@Param("memberId") Long memberId);

    /** 平台应付(核销计酬)还没打款的月份数;口径同商家结算概览 publicPayablePending。 */
    int countUnpaidShopPayableMonths(@Param("memberId") Long memberId);

    /** 顾客已领、未用、未过期的店铺券。 */
    int countUsableShopCoupons(@Param("memberId") Long memberId);

    /** 顾客在店铺下的未完成订单或售后。 */
    int countUnfinishedShopOrders(@Param("memberId") Long memberId);

    /** 套票里仍在约的到店预约。 */
    int countBookedShopReservations(@Param("memberId") Long memberId);

    int anonymizeMember(@Param("memberId") Long memberId);

    int anonymizeRegistrations(@Param("memberId") Long memberId);

    int anonymizeOrders(@Param("memberId") Long memberId);

    /** 清除提现申请(通道B)的姓名/银行卡/手机号明文+密文+掩码 PII;保留金额/流水做对账 */
    int anonymizeMemberWithdrawal(@Param("memberId") Long memberId);

    /** 清除快速提现(通道A)的 openid */
    int anonymizeCashWithdraw(@Param("memberId") Long memberId);

    /** 清除商家 lead 目录里的玩家 PII(电话/名称/地址/坐标) */
    int anonymizeMerchantLead(@Param("memberId") Long memberId);

    /** 清除发布者实名登记(姓名+身份证号密文+盲索引)。人不在了,这行没有留存的道理。 */
    int deleteMemberIdentity(@Param("memberId") Long memberId);

    int deleteMemberAddresses(@Param("memberId") Long memberId);

    /** 这些表里当前库实际存在的(部分表随后续 migration 落库,环境之间不一致)。 */
    List<String> selectExistingTables(@Param("tables") java.util.Collection<String> tables);

    /** 清除本人留在路线据点的留言(该表目前没有自己的 Mapper) */
    int deleteXmasTreeLines(@Param("memberId") Long memberId);

    /** 执行期阻断 → 置注销单失败(仅 PENDING 时) */
    int markFailed(@Param("id") Long id, @Param("reason") String reason, @Param("time") Date time);

    int complete(@Param("id") Long id, @Param("completeTime") Date completeTime);
}
