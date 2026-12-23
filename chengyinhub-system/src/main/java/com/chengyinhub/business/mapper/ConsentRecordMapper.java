package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.ConsentRecord;
import org.apache.ibatis.annotations.Param;

import java.util.List;

public interface ConsentRecordMapper {
    ConsentRecord selectLatestRoamLocationForUpdate(@Param("memberId") Long memberId);
    ConsentRecord selectLatestRoamLocation(@Param("memberId") Long memberId);
    ConsentRecord selectLatestLocationForUpdate(@Param("memberId") Long memberId, @Param("scene") String scene);
    ConsentRecord selectLatestLocation(@Param("memberId") Long memberId, @Param("scene") String scene);

    int insertConsentRecord(ConsentRecord record);

    ConsentRecord selectByRequestId(@Param("memberId") Long memberId, @Param("requestId") String requestId);

    ConsentRecord selectByRequestIdForShare(@Param("requestId") String requestId);

    ConsentRecord selectLatestRoamPresence(@Param("memberId") Long memberId);

    ConsentRecord selectLatest(@Param("memberId") Long memberId,
                               @Param("docType") String docType,
                               @Param("scene") String scene);

    /** 最新撤回之后、指定版本的最新 AGREE(无 scope);byId 与定位场景的「按 id 判最新」一致。 */
    ConsentRecord selectLatestAgreeOfVersion(@Param("memberId") Long memberId,
                                             @Param("docType") String docType,
                                             @Param("scene") String scene,
                                             @Param("docVersion") String docVersion,
                                             @Param("byId") boolean byId);
    /** routes-v11 usage-records:本人 app_launch 场景、未限定范围的协议同意/撤回记录,id 倒序;beforeId=0 从最新开始。 */
    List<ConsentRecord> selectAppLaunchHistory(@Param("memberId") Long memberId,
                                               @Param("beforeId") long beforeId,
                                               @Param("limit") int limit);

    /** 本人 app_launch 场景、未限定范围的一条记录(按 request_id)。 */
    ConsentRecord selectAppLaunchByRequestId(@Param("memberId") Long memberId, @Param("requestId") String requestId);

    ConsentRecord selectLatestScoped(@Param("memberId") Long memberId,
                                     @Param("docType") String docType,
                                     @Param("scene") String scene,
                                     @Param("scopeType") String scopeType,
                                     @Param("scopeId") Long scopeId);

    /** 留存到期:撤回早于 cutoff 的撤回行及其之前的同意行中,仍有 IP 的 id(大于 afterId,升序,最多 limit 个)。 */
    List<Long> selectWithdrawnIpCandidateIds(@Param("cutoff") java.util.Date cutoff,
            @Param("afterId") long afterId, @Param("limit") int limit);

    /** 留存到期:注销完成早于 cutoff、之后无新记录的会员,其仍有 IP 的记录 id。 */
    List<Long> selectDeletedAccountIpCandidateIds(@Param("cutoff") java.util.Date cutoff,
            @Param("afterId") long afterId, @Param("limit") int limit);

    /** 留存到期:同上会员的 usage_data 记录 id(整行删除)。 */
    List<Long> selectDeletedAccountUsageDataIds(@Param("cutoff") java.util.Date cutoff,
            @Param("afterId") long afterId, @Param("limit") int limit);

    /** 只清 ip_address,其他列不动。 */
    int clearIpByIds(@Param("ids") List<Long> ids);

    /** 只删 doc_type='usage_data' 的行。 */
    int deleteUsageDataByIds(@Param("ids") List<Long> ids);
}
