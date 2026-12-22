#!/usr/bin/env python3
"""L28 resource sampler: polls Druid pool, Redis and MySQL every N seconds during a k6 run (loopback only).

  python3 ci/load/sample_metrics.py --out samples.jsonl [--app http://127.0.0.1:8098] [--interval 5]
  python3 ci/load/sample_metrics.py --report --out samples.jsonl --schema cy_e2e_load > resources.json

Sampling: Druid /druid/datasource.json (ActiveCount, PoolingCount, WaitThreadCount, NotEmptyWaitCount, ...),
Redis INFO (clients, ops/s, memory, keyspace hits/misses), MySQL global status (Threads_running/connected,
Slow_queries, Innodb_row_lock_waits). --report summarises the samples plus the top statement digests from
performance_schema (reset by run-local.sh before each run) and Redis commandstats.
"""
import argparse
import http.cookiejar
import json
import os
import signal
import subprocess
import sys
import time
import urllib.parse
import urllib.request

LOOPBACK = ("127.0.0.1", "localhost", "[::1]")
STOP = False


def druid_opener(app, password):
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    data = urllib.parse.urlencode({"loginUsername": "ruoyi", "loginPassword": password}).encode()
    opener.open(app + "/druid/submitLogin", data, timeout=5).read()
    return opener


def redis_info(port, db):
    out = subprocess.run(["redis-cli", "-p", str(port), "INFO"], capture_output=True, text=True).stdout
    info = {}
    for line in out.splitlines():
        if ":" in line and not line.startswith("#"):
            k, v = line.split(":", 1)
            info[k] = v.strip()
    keys = {"connected_clients", "instantaneous_ops_per_sec", "used_memory", "keyspace_hits", "keyspace_misses",
            "total_commands_processed", "blocked_clients"}
    res = {k: info.get(k) for k in keys}
    res["db"] = info.get("db%d" % db)
    return res


def mysql(sql, port, schema=None):
    import pymysql
    con = pymysql.connect(host="127.0.0.1", port=port, user="root", password=os.environ.get("MYSQL_PWD", ""),
                          database=schema, autocommit=True, charset="utf8mb4")
    try:
        cur = con.cursor()
        cur.execute(sql)
        cols = [c[0] for c in cur.description] if cur.description else []
        return [dict(zip(cols, r)) for r in cur.fetchall()]
    finally:
        con.close()


def sample(a):
    global STOP
    signal.signal(signal.SIGTERM, lambda *_: globals().__setitem__("STOP", True))
    signal.signal(signal.SIGINT, lambda *_: globals().__setitem__("STOP", True))
    opener = None
    with open(a.out, "a", encoding="utf-8") as f:
        while not STOP:
            row = {"t": time.time()}
            try:
                if opener is None:
                    opener = druid_opener(a.app, os.environ.get("CHENGYIN_DRUID_PASSWORD", "loadtest"))
                ds = json.loads(opener.open(a.app + "/druid/datasource.json", timeout=5).read())["Content"][0]
                row["druid"] = {k: ds.get(k) for k in ("ActiveCount", "ActivePeak", "PoolingCount", "PoolingPeak",
                                                       "WaitThreadCount", "NotEmptyWaitCount", "NotEmptyWaitMillis",
                                                       "MaxActive", "LogicConnectErrorCount", "ErrorCount")}
            except Exception as e:  # keep sampling the others
                opener = None
                row["druid_error"] = str(e)[:120]
            try:
                row["redis"] = redis_info(a.redis_port, a.redis_db)
            except Exception as e:
                row["redis_error"] = str(e)[:120]
            try:
                st = mysql("SHOW GLOBAL STATUS WHERE Variable_name IN ('Threads_running','Threads_connected',"
                           "'Slow_queries','Innodb_row_lock_waits','Innodb_row_lock_time','Questions')", a.db_port)
                row["mysql"] = {r["Variable_name"]: int(r["Value"]) for r in st}
            except Exception as e:
                row["mysql_error"] = str(e)[:120]
            f.write(json.dumps(row) + "\n")
            f.flush()
            time.sleep(a.interval)


