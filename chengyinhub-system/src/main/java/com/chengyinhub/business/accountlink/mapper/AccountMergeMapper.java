package com.chengyinhub.business.accountlink.mapper;

import com.chengyinhub.business.accountlink.MemberColumn;
import com.chengyinhub.business.accountlink.MergeColumn;
import com.chengyinhub.business.accountlink.MergeGrowth;
import com.chengyinhub.business.accountlink.MergeRows;
import org.apache.ibatis.annotations.Param;

import java.util.Collection;
import java.util.List;

/**
 * 客服合并的核对与逐行转移。会员号一律按字符串传：列类型有数字也有字符串（invite_user_id），
 * 字符串常量两种都能走索引。
 */
public interface AccountMergeMapper {
    List<MergeRows> selectTableColumns(@Param("tables") Collection<String> tables);

    /** 主键与唯一键，按表、键、顺序排列；name 是键名。 */
    List<MergeRows> selectUniqueKeys(@Param("tables") Collection<String> tables);

    List<MergeRows> countRows(@Param("columns") Collection<MemberColumn> columns, @Param("memberId") String memberId);

    /** 停用账号在该列的行数、其中留下的行数与逐行内容校验和。 */
    MergeRows summarize(@Param("c") MergeColumn column, @Param("closed") String closed,
                        @Param("survivor") String survivor);

    /** 要转移的行的主键（JSON 数组）；必须在任何写入之前全部取完，否则「两边都有」会把刚转来的行算进去。 */
    List<String> selectMovingKeys(@Param("c") MergeColumn column, @Param("closed") String closed,
                                  @Param("survivor") String survivor);

    int countPairRows(@Param("table") String table, @Param("left") String left, @Param("right") String right,
                      @Param("one") String one, @Param("two") String two);

    /** 未了结的钱、冲突身份等拦截原因；库里没有的表跳过。 */
    List<String> selectBlockers(@Param("tables") Collection<String> tables, @Param("memberId") Long memberId);

    int countActivePasses(@Param("one") Long one, @Param("two") Long two);

    long sumPointLedger(Long memberId);

    long sumMovingPoints(@Param("c") MergeColumn column, @Param("closed") String closed,
                         @Param("survivor") String survivor);

    MergeGrowth selectGrowth(Long memberId);

    int insertChanges(@Param("reviewId") Long reviewId, @Param("c") MergeColumn column, @Param("keys") List<String> keys,
                      @Param("oldMemberId") Long oldMemberId);

    int insertValueChange(@Param("reviewId") Long reviewId, @Param("table") String table,
                          @Param("column") String column, @Param("rowId") Long rowId,
                          @Param("memberId") Long memberId, @Param("oldValue") String oldValue);

    /** keys 每项是一行的主键值，顺序与 primaryKey 相同。 */
    int moveRows(@Param("c") MergeColumn column, @Param("keys") List<List<Object>> keys,
                 @Param("closed") String closed, @Param("survivor") String survivor);
}
