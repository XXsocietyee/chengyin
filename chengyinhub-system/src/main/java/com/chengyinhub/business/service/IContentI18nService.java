package com.chengyinhub.business.service;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * 内容多语言：按请求明确要求的语言，把 cms_* 表 i18n 列里的译文覆盖到返回给玩家的对象上。
 *
 * <p>lang 为 null（请求没明确要求语言）时所有方法都是空操作 —— 小程序默认路径逐字不变。
 * 只改本次响应里的对象，不写库；判题 / 标识字段永不覆盖（见 ContentI18nResolver）。</p>
 */
public interface IContentI18nService
{
    /** 遍历响应对象图（Map / 集合 / com.chengyinhub 下的 bean），对已登记的内容类型批量覆盖译文并标 contentLang。 */
    void localizeGraph(Object root, String lang);

    /** 对给定对象（可为集合）覆盖译文；用于响应由 Map 拼装、对象图里没有实体的接口（如 /api/play/nodes）。 */
    void localize(String lang, Object... beans);

    /** 冻结快照里的 JSON（如章节 blocks、模板 advanced_config_json）按原行 id 覆盖译文；没有译文原样返回。 */
    JsonNode localizeJson(String lang, String table, Long id, String column, JsonNode json);

    /** 同上，JSON 文本形态。 */
    String localizeJsonText(String lang, String table, Long id, String column, String json);

    /** 某行在该语言下是否有译文（用于给 Map 形态的响应标 contentLang）；lang 为 null 返回 null。 */
    String contentLang(String lang, String table, Long id);
}
