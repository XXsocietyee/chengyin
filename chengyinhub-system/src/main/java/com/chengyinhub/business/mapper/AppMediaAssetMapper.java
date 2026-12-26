package com.chengyinhub.business.mapper;
import org.apache.ibatis.annotations.Param;
import java.util.Map;
public interface AppMediaAssetMapper {
    java.util.List<Map<String,Object>> selectOwnedRecent(@Param("memberId") Long memberId);
    java.util.List<Map<String,Object>> selectOwnedBefore(@Param("memberId") Long memberId,@Param("beforeId") Long beforeId);
    int insert(Map<String,Object> asset);
    Map<String,Object> select(@Param("id") Long id);
    Map<String,Object> selectByObjectKey(@Param("objectKey") String objectKey);
    int insertApprovedImage(Map<String,Object> asset);
    int insertApprovedSystemImage(Map<String,Object> asset);
    Map<String,Object> selectForUpdate(@Param("id") Long id);
    int bindAuditTask(@Param("id") Long id,@Param("version") Integer version,@Param("taskId") Long taskId);
    int decide(@Param("id") Long id,@Param("version") Integer version,@Param("taskId") Long taskId,@Param("state") String state,@Param("reason") String reason);
    int machineDecide(@Param("id") Long id,@Param("version") Integer version,@Param("state") String state,@Param("reason") String reason,@Param("risky") boolean risky);
    java.util.List<Long> selectIdsByMediaHash(@Param("mediaHash") String mediaHash);
    int retry(@Param("id") Long id,@Param("memberId") Long memberId,@Param("version") Integer version);

    int updateProvenance(Map<String,Object> asset);

    /** 注销:本人在 App 里上传过的全部 OSS 对象键。 */
    java.util.List<String> selectUploadedKeys(@Param("memberId") Long memberId);
    java.util.List<String> selectObjectKeysByIds(@Param("ids") java.util.Collection<Long> ids);
    /** 归属核对:一次读齐一组素材的上传者、对象键与主体类型。 */
    java.util.List<Map<String,Object>> selectOwnersByIds(@Param("ids") java.util.Collection<Long> ids);
    /** 删文件前封口:审核态不再是 APPROVED,别人就不能再把它挂到自己的内容上。 */
    int sealForErasure(@Param("id") Long id,@Param("memberId") Long memberId);
    /** 登记表上线前的上传没有行:补一行占位,同样挡住新引用。 */
    int insertSealed(@Param("memberId") Long memberId,@Param("objectKey") String objectKey,@Param("mediaType") String mediaType);
    int unseal(@Param("id") Long id,@Param("memberId") Long memberId,@Param("state") String state);
    int deleteSealed(@Param("id") Long id,@Param("memberId") Long memberId);
    /** 文件已删:行留给审核记录引用,会员号、对象键与来源声明抹掉。 */
    int anonymizeErased(@Param("id") Long id,@Param("memberId") Long memberId);
}
