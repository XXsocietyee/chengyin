package com.chengyinhub.business.dicerun.race;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.List;

/**
 * 《最后一件失物》的几种配法,路线都一样:
 * 1 →(LONG)2 → 3,1 →(SHORT)3,3 → 4 → 5 → 6 → 7 → 8 →(LEFT)9 终点 /(RIGHT)10 终点。
 * 站号和站的编号反着来,认错站号马上看得出来。
 */
final class RaceTheme {
    static final int STOPS = 10;
    /** 每一站的题型,第 0 个空着。story 是剧情选择,other 是没有题。 */
    static final String[] KIND = {"", "choice", "match", "sorting", "order", "spell", "story", "other", "match", "choice", "choice"};
    static final JsonNode MATCH = RaceWorld.read(j("[['a','1'],['b','2'],['c','3']]"));
    static final JsonNode SORTING = RaceWorld.read(j("{'cats':['x','y'],'placement':{'i1':'x','i2':'y','i3':'x','i4':'y'}}"));
    static final JsonNode ORDER = RaceWorld.read(j("['o1','o2','o3']"));
    static final String SPELL = "等她来";
    private static final String MATCH_KIT = "{'enabled':true,'prompt':'谁的东西','left':[{'id':'a','label':'伞'},{'id':'b','label':'船票'},{'id':'c','label':'帽子'}],"
            + "'right':[{'id':'1','label':'雨天'},{'id':'2','label':'码头'},{'id':'3','label':'风口'}],'pairs':[['a','1'],['b','2'],['c','3']]}";
    private static final String QA_KIT = "{'enabled':true,'mode':'PICK','title':'谁来领过？','options':[{'id':'a','label':'没人','correct':true},{'id':'b','label':'她','correct':false}]}";
    private static final String STORY_KIT = "{'enabled':true,'startStepId':'s1','steps':[{'id':'s1','title':'纸条','body':'墨点盖住了。','terminal':false,'options':["
            + "{'id':'a','label':'写上名字','nextStepId':'s2'},{'id':'b','label':'蹲下来问','nextStepId':'s2'}]},"
            + "{'id':'s2','title':'等着','body':'看了三遍。','terminal':false,'options':[{'id':'c','label':'等它看完','nextStepId':'s3'}]},"
            + "{'id':'s3','title':'坐好','body':'坐得端端正正。','terminal':true,'options':[]}]}";
    static final String SIDE_STORY = "{'title':'规矩','lines':['纸条'],'gift':'添了一行','question':{'kind':'story','kit':'branch','config':" + STORY_KIT + "}}";
    static final String SIDE_CHOICE = "{'title':'规矩','lines':['纸条'],'question':{'kind':'choice','kit':'qa','config':" + QA_KIT + "}}";
    static final String SIDE_MATCH = "{'title':'规矩','lines':['纸条'],'question':{'kind':'match','kit':'match','config':" + MATCH_KIT + "}}";

