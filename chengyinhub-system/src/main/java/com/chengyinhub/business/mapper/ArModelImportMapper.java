package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.ArModelImport;
import com.chengyinhub.business.domain.ArModelVariant;
import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface ArModelImportMapper {
    int insertImport(ArModelImport row);
    ArModelImport selectImportById(Long id);
    ArModelImport selectImportByRequest(@Param("ownerMemberId") Long ownerMemberId, @Param("requestId") String requestId);
    List<ArModelImport> selectImportsByOwner(@Param("ownerMemberId") Long ownerMemberId,
                                             @Param("beforeId") Long beforeId, @Param("limit") int limit);
    int insertVariant(ArModelVariant row);
    List<ArModelVariant> selectVariantsByImport(Long importId);
    /** 待转换的版本(按 id 升序),只取未超过重试次数的。 */
    List<ArModelVariant> selectPendingVariants(@Param("maxAttempts") int maxAttempts, @Param("limit") int limit);
    ArModelVariant selectVariantForUpdate(Long id);
    /** 只在 status=expected 时更新(条件置位，重复执行命中 0 行)。 */
    int updateVariantResult(@Param("row") ArModelVariant row, @Param("expected") String expected);
    int bumpVariantAttempt(@Param("id") Long id, @Param("reason") String reason);
}
