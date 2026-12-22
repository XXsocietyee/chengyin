#!/usr/bin/env python3
"""r17-L19 · c3 内容评审里不归 wave-1 车道、也不改剧情文本的条目 → 守卫式 SQL 草稿。

生成 sql/draft_r17_l19_content.sql。不连库、不执行。

三段(都只改题目 / 提示 / 揭晓 / 判错回复数据与配置,剧情 / 旁白 / 章节 / 过关回复 / 音乐一字不动,D4 D5):
  A. 非选项题站(拍照 / 罗盘 / 分支 / 排序 / 留言)的旧 hint1 / hint2 / answer_reveal 属于另一种玩法 → 由本站 hintLadder 派生
     (L01 只修了 100 道 qa PICK;这些站的旧文案同样经完成卡 / 看提示 / 放弃显示给玩家)。
  B. 具体条目:罗盘方位与章节 / 旧提示打架、史实错写在选项反馈或提示里、判错回复指错位置、排序题关键线索只在提示里……
  C. 答案来源标签 answerSource(onsite 现场观察 / knowledge 知识题 / story 线索推理):114 道判对错的站。

守卫:
  · 改列(hint1 / hint2 / answer_reveal / question_name):MD5(COALESCE(列,'')) 必须等于快照原值;选项题行里 L01 改过的列只认 L01 写入值。
  · 改 JSON:每条路径的当前值必须等于快照原值(JSON_EXTRACT 比对),否则整行不动。
  · 选项题(qa PICK)行额外要求 `$.qa.optionOrder` 已存在 = L01 草稿已执行;L01 按整段 JSON 守卫,先跑本草稿会让 L01 跳过这些行。
  · L02 整段重写的行(L01 不再碰它们):旧玩法的文案修正随旧玩法一起作废,只按 L02 的新题面重新分档写 answerSource,
    守卫 = 题面 / 三列提示逐列等于 L02 写入值。仍需要的史实修正直接写进 L02 草稿(见 L02_OWNED_TAGS 上方说明)。

用法:python3 scripts/content/r17_l19_content.py           # 重新生成
      python3 scripts/content/r17_l19_content.py --check   # 自检 + 与仓库里的生成物比对
"""
import copy
import hashlib
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SNAPSHOT = os.path.join(ROOT, 'docs/handoff/official-20-topics-snapshot.json')
OUT = os.path.join(ROOT, 'sql/draft_r17_l19_content.sql')
L01_PATH = os.path.join(ROOT, 'sql/draft_r17_content_align.sql')
L01_REF = 'origin/feat/r17-L01:sql/draft_r17_content_align.sql'
# 执行顺序 L02 stopgames → L02 weak5 → L01 → L19 → L11(L01 自带「L02 已执行」闸门)。
# L02(#14)整段重写、L01 不碰的模板:本草稿只写 answerSource,且只认 L02 写入后的行(见 L02_OWNED_TAGS)。
L02_FILES = ['sql/draft_20261222_r17_l02_stopgames_reviewed.sql', 'sql/draft_20261222_r17_l02_weak5_onsite.sql']
L02_REF = 'origin/feat/r17-L02'

PREFIX = re.compile(r'^(提示[一二三四]|答案|参考答案)\s*[：:]\s*')


def strip_prefix(s):
    return PREFIX.sub('', (s or '').strip())


def md5(s):
    return hashlib.md5((s or '').encode('utf-8')).hexdigest()


# ---------------------------------------------------------------- A 非选项题站旧提示
# 人工逐站读过(docs/delivery/r17/L19.md 附表):旧 hint1/hint2/answer_reveal 讲的是另一种玩法
# (罗盘度数、写留言、拖滑块、连线、排序、拼字……),和本站 kit 对不上。
STALE_KIT_HINTS = [
    '9913323', '9913325', '9913326', '9913330', '9913331',            # 迟到情书
    '9913422', '9913430',                                              # 震惊体
    '9913522', '9913525',                                              # 铅字(9913522 只有揭晓是空的)
    '9913624', '9913627',                                              # 七封信
    '9913925', '9915136',                                              # 失忆之夜 / 末日寒冬罗盘(170° vs 180°)
    '9914025', '9914028', '9914030', '9914031',                        # 爷爷的画
    '9914127', '9914224',                                              # 抢稿 / 替身
    '9914322', '9914326',                                              # 旧物罢工
    '9914427', '9914527',                                              # 陌生同学 / 冒牌货(P2-20 许诺不存在的留言墙)
    '9914624', '9914625',                                              # 一猫三主
    '9914826',                                                         # 毕业清仓
    '9915121', '9915125', '9915127', '9915128', '9915130', '9915131', '9915135', '9915139',  # 末日寒冬
]


def kit_kind(adv):
    for k in ('photoCheck', 'branch', 'compass', 'note', 'sort', 'match', 'classify', 'qa'):
        if k in adv:
            return k
    return ''


