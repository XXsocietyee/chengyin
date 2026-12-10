#!/usr/bin/env python3
"""把 build_schema.py 建出来的空测试库补成「能直接在开发者工具里走查」的样子(2026-12-09)。

背景:AWS 测试机停用后在新机器上重建测试后端,纯 schema 库缺三样,每次都要现查现补:
  1. sys_config 里没有 app.wechat.appid / app.wechat.appsecret → 登录接口返回「微信服务暂时不可用」;
  2. 玩法广场(cms_template_library)是空的 → 「应用」「选公共玩法」都走不了;
  3. (说明)迷雾 / 漫游的地点来自地图接口,不在库里,这里不造。

只连回环地址、只写 cy_e2e_* 库(与 build_schema.py 同一口径);可重复执行(先删本脚本自己写过的行再写)。
appsecret 只从环境变量 CHENGYIN_WXMINI_SECRET 读,不走命令行参数、不打印。

用法:
  python3 scripts/e2e/build_schema.py --schema cy_e2e_dev --port 3316 --password "$PW"
  CHENGYIN_WXMINI_SECRET=… MYSQL_PWD=… python3 scripts/e2e/seed_test_db.py --schema cy_e2e_dev --port 3316
然后清掉后端 Redis 里的 sys_config 缓存(或重启后端)。
"""
import argparse
import os
import re
import sys

APPID = 'wxdf8fd71ea3c614b4'
TAG = 'seed_test_db'

TEMPLATES = [
    # (title, description, rules, validation_method, question, A, B, C, D, correct, feedback)
    ('测试·街角问答', '到了路口，回答一道和这条街有关的题。', '读题，选出正确答案。', 1,
     '这条街的门牌从哪一头开始编号？', '靠近江边的一头', '靠近公园的一头', '中间', '随便编', 'A', '答对了，继续往前走。'),
    ('测试·拍下这扇门', '找到故事里提到的那扇门，拍一张照片。', '拍照上传即可完成。', 2,
     None, None, None, None, None, None, '照片收到了。'),
]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--schema', required=True)
    ap.add_argument('--host', default='127.0.0.1')
    ap.add_argument('--port', type=int, default=3316)
    ap.add_argument('--user', default='root')
    a = ap.parse_args()
    if a.host != '127.0.0.1' or not re.fullmatch(r'cy_e2e_[A-Za-z0-9_]+', a.schema):
        sys.exit('只允许 127.0.0.1 上的 cy_e2e_* 测试库')
    secret = os.environ.get('CHENGYIN_WXMINI_SECRET', '')
    if not secret:
        sys.exit('缺少环境变量 CHENGYIN_WXMINI_SECRET(小程序登录换 openid 要用)')
    import pymysql
    conn = pymysql.connect(host=a.host, port=a.port, user=a.user, password=os.environ.get('MYSQL_PWD', ''),
                           database=a.schema, charset='utf8mb4', autocommit=False)
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM sys_config WHERE config_key IN ('app.wechat.appid','app.wechat.appsecret') AND create_by=%s", (TAG,))
            cur.execute("SELECT config_key FROM sys_config WHERE config_key IN ('app.wechat.appid','app.wechat.appsecret')")
            existing = {r[0] for r in cur.fetchall()}
            for key, value, name in (('app.wechat.appid', APPID, '测试 appid'), ('app.wechat.appsecret', secret, '测试 appsecret')):
                if key in existing:
                    continue  # 别人手工配过就不动
                cur.execute("INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)"
                            " VALUES (%s,%s,%s,'N',%s,NOW(),'seed_test_db')", (name, key, value, TAG))
            cur.execute("DELETE FROM cms_template_library WHERE create_by=%s", (TAG,))
            for t in TEMPLATES:
                cur.execute("INSERT INTO cms_template_library (member_id, title, description, players, duration, difficulty, rule_instructions,"
                            " validation_method, question_name, question_a, question_b, question_c, question_d, correct_answer, feedback_text,"
                            " status, del_flag, pack_type, create_by, create_time)"
                            " VALUES (100000,%s,%s,'1-4人',5,'简单',%s,%s,%s,%s,%s,%s,%s,%s,%s,1,0,0,%s,NOW())", t + (TAG,))
        conn.commit()
    finally:
        conn.close()
    print('seeded %s: wechat login config + %d public 玩法 (create_by=%s)' % (a.schema, len(TEMPLATES), TAG))


if __name__ == '__main__':
    main()
