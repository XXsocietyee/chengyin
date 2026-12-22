package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.mapper.monopoly.MonopolyBattleMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.util.function.IntUnaryOperator;

/**
 * 服务端随机数:所有掷骰与抽卡都在这里产生并落 monopoly_dice_roll(审计)。客户端只拿结果。
 */
@Service
public class MonopolyDiceService
{
    private static final SecureRandom RANDOM = new SecureRandom();

    @Autowired
    private MonopolyBattleMapper battleMapper;

    @Autowired
    private MonopolyClock clock;

    /** 测试可替换:入参 sides,返回 1..sides。 */
    private volatile IntUnaryOperator source = sides -> RANDOM.nextInt(sides) + 1;

    /** 掷一次并记录;返回 1..sides 的原始点数(不含修正)。 */
    public int roll(String purpose, Long refId, Long memberId, int sides, int modifier)
    {
        int value = draw(sides);
        record(purpose, refId, memberId, sides, value, modifier);
        return value;
    }

    /** 只取随机数;调用方必须在同一事务内随后 {@link #record} (用于先建行、后知道 refId 的场景)。 */
    public int draw(int sides)
    {
        if (sides < 1) throw new IllegalArgumentException("sides");
        int value = source.applyAsInt(sides);
        if (value < 1 || value > sides) throw new IllegalStateException("dice out of range: " + value);
        return value;
    }

    public void record(String purpose, Long refId, Long memberId, int sides, int value, int modifier)
    {
        battleMapper.insertRoll(purpose, refId, memberId, sides, value, modifier, clock.now());
    }

    /** 仅测试使用。 */
    public void setSource(IntUnaryOperator source)
    {
        this.source = source;
    }
}
