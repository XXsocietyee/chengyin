package com.chengyinhub.business.mapper;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import org.apache.ibatis.annotations.Param;

/**
 * 内容多语言列(i18n)只读批量查询。表名只接受 XML 里写死的白名单,不拼接任何外部输入。
 * 单独成句(不进各表通用列清单),所以列还没落库时只有明确要求英文的请求会降级为中文,其它查询不受影响。
 */
public interface ContentI18nMapper
{
    /** 返回行:{id, i18n}。table 必须是白名单表名之一,否则返回空。 */
    List<Map<String, Object>> selectI18nByIds(@Param("table") String table, @Param("ids") Collection<Long> ids);

    /** 徽章按 badge_code 取:{code, i18n, name_en}。 */
    List<Map<String, Object>> selectBadgeI18nByCodes(@Param("codes") Collection<String> codes);
}