    /** 支线是剧情选择,什么都有。 */
    static final RaceTheme STORY = new RaceTheme(10, "剧情支线", "{'afterStop':2,'clue':'半张船票','side':" + SIDE_STORY + "}");
    static final RaceTheme CHOICE = new RaceTheme(11, "选择支线", "{'afterStop':3,'clue':'半张船票','safeStops':[2],'side':" + SIDE_CHOICE + "}");
    static final RaceTheme LINES = new RaceTheme(12, "连线支线", "{'afterStop':3,'startNeed':8,'midNeed':10,'endNeed':18,'heal':{'hp':4,'sta':5,'hits':2},'side':" + SIDE_MATCH + "}");
    static final RaceTheme CLUE = new RaceTheme(13, "只有线索", "{'afterStop':4,'startNeed':16,'midNeed':14,'clue':'半张船票','luckStops':[1,3],'staStops':[2,4,6]}");
    static final RaceTheme PLAIN = new RaceTheme(14, "只有开局和结尾", "{'afterStop':3,'endNeed':26,'itemStops':[1,3,5]}");
    static final RaceTheme READ = new RaceTheme(15, "支线没有题", "{'afterStop':1,'clue':'半张船票','side':{'title':'规矩','lines':['纸条']}}");
    /** 加值、念头、封顶、优劣势、掷完打标签;支线两步的选项都带效果。站 1~10 的节点是 100~10。 */
    static final RaceTheme ODDS = new RaceTheme(16, "加值和优劣势", "{'afterStop':2,'midNeed':15,'endNeed':20,'clue':'半张船票','bonusCap':6,'thoughtBonus':2,"
            + "'mods':[{'label':'收着那封信','value':2,'when':{'op':'HAS_TAG','value':'tag.kept_letter'}},{'label':'店主不信你','value':-1,'at':['mid'],'when':{'op':'NOT','condition':{'op':'GTE','var':'relation.keeper','value':1}}}],"
            + "'advantageIf':{'mid':[{'op':'NODE_COMPLETED','nodeId':80,'label':'登记簿翻过了'}],'end':[{'op':'HAS_TAG','value':'tag.lost_item_found'}]},"
            + "'disadvantageIf':{'mid':[{'op':'NODE_COMPLETED','nodeId':60,'label':'天黑了'}],'end':[{'op':'HAS_TAG','value':'tag.lost_item_missed','label':'没找着'}]},"
            + "'outcomeTags':{'mid':{'ok':'tag.lost_item_found','no':'tag.lost_item_missed'},'end':{'ok':'tag.light_kept','no':'tag.light_out'}},'side':"
            + SIDE_STORY.replace("'label':'写上名字',", "'label':'写上名字','effects':[{'op':'ADD_TAG','value':'tag.kept_letter'}],")
                    .replace("'label':'等它看完',", "'label':'等它看完','effects':[{'op':'INC','var':'relation.keeper','value':1}],") + "}");
    /** 路上掷过就想通的念头:标签和想通在同一笔里。 */
    static final String THOUGHTS = "[{'key':'umbrella','name':'没人领的伞','when':[{'op':'HAS_TAG','value':'tag.lost_item_found'}],'doneWhen':[{'op':'HAS_TAG','value':'tag.lost_item_found'}]}]";
    /** 宠物模式:多数站路上有零件,第 2、7、8 站没有,第 6 站安静。 */
    static final RaceTheme DIG = new RaceTheme(17, "挖零件", "{'afterStop':3,'clue':'半张船票','quietStops':[6],'petStops':{"
            + "'1':{'thing':'mailbox','part':'stamp','play':'strike'},'3':{'thing':'gramo','part':'crank','play':'turn'},'4':{'thing':'clock','part':'hand','play':'strike'},"
            + "'5':{'word':'剪刀','part':'coin'},'6':{'thing':'rail','part':'rope'},'7':{'thing':'gate','play':'hop'},'9':{'thing':'gate','part':'key'},'10':{'thing':'tree','part':'leaf','play':'hop'}}}");
    static final List<RaceTheme> ALL = List.of(STORY, CHOICE, LINES, CLUE, PLAIN, READ, ODDS, DIG);

    final long id;
    final String name;
    final ObjectNode config;

    private RaceTheme(long id, String name, String config) {
        this.id = id;
        this.name = name;
        this.config = ((ObjectNode) RaceWorld.read(j(config))).put("enabled", true);
        this.config.putArray("win").add("灯留着。");
        this.config.putArray("lose").add("灯灭了。");
    }

    /** 主题的念头清单,没有是 null。 */
    JsonNode thoughts() { return this == ODDS ? RaceWorld.read(j(THOUGHTS)) : null; }

    String sideKind() { return config.path("side").path("question").path("kind").asText(""); }

    static long node(int stop) { return 110L - stop * 10L; }

    /** 从这一站照这个结果走,下一站是哪;0 是走完了。 */
    static int next(int stop, String outcome) {
        switch (stop) {
            case 1: return "LONG".equals(outcome) ? 2 : 3;
            case 8: return "LEFT".equals(outcome) ? 9 : 10;
            case 9: case 10: return 0;
            default: return stop + 1;
        }
    }