def fallback_reveal(adv):
    kind = kit_kind(adv)
    if kind == 'photoCheck':
        req = (adv['photoCheck'].get('requirement') or '').strip().rstrip('。')
        return '这一站没有标准答案：' + (req + '。' if req else '') + '也可以点击跳过继续。'
    if kind == 'branch':
        return '这一站没有标准答案，按你的心意选择即可。'
    if kind == 'note':
        return '这一站没有标准答案，写下或点选一句提交即可。'
    raise ValueError('no fallback for ' + kind)


def ladder(adv):
    return {h.get('level'): h for h in adv.get('hintLadder') or []}


def derived_kit_hints(node):
    adv = node['adv']
    L = ladder(adv)
    h1 = strip_prefix(L.get(1, {}).get('payload'))
    h2 = strip_prefix(L.get(2, {}).get('payload'))
    rv = strip_prefix(L.get(3, {}).get('payload')) if L.get(3, {}).get('payload') else fallback_reveal(adv)
    assert h1 and h2 and rv, node['id']
    return {'hint1': h1, 'hint2': h2, 'answer_reveal': rv}


# ---------------------------------------------------------------- B 具体条目
# 每条:node, 来源(c3 条目), 说明, cols={列: 新值}, json=[(路径, 旧值, 新值)]。
# 路径写成 Python 访问链;旧值由生成器从快照取并核对(写在这里的 old 只用于人读和二次核对)。

def lad_idx(node, level):
    for i, h in enumerate(node['adv']['hintLadder']):
        if h.get('level') == level:
            return i
    raise KeyError(level)


def opt_idx(node, oid):
    for i, o in enumerate(node['adv']['qa']['options']):
        if o['id'] == oid:
            return i
    raise KeyError(oid)


def item_idx(node, sec, iid):
    for i, o in enumerate(node['adv'][sec]['items']):
        if o['id'] == iid:
            return i
    raise KeyError(iid)


def compass_merge(node_id, src, why, bearing, tol, hint, qname, l1, reveal, fail):
    """罗盘:章节 / 旧提示 / kit 三处方位打架,又没法现场复核 → 取两者中点、放宽容差,让两种说法都能过。"""
    return {'node': node_id, 'src': src, 'why': why,
            'json': lambda n: [
                (['compass', 'bearing'], bearing),
                (['compass', 'tolerance'], tol),
                (['compass', 'hint'], hint),
                (['hintLadder', lad_idx(n, 1), 'payload'], l1),
                (['outcomeRules', 'fail', 'reply'], fail),
            ],
            'cols': lambda n: {'question_name': qname, 'hint1': l1, 'hint2': strip_prefix(n['adv']['hintLadder'][lad_idx(n, 2)]['payload']),
                               'answer_reveal': reveal}}


