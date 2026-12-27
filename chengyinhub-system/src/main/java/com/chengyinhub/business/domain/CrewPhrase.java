package com.chengyinhub.business.domain;

import java.util.Locale;

/**
 * 一起玩的队伍里一键发送的四句固定话。文本只写在这里,请求里改不了,也没有表。
 * 落库存中文;extra_json 只带 {"phraseId":"..."},客户端据此换成用户的语言。
 * 顺序就是 GET /api/play/crew/phrases 的顺序。
 */
public enum CrewPhrase {
    READY("准备好了", "I'm ready"),
    WAIT("等我一下", "Wait for me"),
    ARRIVED("我到了", "I'm here"),
    HELP("需要帮忙", "I need help");

    private final String zh;
    private final String en;

    CrewPhrase(String zh, String en) {
        this.zh = zh;
        this.en = en;
    }

    public String zh() { return zh; }

    public String en() { return en; }

    /** 写进 im_message.extra_json 的标记;固定拼接,保证同一句话的请求摘要稳定。 */
    public String marker() { return "{\"phraseId\":\"" + name() + "\"}"; }

    /** 只认四个 id(大小写不敏感,去掉两端空白);其余一律 null。 */
    public static CrewPhrase of(String id) {
        if (id == null) return null;
        String key = id.trim().toUpperCase(Locale.ROOT);
        for (CrewPhrase phrase : values()) {
            if (phrase.name().equals(key)) return phrase;
        }
        return null;
    }
}