    static String[] outcomes(int stop) {
        return stop == 1 ? new String[]{"LONG", "SHORT"} : stop == 8 ? new String[]{"LEFT", "RIGHT"} : new String[]{"COMPLETED"};
    }

    /** 作者给前几站写了两条提示。没人看过(这组测试不走看提示那条接口),所以一直都还有。 */
    static boolean hinted(int stop) { return stop == 1 || stop == 2 || stop == 4 || stop == 6; }

    static String graph() {
        StringBuilder edges = new StringBuilder();
        for (int stop = 1; stop <= 8; stop++) for (String outcome : outcomes(stop)) {
            edges.append(edges.length() == 0 ? "" : ",").append("{'id':'e").append(stop).append(outcome).append("','fromNodeId':").append(node(stop))
                    .append(",'toNodeId':").append(node(next(stop, outcome))).append(",'trigger':{'type':'CHOICE','outcomeCode':'").append(outcome).append("'}}");
        }
        return j("{'schemaVersion':1,'startNodeId':" + node(1) + ",'terminalNodeIds':[" + node(9) + "," + node(10) + "],'edges':[" + edges + "]}");
    }

    static JsonNode nodeConfigs() {
        String[] kits = {"", "'qa':" + QA_KIT, "'match':" + MATCH_KIT,
                "'classify':{'enabled':true,'bins':[{'id':'x','label':'他的'},{'id':'y','label':'她的'}],'items':[{'id':'i1','label':'伞'},{'id':'i2','label':'梳子'},"
                        + "{'id':'i3','label':'烟斗'},{'id':'i4','label':'耳环'}],'answer':{'i1':'x','i2':'y','i3':'x','i4':'y'}}",
                "'sort':{'enabled':true,'items':[{'id':'o1','label':'上车'},{'id':'o2','label':'睡着'},{'id':'o3','label':'下车'}],'answerOrder':['o1','o2','o3']}",
                "'hangman':{'enabled':true,'answer':'" + SPELL + "','inputMode':'pool','pool':['等','她','来','走','别']}",
                "'branch':" + STORY_KIT, "", "'match':" + MATCH_KIT, "'qa':" + QA_KIT, "'qa':" + QA_KIT};
        StringBuilder out = new StringBuilder("{");
        for (int stop = 1; stop <= STOPS; stop++) out.append(stop == 1 ? "" : ",").append("'").append(node(stop)).append("':{").append(kits[stop]).append("}");
        return RaceWorld.read(j(out.append("}").toString()));
    }

    static JsonNode nodeAnswers() {
        ObjectNode out = RaceWorld.JSON.createObjectNode();
        for (int stop = 1; stop <= STOPS; stop++) {
            ObjectNode one = out.putObject(String.valueOf(node(stop)));
            if (hinted(stop)) one.put("hint1", "看伞柄。").put("hint2", "看伞柄里面。");
        }
        return out;
    }

    /** 给 oracle.js 的开头一行:它自己从发布者填的配置里认有没有支线、线索。 */
    ObjectNode forOracle() {
        ObjectNode out = RaceWorld.JSON.createObjectNode().put("stops", STOPS);
        out.set("config", config);
        if (this == ODDS) {
            out.set("thoughts", thoughts());
            for (int stop = 1; stop <= STOPS; stop++) out.withArray("order").add(node(stop));
        }
        ObjectNode answers = out.putObject("answers");
        for (int stop = 1; stop <= STOPS; stop++) answer(answers, String.valueOf(stop), KIND[stop]);
        answer(answers, "0", sideKind());
        for (int stop = 1; stop <= STOPS; stop++) if (hinted(stop)) out.withArray("hinted").add(stop);
        return out;
    }

    private static void answer(ObjectNode to, String stop, String kind) {
        switch (kind) {
            case "match": to.set(stop, MATCH); break;
            case "sorting": to.set(stop, SORTING); break;
            case "order": to.set(stop, ORDER); break;
            case "spell": to.put(stop, SPELL); break;
            default:
        }
    }

    static String j(String quoted) { return quoted.replace('\'', '"'); }
}