ITEMS = [
    compass_merge('9913926', 'c3 D-P1-1', '章节 t07 与旧提示说东偏北(约 64°),kit 要东偏南 115°±30;照章节走必失败。'
                  '无法现场复核哪一个对,改为正东 90°±40(50°–130°),两种说法都能过。',
                  90, 40, '端平手机面朝东（沿瞻园路往夫子庙方向，约 90°），保持 2 秒',
                  '请站在大四福巷口安全人行区，端平手机面朝东（约 90°，夫子庙方向）稳住 2 秒。',
                  '沿瞻园路面向夫子庙方向，大致正东（约 90°，50°–130° 都算）。',
                  '面朝东（约 90°，50°–130° 都算）稳住 2 秒即可；罗盘受干扰时可以直接跳过。',
                  '方位还有偏差，沿瞻园路面朝东（约 90°）再微调几度。'),
    compass_merge('9914226', 'c3 D-P1-2', '章节 l6-text / c2-end 与旧提示说西偏北约 283°,kit 要 245°±30(215°–275°,283 不在内)。'
                  '新华路走向待现场复核,改为 264°±35(229°–299°),两种说法都能过。',
                  264, 35, '端平手机面朝西（顺着新华路往 365 弄方向，约 264°），保持 2 秒',
                  '请站在上海影城西侧新华路人行道，端平手机面朝西（约 264°，新华路 365 弄方向）稳住 2 秒。',
                  '顺着新华路往门牌号变大的方向（365 弄、定西路）看，大致朝西（约 264°，229°–299° 都算）。',
                  '面朝西（约 264°，229°–299° 都算）稳住 2 秒即可；罗盘受干扰时可以直接跳过。',
                  '取景视线稍有偏差，顺着新华路朝西（约 264°）再微调一点。'),
    compass_merge('9914128', 'c3 D P2(抢稿 c3b05)', '旧提示写 349°、稳住三秒,kit 要 325°±30;两者取中 337°±30(307°–7°)。'
                  '稳住时长保持 kit 的 2 秒(多稳一秒照样能过)。',
                  337, 30, '端平手机朝北偏西（约 337°），指向多伦路 250 号方向保持 2 秒',
                  '站在 210 号公馆北侧石板街，端平手机朝北偏西（约 337°）多伦路 250 号方向稳住 2 秒。',
                  '顺着多伦路往 250 号白色公馆方向看，北偏西（约 337°，307°–7° 都算）。',
                  '面朝北偏西（约 337°）稳住 2 秒即可前往 250 号；罗盘受干扰时可以直接跳过。',
                  '罗盘角度还有偏差，朝北偏西（约 337°）再微调一点。'),
    {'node': '9913928', 'src': 'c3 P0-5 / D-P0-1', 'why': '正确项反馈称曾国藩在江南贡院应考;他是湖南人,乡试在长沙。',
     'json': lambda n: [(['qa', 'options', opt_idx(n, 'opt_1'), 'fb'],
                         '没错。同治年间扩建后号舍达 20644 间，可同时容纳两万余名考生应试，唐伯虎、郑板桥、吴敬梓等都曾在此应考。')]},
    {'node': '9914029', 'src': 'c3 P0-5 / E-P0-2', 'why': '判错回复、提示一、opt_3 反馈和引语都说吴山因「城隍阁」得名;城隍阁约 2000 年新建,山名来自供奉周新的城隍庙。',
     'json': lambda n: [
         (['qa', 'lead'], '和山上供奉的一位明代清官有关'),
         (['qa', 'options', opt_idx(n, 'opt_3'), 'fb'], '断桥在北边白堤上呢，吴山的俗称和山上供奉明代清官周新的那座庙有关。'),
         (['hintLadder', lad_idx(n, 1), 'payload'], '名字来自山上供奉周新的城隍庙（今天山顶的城隍阁是 2000 年前后新建的）。'),
         (['outcomeRules', 'fail', 'reply'], '山上供着明代清官周新，杭州人奉他为一城的守护神——那种神叫什么？山就跟着叫什么。'),
     ],
     'cols': lambda n: {'hint1': '名字来自山上供奉周新的城隍庙（今天山顶的城隍阁是 2000 年前后新建的）。'}},
    {'node': '9914627', 'src': 'c3 E-P1-5', 'why': '判错回复与提示一说年份在「步高里」三字上方;章节 c3b02 与旧提示一都说在下方、和法文名并排。不写上下,只写「和法文名并排」。',
     'json': lambda n: [
         (['hintLadder', lad_idx(n, 1), 'payload'], '站在步高里牌楼外侧人行道抬头，和“步高里”三个字、法文 CITE BOURGOGNE 写在一起的，就是四位数字的年份。'),
         (['outcomeRules', 'fail', 'reply'], '抬头看步高里牌楼正中，和法文 CITE BOURGOGNE 并排的那四个数字就是答案。'),
     ],
     'cols': lambda n: {'hint1': '站在步高里牌楼外侧人行道抬头，和“步高里”三个字、法文 CITE BOURGOGNE 写在一起的，就是四位数字的年份。'}},
    {'node': '9913329', 'src': 'c3 E P2', 'why': '正确项反馈与提示二把冬季陆路邮路归给大清邮政;它是 1878 年海关试办邮政时开辟的(大清邮政 1896 年才设立)。',
     'json': lambda n: [
         (['qa', 'options', opt_idx(n, 'opt_1'), 'fb'], '对啦！当年海关试办的邮政（后来的大清邮政）专门开辟了“冬期陆路邮路”，海河一封冻，邮差就改骑马或步行接力把信送到镇江、上海，慢却从不断线。'),
         (['hintLadder', lad_idx(n, 2), 'payload'], '海关试办的邮政（后来的大清邮政）在冬季有专门的“冬期陆路邮路”，靠邮差一站站接力。'),
     ],
     'cols': lambda n: {'hint2': '海关试办的邮政（后来的大清邮政）在冬季有专门的“冬期陆路邮路”，靠邮差一站站接力。'}},
    {'node': '9914721', 'src': 'c3 D P2', 'why': '提示二说「片尾那句“妹妹你大胆地往前走”」;这首歌在片中段。',
     'json': lambda n: [(['hintLadder', lad_idx(n, 2), 'payload'], '片中那首“妹妹你大胆地往前走”几乎人人会唱。')],
     'cols': lambda n: {'hint2': '片中那首“妹妹你大胆地往前走”几乎人人会唱。'}},
    {'node': '9914722', 'src': 'c3 D P2', 'why': '正确项反馈说张楚「生于湖南」,与题干「西安籍」矛盾;张楚生于西安。',
     'json': lambda n: [(['qa', 'options', opt_idx(n, 'opt_1'), 'fb'], '答对了。生在西安、长在西安的张楚，在城墙根下写出了中国摇滚最具诗意的一批作品。')]},
    {'node': '9914727', 'src': 'c3 D P2', 'why': '正确项反馈说黑撒「2007 年成立」;常见说法是 2000 年代初(2003)。不写具体年份。',
     'json': lambda n: [(['qa', 'options', opt_idx(n, 'opt_1'), 'fb'], '答对了。2000 年代初在西安组建的黑撒乐队（“黑撒”在陕西话里意为“黑头”，引申为“坏小子”），把陕西方言与摇滚、民谣、说唱自然融合，是西安本土乐迷的共同记忆。')]},
    {'node': '9915137', 'src': 'c3 D P2', 'why': '判错回复让玩家「回想‘地下方舟’章节简介」;章节简介玩家看不到。',
     'json': lambda n: [(['outcomeRules', 'fail', 'reply'], '回读终端屏幕上的方舟预案：它对内外区之间那道隔门是怎么规定的？')]},
    {'node': '9913132', 'src': 'c3 A F8', 'why': '提示一叫玩家站在老市府大楼「西北转角」;本站地址是东北角(江西中路一侧)。',
     'json': lambda n: [(['hintLadder', lad_idx(n, 1), 'payload'], '提示一：站在江西中路老市府大楼东北转角，抬头就能看见东西向那条路的蓝白路牌。')],
     'cols': lambda n: {'hint1': '站在江西中路老市府大楼东北转角，抬头就能看见东西向那条路的蓝白路牌。'}},
    {'node': '9913239', 'src': 'c3 A F20', 'why': '错选项「归去无名」的反馈说「行列数反了」;按先列后行读出来是「名原归物」,不是它,反馈本身是错的。',
     'json': lambda n: [(['qa', 'options', opt_idx(n, 'opt_d'), 'fb'], '这四个字不是按坐标查出来的，别顺着熟语去蒙——先找行、再找列，一格一格重查。')]},
    {'node': '9914129', 'src': 'c3 D P2', 'why': '正确项写周砚是「年轻伙计」;章节里他是「临时抄稿人」。',
     'json': lambda n: [
         (['qa', 'options', opt_idx(n, 'opt_1'), 'label'], '负责递送交接簿的临时抄稿人周砚'),
         (['hintLadder', lad_idx(n, 3), 'payload'], '参考答案：负责递送交接簿的临时抄稿人周砚。'),
     ],
     'cols': lambda n: {'answer_reveal': '负责递送交接簿的临时抄稿人周砚'}},
    {'node': '9914325', 'src': 'c3 E P2', 'why': '正确项「拉毛水泥墙（鹅卵石/水泥拉毛）」:鹅卵石不是拉毛;题干「吸音」存疑。',
     'json': lambda n: [
         (['qa', 'title'], '武夷路沿街老洋房外立面最常见的那种带着细腻凹凸颗粒感、耐脏耐看的传统海派墙面工艺叫什么？'),
         (['qa', 'options', opt_idx(n, 'opt_1'), 'label'], '拉毛水泥墙'),
         (['hintLadder', lad_idx(n, 3), 'payload'], '答案是「拉毛水泥墙」。'),
     ],
     'cols': lambda n: {'question_name': '武夷路沿街老洋房外立面最常见的那种带着细腻凹凸颗粒感、耐脏耐看的传统海派墙面工艺叫什么？',
                        'answer_reveal': '拉毛水泥墙'}},
    {'node': '9914628', 'src': 'c3 E-P1-1', 'why': '题干写「替即将搬家的陆眉」;章节 c2b10 和三个结局里要搬去松江的是小苏(猫是陆眉的)。',
     'cols': lambda n: {'question_name': '替即将搬家的小苏和三位永嘉路街坊，选定一种最舒服的告别安排。'}},
    {'node': '9913028', 'src': 'c3 A F14', 'why': '排序要「将军第落成」排在「父亲接第四路」之前,唯一依据只在提示一,而且「骑石狮看接哨」推不出先后。把这条线索放进题面本身。',
     'json': lambda n: [
         (['sort', 'prompt'], '将这四件大鹏旧事按发生时间从早到晚排列（最早放最上）。家书里写着：你爹是在振威将军第落成之后才接下第四路的。'),
         (['hintLadder', lad_idx(n, 1), 'payload'], '提示一：先比前两件——题面里的家书原话说了，你爹是在将军第落成之后才接的第四路。'),
     ],
     'cols': lambda n: {'hint1': '先比前两件——题面里的家书原话说了，你爹是在将军第落成之后才接的第四路。'}},
    {'node': '9913237', 'src': 'c3 A F20', 'why': '排序项写「荷李活道大馆（1864 年老警署营房落成）」,下一站又说域多利监狱始建于 1841 年、属于大馆。改成「大馆现存最老的警署营房」。',
     'json': lambda n: [(['sort', 'items', item_idx(n, 'sort', 's08_tk'), 'label'], '大馆现存最老的警署营房（1864 年落成）')]},
    {'node': '9913825', 'src': 'c3 A F23', 'why': '旧提示二叫玩家翻第二页找「你几岁第一次走上外白渡桥」,那一页没写岁数。',
     'cols': lambda n: {'hint2': '每段记忆都标了你的岁数，按岁数排，托付沈舟放最后。'}},
]


