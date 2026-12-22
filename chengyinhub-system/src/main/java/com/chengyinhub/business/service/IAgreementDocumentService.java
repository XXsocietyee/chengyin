package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.AgreementDocument;
import java.util.Map;

public interface IAgreementDocumentService {
    AgreementDocument getActive(String docType);

    Map<String, String> activeVersions();

    /** 指定类型+版本的文档(不限状态);不存在为 null。 */
    AgreementDocument byTypeAndVersion(String docType, String version);

    /** 该类型是否有任何版本的文档。 */
    boolean hasType(String docType);
}
