#!/usr/bin/env python3
"""Generate sql/draft_20261210_official_option_trim.sql (draft, never executed here).

Source of truth for the old text: docs/handoff/official-20-topics-snapshot.json
(each node's quiz = adv.qa of cms_member_template id = node.tplId).
Run: python3 -I scripts/themes/build-official-option-trim-20261210.py [--table]
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SNAPSHOT = ROOT / "docs/handoff/official-20-topics-snapshot.json"
OUT = ROOT / "sql/draft_20261210_official_option_trim.sql"
TAG = "content_option_trim_20261210"

# tplId -> {option id: (new label, new fb or None = keep)}
LABELS = {
    "9913041": {"opt_1": ("明洪武二十七年，为抗倭海防而筑", None)},
    "9913441": {
        "opt_1": ("收回租界后，改用中国城市名命名", None),
        "opt_2": ("居民抓阄，谁中签就用谁老家县名", None),
        "opt_3": ("按民国天津相声茶馆的堂号排下来", None),
    },
    "9913444": {"opt_1": ("其实有六条东西向主干道",
        "答对了。马场道、睦南道、大理道、常德道、重庆道、成都道，一共六条。因为「五大道」叫起来顺口，大家就把这六条平行的东西向主干道统称五大道，连带着二十多条纵横小街，构成了著名的洋楼区。")},
    "9913446": {"opt_1": ("绿豆面摊饼加蛋，夹果子或果篦儿",
        "答对了。地道天津煎饼果子讲究纯绿豆面现磨摊皮，撒葱花，配果子（油条）或脆香的果篦儿，抹甜面酱和腐乳，连鸡蛋都能自己带，绝不搞花里胡哨的乱加料。")},
    "9913447": {
        "opt_1": ("上千幢风格各异的近代小洋楼",
            "答对了。这里汇聚了英式、意式、法式、德式、西班牙式等上千幢近代小洋楼，不少近代实业家、外交官与学者曾在此居住。20世纪上半叶，大批中外建筑师在五大道留下了风格各异的花园洋房，成为中国保存最完整的近代洋楼建筑群之一。"),
        "opt_3": ("1990年代为拍民国剧新建的影视城", None),
        "opt_4": ("每栋小楼一模一样，连门窗尺寸都相同", None),
    },
    "9913448": {
        "opt_1": ("兼顾采光通风，又让庭院融入街景",
            "答对了。低墙透绿兼顾采光通风，又展示庭院建筑之美，让小洋楼与街道树影融为一体：院内阳光充足，整条常德道像一座流动的露天花园，走起来格外舒心。"),
        "opt_2": ("砖头紧缺，修到一半只好拿铁丝凑合", None),
    },
    "9913541": {"opt_1": ("英语教材《华英初阶》《华英进阶》",
        "答对了。老周哈哈一笑：「没想到吧，一百二十多年前的上海人就在疯狂卷学英语。夏瑞芳找人给印度英文读本加上中文注解，做成中英对照的入门教材，一上市就卖疯了。」")},
    "9913543": {"opt_1": ("数百家书局、出版社与文具店扎堆",
        "答对了。商务印书馆、中华书局、世界书局都在这里扎堆。最盛时福州路两侧挤了三百多家书店与文化铺子，买教科书、逛旧书摊、挑笔墨纸砚全在这条街一站搞定，至今还保留着外文书店、上海书城和古籍书店。")},
    "9913544": {
        "opt_1": ("稿件付印前被抽撤或删去，版面留白", None),
        "opt_3": ("头版正中挖个圆洞，方便挂墙当挂历", None),
    },
    "9913546": {"opt_1": ("事变前已转存租界金城银行保险库", None)},
    "9913547": {
        "opt_1": ("左右镜像反写的凸字，要练认反字", None),
        "opt_4": ("每块刻四个字，用哪个就敲掉另外三个", None),
    },
    "9913844": {"opt_1": ("谐音“看桥下的孔”：三孔桥洞", None)},
    # 抢稿 1：只有 opt_3 超长；四个选项统一去掉英文旧名（否则唯一缺英文的那项显得突兀），英文名移进各自 fb。
    "9914141": {
        "opt_1": ("窦乐安路", "准确。窦乐安路（Darroch Road）1911 年以英国传教士窦乐安命名，1943 年方改称多伦路。鲁迅日记里频繁出现的正是“窦乐安路”。"),
        "opt_2": ("霞飞路", "霞飞路（Avenue Joffre）是今淮海中路的旧称，位于法租界，并非虹口多伦路。"),
        "opt_3": ("静安寺路", "静安寺路（Bubbling Well Road）是今南京西路的旧称。"),
        "opt_4": ("福煦路", "福煦路（Avenue Foch）是今延安中路的旧称。"),
    },
    "9914143": {"opt_1": ("稿件临印前被扣发或抽撤，版面留白", None)},
    "9914441": {
        "opt_1": ("串起复旦、财大等高校与创智天地",
            "答对了。大学路依托创智天地规划，把复旦大学、上海财经大学等周边高校与开放式街区连成一片，主打大学校区与公共社区融合，成了杨浦最有名的青春聚会街。"),
        "opt_2": ("只许凭学生证刷卡进，毕业自动拉黑", None),
        "opt_3": ("早年开过全上海首家大学教材批发市场", None),
    },
    "9914443": {
        "opt_1": ("低层商铺加二楼露台，营造小镇街景",
            "答对了。低层沿街商铺、二楼复式露台加上宽敞的外摆步行空间，营造出欧洲小镇式街景。建筑尺度亲人、允许沿街外摆和二楼露台互动，让大学路既能散步又能随时坐下聊一晚，也是它长红十多年的秘诀。"),
        "opt_3": ("两侧全是五十层以上写字楼，天桥相连", None),
    },
    "9914545": {"opt_1": ("清代苏州河上挡潮蓄水的石闸", None)},
    "9914546": {
        "opt_1": ("给两个爱面子的老友递台阶，说开误会",
            "答对了。嘴上说着替你扎台型，其实顾舟是看穿了你和陈谨都在等一个体面的开场白，宁可自己背个「越界冒牌货」的锅，也要把局攒起来，让你们把两年前的误会当面说开。"),
        "opt_2": ("想蹭陈谨一顿下午茶，顺便发朋友圈", None),
    },
    "9914643": {"opt_1": ("条石门框把木门“箍”住（石箍门）",
        "答对了！最初用花岗岩条石做门框，把乌漆厚木门“箍”在里面，上海话叫“石箍门”，后来雅化写成“石库门”，一下子传遍全国。")},
    "9914843": {"opt_1": ("海藻熬成的石花膏，配多样小料",
        "答对了。清凉爽滑的石花膏刨成细条，加上Q弹的阿达子、仙草、绿豆、薏米、西瓜、蜂蜜冰水，一碗下肚，集美夏天的暑气瞬间散了一半。")},
    "9914844": {
        "opt_1": ("陈嘉庚倾资兴学，各级学校与村落一体",
            "答对了。陈嘉庚先生自1913年起倾资兴学，幼儿园、中小学至大学、师范、航海等多级学校与村落融为一体，「村即是校，校即是村」，嘉庚先生倾家兴学的胸怀让这座半岛成了闻名海内外的百年学村。"),
        "opt_4": ("每位毕业生都要在村里种一棵龙眼树", None),
    },
    "9914845": {"opt_1": ("筑堤围海引水成池，供端午赛龙舟",
        "答对了。嘉庚先生在海滩筑堤围垦，将海水引入内池，围出面积广阔的龙舟池，专供端午赛龙舟与师生休憩。池畔建起七座精致的歇山顶中式亭台，每年端午锣鼓喧天，平日则是看日落散步的绝佳去处。")},
    "9914847": {"opt_1": ("「南风之薰兮，可以解吾民之愠兮」", None)},
    "9915152": {"opt_1": ("电池贴身放内层保温袋，外层保持干燥", None)},
    "9915142": {"opt_1": ("02:40仍正常，广播却称02:30冻裂",
        "一针见血。巡检员 02:40 仍上报外区正常，广播却谎称 02:30 就已冻裂关阀。为了掩盖 02:55 主动启动的抽热协议，主控室伪造了一个更早的“02:30 冻裂关阀”借口。")},
    "9915144": {"opt_1": ("旁路阀门未锁死，仍可手动分流救外区", None)},
    "9915154": {"opt_4": ("先切断全区电力，让水泵原地结冰",
        "零下 28°C 的极寒下，停泵滞流会迅速冻堵整条热网。")},
    "9915157": {"opt_1": ("升起隔门，内外区居民共列一张保障表", None)},
    "9915158": {"opt_1": ("防止热网爆管，并留电上传档案", None)},
}

# 密信 第 8 站：6 → 4 个选项。保留正确项 r07 + 每项恰好违反一条不同铁律的 r02(①) r05(③) r09(④)；
# 去掉 r01（同时违反②④，最弱）与 r03（②，密页表格仍保留整张六行，提示阶梯仍可用）。
REMOVE = {"9913128": ["r03", "r01"]}  # 降序下标删除

# 抢稿 第 2 站：65 字题干 → 保留线索（鲁迅讲话标题）。
TITLES = {"9914142": "1930 年在窦乐安路成立、鲁迅发表《对于左翼作家联盟的意见》的组织是？"}


def q(s):
    return "'" + s.replace("\\", "\\\\").replace("'", "''") + "'"


def load_nodes():
    data = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    nodes = {}
    for t in data:
        for n in t["nodes"]:
            nodes[n["tplId"]] = (t, n)
    return data, nodes


def build():
    _, nodes = load_nodes()
    order = [tid for t, n in sorted(nodes.values(), key=lambda x: (x[0]["id"], x[1]["tplId"]))
             for tid in [n["tplId"]] if tid in LABELS or tid in REMOVE or tid in TITLES]
    out, rows = [], []
    for tid in order:
        topic, node = nodes[tid]
        qa = node["adv"]["qa"]
        opts = qa["options"]
        idx = {o["id"]: i for i, o in enumerate(opts)}
        sets, guards = [], []
        stop = node["name"]
        if tid in TITLES:
            guards.append(("$.qa.title", qa["title"]))
            sets.append(("$.qa.title", TITLES[tid]))
            rows.append((topic["name"], stop, "（题干）" + qa["title"], TITLES[tid]))
        for oid, (label, fb) in LABELS.get(tid, {}).items():
            i = idx[oid]
            guards.append((f"$.qa.options[{i}].id", oid))
            guards.append((f"$.qa.options[{i}].label", opts[i]["label"]))
            sets.append((f"$.qa.options[{i}].label", label))
            if fb is not None:
                sets.append((f"$.qa.options[{i}].fb", fb))
            rows.append((topic["name"], stop, opts[i]["label"], label))
        expr = "advanced_config_json"
        if sets:
            expr = "JSON_SET(advanced_config_json,\n         " + ",\n         ".join(
                f"{q(p)}, {q(v)}" for p, v in sets) + ")"
        if tid in REMOVE:
            paths = []
            for oid in sorted(REMOVE[tid], key=lambda o: -idx[o]):
                i = idx[oid]
                guards.append((f"$.qa.options[{i}].id", oid))
                guards.append((f"$.qa.options[{i}].label", opts[i]["label"]))
                paths.append(f"$.qa.options[{i}]")
                rows.append((topic["name"], stop, opts[i]["label"], "（删去）"))
            expr = f"JSON_REMOVE({expr}, " + ", ".join(q(p) for p in paths) + ")"
        g = "\n       AND ".join(
            f"JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, {q(p)})) = {q(v)}" for p, v in guards)
        if tid in REMOVE:
            g += f"\n       AND JSON_LENGTH(t.advanced_config_json, '$.qa.options') = {len(opts)}"
        out.append(f"-- {topic['name']}（{topic['id']}） · {stop}")
        out.append(f"UPDATE cms_member_template t\n   SET t.advanced_config_json = {expr.replace('advanced_config_json', 't.advanced_config_json', 1)},\n"
                   f"       t.update_by = '{TAG}', t.update_time = NOW()\n WHERE t.id = {tid}\n"
                   f"   AND EXISTS (SELECT 1 FROM DUAL WHERE {g});\n")
    return order, out, rows


HEADER = """-- runner: requires=transaction
-- ============================================================================
-- 2026-12-10 官方 20 条路线答题选项瘦身（草稿，未执行；由 owner 只读核对后执行）。
-- 生成：python3 -I scripts/themes/build-official-option-trim-20261210.py（勿手改）
-- 依据：docs/handoff/official-20-topics-snapshot.json（与生产一致；题目 = cms_member_template.advanced_config_json -> $.qa）。
-- 规则：每题 ≤4 个选项；选项一行、最多两行（≤22 字，尽量 ≤18）；含义、事实、正确答案不变；题干不泄答案。
--   1. 密信 第 8 站：6 个选项 → 4 个（保留正确项 + 三个最好的干扰项，各自 fb 不变）。
--   2. 所有超过 22 字的 PICK 选项缩短，细节移入该选项 fb。
--   3. 抢稿 第 2 站 65 字题干缩到约 40 字，保留鲁迅讲话标题这一线索（提示阶梯与失败回复依赖它）。
-- 守卫：每条 UPDATE 都按模板 id + 旧文案精确匹配（EXISTS）；已改过或与快照不符 = 0 rows affected，重放幂等。
-- 只改 $.qa 下的 label / fb / title 与密信第 8 站的 options 数组；正确项的 id 与 correct 标记不动。
-- ============================================================================