# ---------------------------------------------------------------- C 答案来源标签
# 判对错的 114 站(qa PICK 100 + sort 5 + match 4 + classify 5)逐题读过:
#   onsite  = 答案要在现场看(匾额、路牌、铭牌、门楼年份、真墙、桥洞……)
#   story   = 答案从本路线给的证据卡 / 口供 / 前几站线索里推(指认、换算、坐标查字、时间线……)
#   其余    = knowledge:常识 / 史料 / 听歌,不在现场也能答(c3 P1「坐在沙发上就能答却没人告诉玩家」)
ONSITE = {'9913022', '9913023', '9913024', '9913027', '9913132', '9913134', '9913137', '9913722', '9913725', '9913824', '9914627'}
STORY = {'9913028', '9913030', '9913138', '9913234', '9913236', '9913239', '9913823', '9913825', '9913828', '9913830',
         '9913922', '9913927', '9913931', '9914124', '9914126', '9914129', '9914526',
         '9915122', '9915124', '9915126', '9915129', '9915132', '9915133', '9915137', '9915138'}
LABEL = {'onsite': '现场观察', 'knowledge': '知识题', 'story': '线索推理'}


def answer_source(node):
    if node['id'] in ONSITE:
        return 'onsite'
    if node['id'] in STORY:
        return 'story'
    return 'knowledge'


