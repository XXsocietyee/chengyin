package com.chengyinhub.business.accountlink.mapper;

import com.chengyinhub.business.accountlink.AccountLinkAudit;
import com.chengyinhub.business.accountlink.AccountLinkMember;
import com.chengyinhub.business.accountlink.MemberColumn;
import org.apache.ibatis.annotations.Param;

import java.util.Collection;
import java.util.List;

/** 账号关联的只读核对、审计与停用账号的登录密码；ums_member 的写入留在 UmsMemberMapper。 */
public interface AccountLinkMapper {
    List<Long> selectIdsByPhone(String phone);

    /** 当前读并锁住该手机号的索引区间，防止核对后又被别的账号占用。 */
    List<Long> selectIdsByPhoneForUpdate(String phone);

    List<Long> selectIdsByWxOpenId(String wxOpenId);

    List<Long> selectIdsByUnionId(String unionId);

    List<Long> selectIdsByUnionIdForUpdate(String unionId);

    List<AccountLinkMember> selectMembers(@Param("ids") Collection<Long> ids);

    /** 固定按 id 升序加行锁。 */
    List<AccountLinkMember> selectMembersForUpdate(@Param("ids") Collection<Long> ids);

    /** 当前库里所有以 member_id 结尾的基表列。 */
    List<MemberColumn> selectMemberColumns();

    /** 指定的基表列中当前库实际存在的部分。 */
    List<MemberColumn> selectExistingColumns(@Param("columns") Collection<MemberColumn> columns);

    /** 返回有该会员数据的「表.列」；表名列名只来自上面两个查询。 */
    List<String> selectColumnsWithData(@Param("columns") Collection<MemberColumn> columns,
                                       @Param("memberId") Long memberId);

    int countNonWelcomePointRows(Long memberId);

    long sumWelcomePoints(Long memberId);

    int countInvitees(@Param("memberId") String memberId);

    int deleteLoginPassword(Long memberId);

    /** 停用账号的 Apple 账号码改指保留账号，含更早合并进停用账号的码；否则已付款的通行证送不到人。 */
    int pointAppleAccountCodes(@Param("retiredId") Long retiredId, @Param("survivorId") Long survivorId);

    int insertAudit(AccountLinkAudit audit);
}
