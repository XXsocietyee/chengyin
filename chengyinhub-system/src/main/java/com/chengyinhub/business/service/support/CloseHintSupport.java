package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.Set;

/**
 * r17 #12「两处或更少错误」提示(Golden Idol 式):可选配置 {@code closeHint:{within:N}},N 为 1 至 3。
 *
 * <p>只用于 sort / classify / match / hangman 以及多槽指认。答错且错处数 1..N 时在本局状态写
 * {@code closeHint = N}(客户端显示「N 处或更少错误」),否则摘掉。只给数量上限,**不给位置、不给具体错几处**,
 * 也不改判定、次数和奖励。未配置 = 旧行为一字不变。
 */
public final class CloseHintSupport {

    /** 本局状态里的字段名(与各玩法段同级的 kit 状态节点)。 */
    public static final String STATE_FIELD = "closeHint";
    public static final int MIN_WITHIN = 1;
    public static final int MAX_WITHIN = 3;
    private static final Set<String> FIELDS = Set.of("within");

    private CloseHintSupport() {
    }

    /** 保存期形状闸:缺省放行;给了就必须是 {@code {within:1..3}}。 */
    public static void validate(JsonNode closeHint, String where) {
        if (closeHint == null || closeHint.isNull()) {
            return;
        }
        if (!closeHint.isObject()) {
            throw new IllegalArgumentException(where + "的「接近提示」closeHint 格式不正确");
        }
        closeHint.fieldNames().forEachRemaining(name -> {
            if (!FIELDS.contains(name)) {
                throw new IllegalArgumentException(where + "的「接近提示」不支持字段:" + name);
            }
        });
        JsonNode within = closeHint.get("within");
        if (within == null || !within.isIntegralNumber() || !within.canConvertToInt()
                || within.asInt() < MIN_WITHIN || within.asInt() > MAX_WITHIN) {
            throw new IllegalArgumentException(where + "的「接近提示」within 须为 " + MIN_WITHIN + " 至 " + MAX_WITHIN + " 的整数");
        }
    }

    /** 配置的阈值;未配置 / 非法 = 0(不提示)。 */
    public static int within(JsonNode closeHint) {
        if (closeHint == null || !closeHint.isObject()) return 0;
        JsonNode within = closeHint.get("within");
        if (within == null || !within.isIntegralNumber()) return 0;
        int value = within.asInt();
        return value < MIN_WITHIN || value > MAX_WITHIN ? 0 : value;
    }

    /**
     * 按本次判定写 / 摘提示。
     *
     * @param closeHint  玩法段的 closeHint 配置(可为 null)
     * @param kitState   本局该玩法的状态节点
     * @param wrongCount 本次错处数;答对传 0;算不出(如整词长度不符)传负数
     */
    public static void apply(JsonNode closeHint, ObjectNode kitState, int wrongCount) {
        if (kitState == null) return;
        int within = within(closeHint);
        if (within > 0 && wrongCount > 0 && wrongCount <= within) kitState.put(STATE_FIELD, within);
        else kitState.remove(STATE_FIELD);
    }
}