def report(a):
    rows = [json.loads(l) for l in open(a.out, encoding="utf-8") if l.strip()]
    def series(path):
        vals = []
        for r in rows:
            v = r
            for p in path:
                v = v.get(p) if isinstance(v, dict) else None
            if v is not None:
                try:
                    vals.append(float(v))
                except (TypeError, ValueError):
                    pass
        return vals
    def stat(path):
        v = series(path)
        return {"max": max(v), "avg": round(sum(v) / len(v), 1)} if v else None
    first, last = rows[0] if rows else {}, rows[-1] if rows else {}
    def delta(path):
        v = series(path)
        return v[-1] - v[0] if len(v) > 1 else None
    res = {
        "samples": len(rows),
        "druid": {k: stat(["druid", k]) for k in ("ActiveCount", "PoolingCount", "WaitThreadCount")},
        "druid_peak": (last.get("druid") or {}),
        "redis": {"connected_clients": stat(["redis", "connected_clients"]),
                  "ops_per_sec": stat(["redis", "instantaneous_ops_per_sec"]),
                  "used_memory_mb": round((series(["redis", "used_memory"]) or [0])[-1] / 1048576, 1),
                  "commands": delta(["redis", "total_commands_processed"]),
                  "hits": delta(["redis", "keyspace_hits"]), "misses": delta(["redis", "keyspace_misses"])},
        "mysql": {"threads_running": stat(["mysql", "Threads_running"]),
                  "threads_connected": stat(["mysql", "Threads_connected"]),
                  "questions": delta(["mysql", "Questions"]), "slow_queries": delta(["mysql", "Slow_queries"]),
                  "row_lock_waits": delta(["mysql", "Innodb_row_lock_waits"]),
                  "row_lock_time_ms": delta(["mysql", "Innodb_row_lock_time"])},
    }
    try:
        res["top_statements"] = [
            {k: (float(v) if hasattr(v, "is_integer") or k.endswith("_ms") else v) for k, v in r.items()}
            for r in mysql(
                "SELECT LEFT(DIGEST_TEXT, 240) AS sql_text, COUNT_STAR AS calls,"
                " ROUND(SUM_TIMER_WAIT/1e9, 1) AS total_ms, ROUND(AVG_TIMER_WAIT/1e9, 2) AS avg_ms,"
                " ROUND(MAX_TIMER_WAIT/1e9, 1) AS max_ms, SUM_ROWS_EXAMINED AS rows_examined,"
                " SUM_ROWS_SENT AS rows_sent, SUM_NO_INDEX_USED AS no_index, SUM_NO_GOOD_INDEX_USED AS no_good_index"
                " FROM performance_schema.events_statements_summary_by_digest"
                " WHERE SCHEMA_NAME = %r ORDER BY SUM_TIMER_WAIT DESC LIMIT %d" % (a.schema, a.top), a.db_port)]
    except Exception as e:
        res["top_statements_error"] = str(e)[:200]
    try:
        out = subprocess.run(["redis-cli", "-p", str(a.redis_port), "INFO", "commandstats"], capture_output=True,
                             text=True).stdout
        stats = []
        for line in out.splitlines():
            if line.startswith("cmdstat_"):
                name, rest = line.split(":", 1)
                kv = dict(x.split("=") for x in rest.split(","))
                stats.append({"cmd": name[8:], "calls": int(kv["calls"]), "usec_per_call": float(kv["usec_per_call"])})
        res["redis_commandstats"] = sorted(stats, key=lambda s: -s["calls"])[:12]
    except Exception as e:
        res["redis_commandstats_error"] = str(e)[:200]
    json.dump(res, sys.stdout, ensure_ascii=False, indent=1, default=str)
    print()


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--out", required=True)
    ap.add_argument("--app", default="http://127.0.0.1:8098")
    ap.add_argument("--interval", type=float, default=5)
    ap.add_argument("--db-port", type=int, default=3316)
    ap.add_argument("--redis-port", type=int, default=6379)
    ap.add_argument("--redis-db", type=int, default=9)
    ap.add_argument("--schema", default="cy_e2e_load")
    ap.add_argument("--top", type=int, default=25)
    ap.add_argument("--report", action="store_true")
    a = ap.parse_args()
    if urllib.parse.urlparse(a.app).hostname not in ("127.0.0.1", "localhost", "::1"):
        raise SystemExit("loopback only")
    return report(a) if a.report else sample(a)


if __name__ == "__main__":
    sys.exit(main())
