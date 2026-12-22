package com.chengyinhub.business.service.support;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** 本队短句:平台六句。客户端只传编号,正文一律由服务端取。本期没有自定义短句。 */
public final class TeamPhrases {

    private static final Map<String, String> ALL;

    static {
        Map<String, String> all = new LinkedHashMap<>();
        all.put("compare-clues", "我们先对照两条线索。");
        all.put("check-order", "请帮我确认一下先后顺序。");
        all.put("need-hint", "这一步我需要一点提示。");
        all.put("wait-for-me", "等我一下，我还在找线索。");
        all.put("my-turn", "这次由我来试，你帮我核对。");
        all.put("ready-next", "我准备好了，继续下一站吧！");
        ALL = Collections.unmodifiableMap(all);
    }

    private TeamPhrases() {}

    public static Map<String, String> all() {
        return ALL;
    }

    /** 未知编号返回 null。 */
    public static String text(String id) {
        return id == null ? null : ALL.get(id);
    }
}