# L02 重写的站换了玩法,旧分档不能照搬,这里按 L02 的新题面逐站重读(键 = 模板 id)。
# 本草稿原来在这些行上的 B 段修正,逐条核对过 L02 终稿:
#   9914049 吴山得名、9913349 冬季邮路、9914741 片尾曲、9914742 张楚籍贯、9914747 黑撒成立年、9914345 拉毛墙、
#   9913229 行列反馈、9915157 指向章节简介 —— 错的那句话已不在 L02 的新题里;
#   9913227 「大馆(1864 年营房落成)」、9914647 年份位置 —— L02 仍带着,已直接改在 L02 草稿里。
# None = 新玩法没有对错题面(静听 / 倒计时 / 摇一摇 / 罗盘),不标来源。
L02_OWNED_TAGS = {
    'onsite': ['9913223', '9914647', '9914745', '9915147'],
    'story': ['9913224', '9913226', '9913228', '9913229', '9914345', '9914543', '9914545', '9914546',
              '9914741', '9914742', '9914743', '9914746', '9914747', '9914842', '9914843', '9914844', '9914845', '9914847',
              '9915142', '9915144', '9915153', '9915154', '9915157', '9915158'],
    'knowledge': ['9913227', '9913342', '9913348', '9913349', '9913642', '9913643', '9913645', '9914043', '9914047',
                  '9914049', '9914344', '9914544', '9914642', '9914646'],
    None: ['9914541', '9915150', '9915151', '9915152'],
}
L02_TAG_OF = {t: k for k, v in L02_OWNED_TAGS.items() for t in v}


def judged(node):
    adv = node.get('adv') or {}
    if 'qa' in adv:
        return adv['qa'].get('mode') == 'PICK'
    return any(k in adv for k in ('sort', 'match', 'classify'))


# ---------------------------------------------------------------- SQL 字面量
def sql_str(s):
    return "'" + s.replace('\\', '\\\\').replace("'", "''").replace('\n', '\\n').replace('\r', '\\r') + "'"


def sql_json_val(v):
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, (int, float)):
        return repr(v)
    return sql_str(v)


def json_path(chain):
    out = '$'
    for c in chain:
        out += '[%d]' % c if isinstance(c, int) else '.' + c
    return out


def get_chain(obj, chain):
    for c in chain:
        obj = obj[c]
    return obj


def set_chain(obj, chain, value):
    for c in chain[:-1]:
        obj = obj[c]
    obj[chain[-1]] = value


def guard_expr(path, old):
    if isinstance(old, bool):
        return "JSON_EXTRACT(advanced_config_json, '%s') = %s" % (path, 'true' if old else 'false')
    if isinstance(old, (int, float)):
        return "JSON_EXTRACT(advanced_config_json, '%s') = %s" % (path, repr(old))
    return "JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '%s')) = %s" % (path, sql_str(old))