START TRANSACTION;
"""


def main():
    order, body, rows = build()
    ids = ",".join(order)
    footer = f"""COMMIT;

-- ---------- 执行后只读回读 ----------
-- 期望：{len(order)} 行，update_by = '{TAG}'；options_n ≤ 4；max_label_len ≤ 22；correct_ids 与执行前一致。
SELECT t.id,
       t.update_by,
       JSON_LENGTH(t.advanced_config_json, '$.qa.options') AS options_n,
       (SELECT MAX(CHAR_LENGTH(o.label)) FROM JSON_TABLE(t.advanced_config_json, '$.qa.options[*]'
          COLUMNS (label VARCHAR(255) PATH '$.label')) o) AS max_label_len,
       (SELECT GROUP_CONCAT(o.oid) FROM JSON_TABLE(t.advanced_config_json, '$.qa.options[*]'
          COLUMNS (oid VARCHAR(32) PATH '$.id', ok JSON PATH '$.correct')) o WHERE o.ok = CAST('true' AS JSON)) AS correct_ids,
       CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.title'))) AS title_len
  FROM cms_member_template t
 WHERE t.id IN ({ids})
 ORDER BY t.id;

-- 全部官方路线（20 条）里仍超长的选项，期望 0 行：
SELECT t.id, o.label, CHAR_LENGTH(o.label) AS len
  FROM cms_member_template t
  JOIN cms_topic_node n ON n.template_id = t.id
  JOIN JSON_TABLE(t.advanced_config_json, '$.qa.options[*]' COLUMNS (label VARCHAR(255) PATH '$.label')) o
 WHERE n.topic_id IN (9913001,9913101,9913201,9913301,9913401,9913501,9913601,9913701,9913801,9913901,
                      9914001,9914101,9914201,9914301,9914401,9914501,9914601,9914701,9914801,9915101)
   AND CHAR_LENGTH(o.label) > 22;
"""
    OUT.write_text(HEADER + "\n" + "\n".join(body) + "\n" + footer, encoding="utf-8")
    if "--table" in sys.argv:
        print("| 路线 | 站 | 原选项 | 新选项 |\n|---|---|---|---|")
        for r in rows:
            print("| " + " | ".join(x.replace("|", "\\|") for x in r) + " |")


if __name__ == "__main__":
    main()
