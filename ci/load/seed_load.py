#!/usr/bin/env python3
"""L28 load-test seed: synthetic players + self-play passes + one kit topic, on a loopback cy_e2e_* schema only.

Prerequisite: a scratch schema from scripts/e2e/build_schema.py with the carol seed applied (see ci/load/README.md).

Usage:
  python3 ci/load/seed_load.py --schema cy_e2e_load --players 2000 [--port 3316] [--redis-db 9] [--codes-only]

What it writes (all rows tagged create_by='l28_load_seed', idempotent; reruns delete their own rows first):
  * ums_member         ids 72800001.., phones 100280xxxxx (11 digits, 100 prefix is not a mobile range)
  * cms_registration   one paid self-play pass per player per load topic (owner_type=1, purchase_kind=2),
                       the same shape PlayHintUnlockMySqlIT uses; no payment path is exercised.
  * cms_topic 72800100 "L28 kit route": arrive → answer (hint ladder) → coin-flip kit → choice answer
  * Redis              sms_<phone>_code = "123456" in the backend's Redis db, so /api/login/phone runs its real gate.
  * --carol-compat     scratch-only: drops endings[].when HAS_TAG from carol published config, which r16-z25
                       ThemeRuntimeConfig.conditions() rejects (see docs/delivery/r17/L28.md, finding F1).
Never point this at anything but loopback.
"""
import argparse
import json
import re
import subprocess
import sys

TAG = "l28_load_seed"
MEMBER_BASE = 72800000
PHONE_BASE = 10028000000
KIT_TOPIC = 72800100
KIT_TPL = 72800200
KIT_NODE = 72800300
TEAM_ACTIVITY = 72800500
CAROL_TOPICS = (9920001, 9920101, 9920201, 9920301, 9920401, 9920501, 9920601, 9920701,
                9920801, 9920901, 9921001, 9921101, 9921201, 9921301, 9921401, 9921501)
ALLOWED_HOSTS = {"127.0.0.1", "localhost", "::1"}
SCRATCH = re.compile(r"cy_e2e_[A-Za-z0-9_]+\Z")

HINTS = [{"level": 1, "type": "TEXT", "payload": "看看路牌上的第一个字", "freeQuota": 0, "cost": {"points": 0}},
         {"level": 2, "type": "TEXT", "payload": "两个字，和节日有关", "freeQuota": 0, "cost": {"points": 0}}]
COIN = {"schemaVersion": 1, "coinFlip": {"enabled": True, "heads": {"action": "左转"}, "tails": {"action": "右转"}}}


def phone(i):
    return str(PHONE_BASE + i)


