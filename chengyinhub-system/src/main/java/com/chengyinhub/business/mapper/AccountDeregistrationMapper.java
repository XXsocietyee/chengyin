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

    /** 删除发给 Apple 的账号码（含合并进来的）；通行证订单作为付款凭据保留。 */
    int deleteAppleAccountCodes(@Param("memberId") Long memberId);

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

    /** 使用数据开关(本人选择 + 改动时间),注销后不留。 */
    int deleteAnalyticsPreference(@Param("memberId") Long memberId);

    /** 这些表里当前库实际存在的(部分表随后续 migration 落库,环境之间不一致)。 */
    List<String> selectExistingTables(@Param("tables") java.util.Collection<String> tables);

    /** 直接并入这些会员的账号:id / closed(1=确实是因合并停用的状态,与 UmsMemberMapper.retireJoinedMember 对应;已随注销清理过的也算)。 */
    List<java.util.Map<String, Object>> selectJoinedInto(@Param("survivorIds") List<Long> survivorIds);

    /** 该会员并入的账号里还没注销的个数。 */
    int countExistingSurvivors(@Param("memberId") Long memberId);

    List<Long> selectLinkReviewIds(@Param("memberIds") List<Long> memberIds);

    /** 未结的关闭,已结的保持结论;phone_hash 全部换成不对应任何号码的定值。 */
    int closeLinkReviews(@Param("ids") List<Long> ids, @Param("now") Date now);

    /** 清除本人留在路线据点的留言(该表目前没有自己的 Mapper) */
    int deleteXmasTreeLines(@Param("memberId") Long memberId);

    /** 执行期阻断 → 置注销单失败(仅 PENDING 时) */
    int markFailed(@Param("id") Long id, @Param("reason") String reason, @Param("time") Date time);

    int complete(@Param("id") Long id, @Param("completeTime") Date completeTime);

    // ===== 2026-12-22 注销覆盖:聊天消息清空进度(只由 AccountChatMessageEraser 调用) =====
    int countColumn(@Param("table") String table, @Param("column") String column);

    /** 锁住一个已注销账号的会员行;不是已注销账号返回 null。 */
    Long lockDeletedMember(@Param("memberId") Long memberId);

    /** 在注销事务内、完成之前:这张申请完成后要清本人发出的聊天消息。 */
    int markChatErasurePending(@Param("id") Long id);

    /** 已完成、聊天消息还没清完的申请:id, member_id;上次尝试最早的在前,总也清不完的不挡别的。 */
    List<java.util.Map<String, Object>> selectChatErasurePending(@Param("limit") int limit);

    /** 记下这次补清尝试的时间(只改 update_time)。 */
    int touchChatErasure(@Param("id") Long id, @Param("now") Date now);

    int markChatErasureDone(@Param("id") Long id, @Param("now") Date now);
}
