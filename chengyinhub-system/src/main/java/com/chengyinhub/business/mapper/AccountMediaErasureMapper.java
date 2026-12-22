package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.AccountMediaErasure;
import org.apache.ibatis.annotations.Param;

import java.util.Collection;
import java.util.Date;
import java.util.List;
import java.util.Map;

/** 会员照片文件删除队列。表名、列名参数只来自代码内清单与当前库结构的交集,从不来自请求。 */
public interface AccountMediaErasureMapper {
    /** 当前库全部表的列:table_name / column_name / data_type / max_length。 */
    List<Map<String, Object>> selectLiveColumns();

    /** 某会员在一列里存的、带有本站文件形状的值。via 非空时经它的 member_id 找归属。 */
    List<String> selectMemberValues(@Param("table") String table, @Param("column") String column,
            @Param("ownerColumn") String ownerColumn, @Param("via") String via, @Param("memberId") Long memberId);

    int countQueueTable();

    /** 已在队列里则只补上传回执证明,其余保持原样。 */
    int enqueue(@Param("memberId") Long memberId, @Param("objectKey") String objectKey, @Param("source") String source,
            @Param("uploadReceiptProven") boolean uploadReceiptProven, @Param("now") Date now);

    /** 该会员已保留或最终失败的文件重新排队、重新计时计次;objectKey 为空 = 他的全部。 */
    int reopenKeptOrFailed(@Param("memberId") Long memberId, @Param("objectKey") String objectKey, @Param("now") Date now);

    /** state / reason / total。 */
    List<Map<String, Object>> countByState();

    /** 已注销账号的文件里,早于 queuedBefore 排队、至今没有最终结论的个数。 */
    long countOverdue(@Param("queuedBefore") Date queuedBefore, @Param("finalReasons") Collection<String> finalReasons);

    int failAbandoned(@Param("maxAttempts") int maxAttempts, @Param("now") Date now);

    List<Long> selectDueIds(@Param("now") Date now, @Param("limit") int limit);

    int claim(@Param("id") Long id, @Param("token") String token, @Param("leaseUntil") Date leaseUntil, @Param("now") Date now);

    AccountMediaErasure selectClaimed(@Param("id") Long id, @Param("token") String token);

    /** 删除前最后确认:仍是本次处理者且租约未过期。 */
    int renew(@Param("id") Long id, @Param("token") String token, @Param("leaseUntil") Date leaseUntil, @Param("now") Date now);

    int seal(@Param("id") Long id, @Param("token") String token, @Param("priorState") String priorState,
            @Param("nextAttemptAt") Date nextAttemptAt, @Param("now") Date now);

    int keep(@Param("id") Long id, @Param("token") String token, @Param("reason") String reason,
            @Param("nextAttemptAt") Date nextAttemptAt, @Param("now") Date now);

    int done(@Param("id") Long id, @Param("token") String token, @Param("now") Date now);

    int postpone(@Param("id") Long id, @Param("token") String token, @Param("state") String state,
            @Param("errorCode") String errorCode, @Param("nextAttemptAt") Date nextAttemptAt, @Param("now") Date now);

    /** 一张表里可能提到这些文件的行;每行只取要查的列。 */
    List<Map<String, Object>> selectMentions(@Param("table") String table, @Param("columns") Collection<String> columns,
            @Param("needles") Collection<String> needles, @Param("idColumns") Collection<String> idColumns,
            @Param("idNeedles") Collection<String> idNeedles);
}
