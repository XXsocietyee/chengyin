package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.AgreementDocument;
import java.util.List;

public interface AgreementDocumentMapper {
    AgreementDocument selectActiveByType(String docType);

    List<AgreementDocument> selectActiveDocuments();

    /** 指定类型+版本的文档(不限状态);routes-v11 usage-records 用来回看用户当时同意的原文。 */
    AgreementDocument selectByTypeAndVersion(@org.apache.ibatis.annotations.Param("docType") String docType,
                                             @org.apache.ibatis.annotations.Param("version") String version);

    int countByType(@org.apache.ibatis.annotations.Param("docType") String docType);
}