# ---------------------------------------------------------------- L01 草稿解析(只读,用来核对执行顺序)
def mysql_literals(sql):
    """把 L01 每条 UPDATE 拆成 {id: {列: 值}};值按 MySQL 规则反转义。"""
    rows = {}
    for m in re.finditer(r"^UPDATE cms_member_template SET (.*?)\nWHERE id = (\d+) AND", sql, re.S | re.M):
        body, tid = m.group(1), m.group(2)
        cols, i = {}, 0
        while i < len(body):
            mm = re.match(r"\s*,?\s*(\w+) = ", body[i:])
            if not mm:
                break
            col = mm.group(1)
            i += mm.end()
            if body.startswith('NULL', i):
                cols[col] = None
                i += 4
                continue
            if body.startswith('NOW()', i):
                i += 5
                continue
            assert body[i] == "'", (tid, col, body[i:i + 20])
            i += 1
            buf = []
            while True:
                ch = body[i]
                if ch == '\\':
                    nxt = body[i + 1]
                    buf.append({'n': '\n', 'r': '\r', 't': '\t', '0': '\0'}.get(nxt, nxt))
                    i += 2
                elif ch == "'" and body[i + 1:i + 2] == "'":
                    buf.append("'")
                    i += 2
                elif ch == "'":
                    i += 1
                    break
                else:
                    buf.append(ch)
                    i += 1
            cols[col] = ''.join(buf)
        rows[tid] = cols
    return rows


def load_l01():
    text = None
    if os.path.exists(L01_PATH):
        text = open(L01_PATH, encoding='utf-8').read()
    else:
        try:
            text = subprocess.run(['git', '-C', ROOT, 'show', L01_REF], capture_output=True, text=True, check=True).stdout
        except Exception:
            text = None
    if not text:
        raise SystemExit('找不到 L01 草稿(%s 或 %s):本草稿依赖它的写入值做守卫' % (L01_PATH, L01_REF))
    return mysql_literals(text)


def load_l02():
    rows = {}
    for rel in L02_FILES:
        path = os.path.join(ROOT, rel)
        text = None
        if os.path.exists(path):
            text = open(path, encoding='utf-8').read()
        else:
            try:
                text = subprocess.run(['git', '-C', ROOT, 'show', '%s:%s' % (L02_REF, rel)],
                                      capture_output=True, text=True, check=True).stdout
            except Exception:
                text = None
        if not text:
            raise SystemExit('找不到 L02 草稿(%s 或 %s:%s):本草稿要对它重写的行加「L02 未执行」守卫' % (rel, L02_REF, rel))
        for tid, cols in mysql_literals(text).items():
            assert tid not in rows, ('L02 两份草稿改同一模板', tid)
            rows[tid] = {c: v for c, v in cols.items() if c in ('question_name', 'hint1', 'hint2', 'answer_reveal')}
            assert rows[tid], ('L02 行没有可比对的列', tid)
    return rows


def l02_applied_expr(cols):
    return '(' + ' AND '.join("MD5(COALESCE(%s, '')) = '%s'" % (c, md5(v)) for c, v in sorted(cols.items())) + ')'