def kit_rows():
    """(template rows, node rows) of the kit topic. Coordinates are a public square in Shanghai."""
    tpl = [
        (KIT_TPL + 1, "L28 答题", 1, "圣诞", None, json.dumps({"schemaVersion": 1, "hintFreeUsesPerRun": 1, "hintLadder": HINTS}, ensure_ascii=False)),
        (KIT_TPL + 2, "L28 掷硬币", 0, None, None, json.dumps(COIN, ensure_ascii=False)),
        (KIT_TPL + 3, "L28 选择题", 3, None, "B", None),
    ]
    nodes = [  # id, sort, template, lng, lat
        (KIT_NODE + 1, 1, None, "121.475000", "31.232000"),
        (KIT_NODE + 2, 2, KIT_TPL + 1, None, None),
        (KIT_NODE + 3, 3, KIT_TPL + 2, "121.476000", "31.233000"),
        (KIT_NODE + 4, 4, KIT_TPL + 3, None, None),
    ]
    return tpl, nodes


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--schema", required=True)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=3316)
    ap.add_argument("--user", default="root")
    ap.add_argument("--password", default="")
    ap.add_argument("--players", type=int, default=2000)
    ap.add_argument("--redis-db", type=int, default=9)
    ap.add_argument("--redis-port", type=int, default=6379)
    ap.add_argument("--codes-only", action="store_true", help="only re-seed SMS codes (codes are single-use)")
    ap.add_argument("--carol-compat", action="store_true")
    a = ap.parse_args()
    if a.host not in ALLOWED_HOSTS:
        raise SystemExit("只允许连接本机 MySQL loopback")
    if not SCRATCH.fullmatch(a.schema):
        raise SystemExit("只允许操作 cy_e2e_* scratch schema")
    if a.players < 1 or a.players > 99999:
        raise SystemExit("--players must be 1..99999")

    seed_codes(a)
    if a.codes_only:
        return 0
    import pymysql
    db = pymysql.connect(host=a.host, port=a.port, user=a.user, password=a.password, database=a.schema,
                         autocommit=False, charset="utf8mb4")
    cur = db.cursor()
    cur.execute("SELECT COUNT(*) FROM cms_topic WHERE id IN (%s)" % ",".join(map(str, CAROL_TOPICS)))
    carol = cur.fetchone()[0]
    topics = [KIT_TOPIC] + (list(CAROL_TOPICS) if carol else [])

    cur.execute("DELETE FROM cms_registration WHERE create_by=%s", (TAG,))
    # Reset every run fact of the load players (sessions, progress, receipts, analytics) so reruns start fresh.
    cur.execute("SELECT table_name FROM information_schema.columns WHERE table_schema=DATABASE()"
                " AND column_name='member_id' AND table_name NOT IN ('cms_registration','cms_topic','cms_member_template')"
                " AND table_name IN (SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE()"
                " AND table_type='BASE TABLE')")
    for (table,) in cur.fetchall():
        cur.execute("DELETE FROM `%s` WHERE member_id BETWEEN %%s AND %%s" % table, (MEMBER_BASE + 1, MEMBER_BASE + 99999))
    cur.execute("DELETE FROM game_runtime_session WHERE owner_type=1 AND owner_id BETWEEN %s AND %s",
                (MEMBER_BASE + 1, MEMBER_BASE + 99999))
    cur.execute("DELETE FROM cms_topic_node WHERE topic_id=%s", (KIT_TOPIC,))
    cur.execute("DELETE FROM cms_member_template WHERE id BETWEEN %s AND %s", (KIT_TPL, KIT_TPL + 99))
    cur.execute("DELETE FROM cms_topic WHERE id=%s", (KIT_TOPIC,))
    cur.execute("DELETE FROM play_team_member WHERE team_id IN (SELECT id FROM play_team WHERE owner_type=2 AND owner_id=%s)",
                (TEAM_ACTIVITY,))
    cur.execute("DELETE FROM play_team WHERE owner_type=2 AND owner_id=%s", (TEAM_ACTIVITY,))
    cur.execute("DELETE FROM cms_activity WHERE id=%s", (TEAM_ACTIVITY,))
    cur.execute("DELETE FROM ums_member WHERE id BETWEEN %s AND %s AND create_by=%s",
                (MEMBER_BASE + 1, MEMBER_BASE + 99999, TAG))

    cur.execute("INSERT INTO cms_topic(id,member_id,name,subtitle,description,product_type,topic_type,status,user_status,"
                "del_flag,self_play,published_config_version,team_mode,team_max_members,create_by,create_time) VALUES"
                "(%s,100000,'L28 kit route','load test','synthetic route for ci/load',1,1,1,1,0,1,1,1,4,%s,NOW())",
                (KIT_TOPIC, TAG))
    tpl, nodes = kit_rows()
    for tid, title, vm, qa, ca, adv in tpl:
        cur.execute("INSERT INTO cms_member_template(id,member_id,title,validation_method,question_answer,correct_answer,"
                    "question_name,question_a,question_b,question_c,question_d,hint1,hint2,advanced_config_json,status,create_by,create_time)"
                    " VALUES(%s,100000,%s,%s,%s,%s,'哪一个？','甲','乙','丙','丁','看路牌','两个字',%s,1,%s,NOW())",
                    (tid, title, vm, qa, ca, adv, TAG))
    for nid, sort, tid, lng, lat in nodes:
        cur.execute("INSERT INTO cms_topic_node(id,topic_id,name,sort_id,template_id,status,longitude,latitude,"
                    "unlock_after_node_id,create_by,create_time) VALUES(%s,%s,%s,%s,%s,1,%s,%s,%s,%s,NOW())",
                    (nid, KIT_TOPIC, "L28 站 %d" % sort, sort, tid, lng, lat, (nid - 1) if sort > 1 else None, TAG))

    # Team runs: teams assemble before an upcoming activity session (PlayTeamServiceImpl expires a team at the
    # session start), then each member plays the kit route; so the session starts tomorrow.
    cur.execute("INSERT INTO cms_activity(id,topic_id,status,del_flag,start_date,end_date,create_by,create_time)"
                " VALUES(%s,%s,1,0,DATE_ADD(NOW(),INTERVAL 1 DAY),DATE_ADD(NOW(),INTERVAL 2 DAY),%s,NOW())",
                (TEAM_ACTIVITY, KIT_TOPIC, TAG))
    members = [(MEMBER_BASE + i, phone(i), "load%05d" % i, TAG) for i in range(1, a.players + 1)]
    cur.executemany("INSERT INTO ums_member(id,phone,nickname,status,del_flag,user_type,role,create_by,create_time)"
                    " VALUES(%s,%s,%s,1,0,1,'player',%s,NOW())", members)
    regs = []
    for mid, _p, _n, _t in members:
        for t in topics:
            regs.append(("l28-%d-%d" % (mid, t), mid, 1, t, t, TAG))
        regs.append(("l28-%d-a%d" % (mid, TEAM_ACTIVITY), mid, 2, TEAM_ACTIVITY, KIT_TOPIC, TAG))
    for i in range(0, len(regs), 2000):
        cur.executemany("INSERT INTO cms_registration(registration_no,member_id,owner_type,owner_id,purchase_kind,topic_id,"
                        "ticket_id,ticket_price,original_amount,total_amount,payable_amount,payment_status,"
                        "registration_status,pay_expire_time,expires_at,create_by,create_time)"
                        " VALUES(%s,%s,%s,%s,2,%s,1,0,0,0,0,2,2,DATE_ADD(NOW(),INTERVAL 1 DAY),"
                        "DATE_ADD(NOW(),INTERVAL 30 DAY),%s,NOW())", regs[i:i + 2000])
    if a.carol_compat and carol:
        cur.execute("UPDATE cms_topic SET published_theme_runtime_config_json=JSON_REMOVE(published_theme_runtime_config_json,"
                    "'$.endings[0].when') WHERE id IN (%s) AND JSON_EXTRACT(published_theme_runtime_config_json,"
                    "'$.endings[0].when[0].op')='HAS_TAG'" % ",".join(map(str, CAROL_TOPICS)))
    db.commit()
    print(json.dumps({"players": a.players, "topics": topics, "registrations": len(regs),
                      "carolCompat": bool(a.carol_compat and carol)}))
    return 0


def seed_codes(a):
    lines = "".join('SET sms_%s_code "\\"123456\\"" EX 3600\r\n' % phone(i) for i in range(1, a.players + 1))
    lines += "".join("DEL sms_verify_attempt_phone_%s_%d\r\n" % (phone(i), n)
                     for i in range(1, a.players + 1) for n in range(1, 6))
    r = subprocess.run(["redis-cli", "-p", str(a.redis_port), "-n", str(a.redis_db), "--pipe"],
                       input=lines.encode(), capture_output=True)
    if r.returncode:
        raise SystemExit("redis-cli failed: %s" % r.stderr.decode()[:200])


if __name__ == "__main__":
    sys.exit(main())
