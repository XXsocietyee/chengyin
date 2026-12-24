package com.chengyinhub.business.service.ai;

import java.text.Normalizer;
import java.util.regex.Pattern;

/** 宠物不聊的几样:剧情、答案、走法、骰子、商家。玩家问到就不叫模型;模型自己说到也不要。 */
public final class PetTopics
{
    private static final Pattern STORY = Pattern.compile("剧情|剧透|故事|结局|大结局|后来(怎|呢|发生)|接下来(会|怎|发生|是|要)|凶手|真相|幕后|下一章|谁(干|偷|杀|拿走)");
    private static final Pattern ANSWER = Pattern.compile("答案|正确|谜底|谜题|解谜|提示|密码|暗号|线索|选(哪|什么|第|[a-d])|第.{0,3}题|[这那]道?题|"
            + "怎么(解|答)|过关|通关|攻略|破解|(answer|hint|password)");
    private static final Pattern WAY = Pattern.compile("怎么(走|去|到)|(往|去|走)哪|哪边|哪条|哪个方向|下一(站|关|个地方|个点)|目的地|终点|"
            + "地址|地图|导航|路线|多远|几米|(左|右)(转|拐|边走)|(往|向|朝)(左|右|东|南|西|北|前走|前面走)|[这那]里?是哪|(入口|出口|东西|宝藏|钥匙).{0,3}在哪");
    private static final Pattern DICE = Pattern.compile("骰|色子|掷|点数|幸运|检定|d20|20点|二十点|大成功|必胜|作弊|外挂|概率|几率|怎么.{0,4}赢|(能|才|会)赢");
    private static final Pattern SHOP = Pattern.compile("商家|商店|店铺|[这那哪]家|小店|门店|饭店|书店|的店|家店|餐厅|饭馆|咖啡|奶茶|(哪|附近|有什么).{0,6}好吃|推荐|优惠|打折|多少钱|价格|券|外卖|[哪去]里?买|附近有|去哪.{0,3}吃|人均");

    private PetTopics() { }

    /** 问到哪一样了;没有是 null。空格和标点夹在中间也认。 */
    public static String of(String text)
    {
        String plain = Normalizer.normalize(text == null ? "" : text, Normalizer.Form.NFKC)
                .toLowerCase(java.util.Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", "");
        if (STORY.matcher(plain).find()) return "story";
        if (ANSWER.matcher(plain).find()) return "answer";
        if (WAY.matcher(plain).find()) return "way";
        if (DICE.matcher(plain).find()) return "dice";
        if (SHOP.matcher(plain).find()) return "shop";
        return null;
    }
}