# ---------------------------------------------------------------- 生成
def build():
    topics = json.load(open(SNAPSHOT, encoding='utf-8'))
    nodes, route_of = {}, {}
    for t in topics:
        for n in t['nodes']:
            nodes[n['id']] = n
            route_of[n['id']] = t['name']
    l01 = load_l01()
    l02 = load_l02()

    plans = {}   # node id → {'cols': {}, 'json': [(chain, old, new)], 'notes': []}
    owned = {nid for nid, n in nodes.items() if n['tplId'] in l02 and n['tplId'] not in l01}   # L02 重写、L01 不碰

    def plan(nid):
        return plans.setdefault(nid, {'cols': {}, 'json': [], 'notes': []})

    for nid in STALE_KIT_HINTS:
        if nid in owned:
            continue   # L02 已把三列提示写成自己的提示阶梯
        n = nodes[nid]
        assert 'qa' not in n['adv'], nid
        new = derived_kit_hints(n)
        p = plan(nid)
        for col, val in new.items():
            old = {'hint1': n['hint1'], 'hint2': n['hint2'], 'answer_reveal': n['answerReveal']}[col]
            if (old or '') != val:
                p['cols'][col] = val
        p['notes'].append('A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生')

    items = [it for it in ITEMS if it['node'] not in owned]
    for it in items:
        n = nodes[it['node']]
        p = plan(it['node'])
        if 'json' in it:
            for chain, new in it['json'](n):
                old = get_chain(n['adv'], chain)
                if old == new:
                    continue   # 例如罗盘容差本来就是 30
                p['json'].append((chain, old, new))
        if 'cols' in it:
            for col, val in it['cols'](n).items():
                p['cols'][col] = val
        p['notes'].append('B ' + it['src'] + ':' + it['why'])

    tags = {}
    judged_owned = {nodes[nid]['tplId'] for nid in owned if judged(nodes[nid])}
    assert judged_owned == set(L02_TAG_OF) and len(L02_TAG_OF) == sum(map(len, L02_OWNED_TAGS.values())), (
        'L02_OWNED_TAGS 与 L02 重写的判对错站不一致', judged_owned ^ set(L02_TAG_OF))
    for nid, n in nodes.items():
        if judged(n):
            assert 'answerSource' not in n['adv'], nid
            tags[nid] = L02_TAG_OF[n['tplId']] if nid in owned else answer_source(n)
            if tags[nid] is None:
                del tags[nid]
                continue
            p = plan(nid)
            p['json'].append((['answerSource'], None, tags[nid]))
    assert len(tags) == 114 - len(L02_OWNED_TAGS[None]), len(tags)
    assert ONSITE - owned <= set(tags) and STORY - owned <= set(tags), (ONSITE - set(tags), STORY - set(tags))

    col_old = {'hint1': 'hint1', 'hint2': 'hint2', 'answer_reveal': 'answerReveal', 'question_name': 'questionName'}
    stmts, prechecks, checks = [], [], []
    for nid in sorted(plans, key=lambda x: (list(nodes).index(x))):
        n, p = nodes[nid], plans[nid]
        tpl = n['tplId']
        is_owned = nid in owned
        is_pick = not is_owned and 'qa' in n['adv'] and n['adv']['qa'].get('mode') == 'PICK'
        # 自检:新 JSON 在快照(以及 L01 写入后的 JSON)上逐条可套用
        adv_new = copy.deepcopy(n['adv'])
        for chain, old, new in p['json']:
            if old is not None:
                assert get_chain(adv_new, chain) == old
            set_chain(adv_new, chain, new)
        if is_pick:
            assert tpl in l01, tpl
            l01_adv = json.loads(l01[tpl].get('advanced_config_json') or json.dumps(n['adv']))
            for chain, old, new in p['json']:
                if old is not None:
                    assert get_chain(l01_adv, chain) == old, ('L01 改过同一路径', tpl, chain)
        # 站点故事仍是 12-04 那份才动:12-19 线上整体换过内容,有些站的题目配置碰巧没变,只看配置会误改
        sets, where = [], ['id = ' + tpl, "MD5(COALESCE(story_text, '')) = '%s'" % md5(n['storyText'])]
        if p['json']:
            args = []
            for chain, old, new in p['json']:
                args.append("'%s', %s" % (json_path(chain), sql_json_val(new)))
                if old is None:
                    where.append("JSON_EXTRACT(advanced_config_json, '%s') IS NULL" % json_path(chain))
                else:
                    where.append(guard_expr(json_path(chain), old))
            sets.append('advanced_config_json = JSON_SET(advanced_config_json, ' + ', '.join(args) + ')')
        if is_pick:
            # L01 已执行的标志:它给 99 行写了 qa.optionOrder;没写的那 1 行(证据表题)认它写入的 hint1
            if 'optionOrder' in json.loads(l01[tpl].get('advanced_config_json') or '{}').get('qa', {}):
                where.append("JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL")
            elif 'hint1' not in p['cols']:
                where.append("MD5(COALESCE(hint1, '')) = '%s'" % md5(l01[tpl]['hint1']))
        for col, val in p['cols'].items():
            assert len(val) <= 240, (nid, col, len(val))
            sets.append('%s = %s' % (col, sql_str(val)))
            # 选项题行:L01 改过的列只认 L01 写入值(本草稿必须在 L01 之后);其余认快照原值
            olds = {md5(l01[tpl][col])} if is_pick and col in l01[tpl] else {md5(n[col_old[col]])}
            where.append('MD5(COALESCE(%s, \'\')) IN (%s)' % (col, ', '.join("'%s'" % h for h in sorted(olds))))
        l02_cols = l02.get(tpl) if is_owned else None
        if is_owned:
            assert set(p['cols']) == set() and [c for c, _, _ in p['json']] == [['answerSource']], tpl
            where.append(l02_applied_expr(l02_cols))
            p['notes'].append('L02 重写的站:只标答案来源')
        sets.append('update_time = NOW()')
        head = '-- %s %s %s · %s' % (tpl, route_of[nid], n['name'], ';'.join(
            [x for x in p['notes']] + (['C answerSource=' + tags[nid]] if nid in tags else [])))
        stmts.append(head + '\nUPDATE cms_member_template SET ' + ', '.join(sets) + '\nWHERE ' + '\n  AND '.join(where) + ';')
        l01_flag = ''
        if is_pick:
            l01_flag = ", MD5(COALESCE(hint1, '')) = '%s' AS l01_applied" % md5(l01[tpl]['hint1'])
        if l02_cols:
            l01_flag += ', %s AS l02_applied' % l02_applied_expr(l02_cols)
        prechecks.append('SELECT %s AS id, (%s) AS guard_ok%s FROM cms_member_template WHERE id = %s;' % (
            tpl, ' AND '.join(w for w in where if not w.startswith('id = ')), l01_flag, tpl))
        checks.append(tpl)

    ids = ', '.join(checks)
    n_a = sum(1 for nid in STALE_KIT_HINTS if nid in plans and plans[nid]['cols'])
    n_l02 = sum(1 for nid in plans if nid in owned)
    header = '''-- ⛔ 不要执行(DO NOT RUN):本文件按 12-04 的路线内容写,业主已在 12-19 整体替换了线上内容,两边对不上。
--   守卫保证它在恢复后的内容上 0 行生效;不要为了让它生效去掉或放宽守卫,要用就按线上现行内容重写一份。
-- r17-L19 · c3 内容评审补漏:非选项题旧提示、罗盘方位、题目数据里的史实与指向错误、答案来源标签
-- 由 scripts/content/r17_l19_content.py 生成,勿手改。未执行。上线走 chengyin-db-migrate 只读预检 + 业主确认;不连生产、不在本仓执行。
--
-- 范围(20 条官方城市路线,快照 docs/handoff/official-20-topics-snapshot.json):
--   A. %d 个非选项题站(拍照 / 罗盘 / 分支 / 留言):hint1 / hint2 / answer_reveal 讲的是另一种玩法 → 由本站 hintLadder 派生;
--   B. %d 条具体条目(罗盘三处方位合一、反馈 / 提示 / 判错回复里的史实与指向错误、排序线索进题面等,见每行注释);
--   C. %d 道判对错的站写入根层 answerSource(onsite %d / story %d / knowledge %d),两端在玩法眉标上显示「现场观察 / 线索推理 / 知识题」。
--   共 %d 条 UPDATE。
-- 不改:剧情 / 旁白 / 章节 / 站点 storyText / 过关回复 / 主题简介 / 音乐(D4、D5)。需要改这些的条目列在 docs/delivery/r17/L19.md 给业主。
--
-- ⚠️ 执行顺序:L02 sql/draft_20261222_r17_l02_stopgames_reviewed.sql → L02 sql/draft_20261222_r17_l02_weak5_onsite.sql
--   → L01 sql/draft_r17_content_align.sql → 本草稿 → L11 sql/draft_20261222_r17_mystery_meta_finale.sql。
--   L02 整段重写的站(L01 不碰):旧玩法的提示 / 史实修正随旧玩法作废,不再出现在本草稿;其中 %d 站只按 L02 的新题面写 answerSource,
--   守卫 = question_name / hint1 / hint2 / answer_reveal 逐列等于 L02 写入值,L02 没跑或之后被改过的行不动。
--   L01:它按整段 JSON 守卫选项题行;所以本草稿里每条选项题行都多一个守卫「L01 已执行」:`$.qa.optionOrder IS NOT NULL`
--   (没写 optionOrder 的证据表题 9913128 认 L01 写入的 hint1)。L01 没跑时这些行不动,补跑 L01 后再跑一次本草稿即可。
-- 守卫:改 JSON 的每条路径当前值必须等于快照原值;改列的 MD5(COALESCE(列,'')) 必须等于快照原值(选项题行里 L01 改过的列只认 L01 写入值)。
--   任何一条不符,整行不动;重复执行也不动(answerSource 已存在 / 值已变)。
--
-- 备份(执行前,建议):
--   CREATE TABLE bak_r17_l19_content AS SELECT id, question_name, hint1, hint2, answer_reveal, advanced_config_json FROM cms_member_template WHERE id IN (%s);
-- 回滚:
--   UPDATE cms_member_template t JOIN bak_r17_l19_content b ON b.id = t.id
--     SET t.question_name = b.question_name, t.hint1 = b.hint1, t.hint2 = b.hint2, t.answer_reveal = b.answer_reveal,
--         t.advanced_config_json = b.advanced_config_json, t.update_time = NOW();
''' % (n_a, len(items), len(tags), sum(1 for v in tags.values() if v == 'onsite'), sum(1 for v in tags.values() if v == 'story'),
       sum(1 for v in tags.values() if v == 'knowledge'), len(stmts), n_l02, ids)
    pre = ('\n-- 预检(只读):guard_ok = 0 的行执行时不会改;选项题行 l01_applied = 0 说明 L01 草稿还没执行'
           '(按 L01 写入的 hint1 判断;本草稿自己改 hint1 的 3 行执行后会变成 0,属正常)。\n' + '\n'.join(prechecks))
    body = '\n\nSTART TRANSACTION;\n\n' + '\n\n'.join(stmts) + '\n\nCOMMIT;\n'
    post = ('\n-- 复核(只读):\nSELECT id, title, update_time, JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, \'$.answerSource\')) AS answer_source\n'
            'FROM cms_member_template WHERE id IN (%s);\n' % ids)
    return header + pre + body + post, plans, tags, nodes


def main():
    sql, plans, tags, nodes = build()
    if '--check' in sys.argv:
        cur = open(OUT, encoding='utf-8').read() if os.path.exists(OUT) else ''
        if cur != sql:
            print('生成物与仓库不一致:请重跑 python3 scripts/content/r17_l19_content.py')
            sys.exit(1)
        print('OK: %d 条 UPDATE,%d 个标签' % (sql.count('\nUPDATE '), len(tags)))
        return
    open(OUT, 'w', encoding='utf-8').write(sql)
    print('wrote', os.path.relpath(OUT, ROOT), sql.count('\nUPDATE '), 'UPDATE')


if __name__ == '__main__':
    main()
