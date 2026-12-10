#!/usr/bin/env python3
"""Split the generated Christmas seed into parts small enough for the production migration helper.

The production transport (chengyin-db-migrate) sends the runner plus the SQL as one compressed command
literal capped at 120 KB; every route repeats the owner's full story text, so even one route is over the cap.
Each part is a self-contained `runner: requires=transaction` file:
  the seed's section-0 range guard  +  a run of whole statements from the body  +  DROP of the guard table.
The last part is the seed's sections 8 (media registration) and 9 (in-transaction readback of the whole set),
so the final readback still covers every row. Every body INSERT is `... WHERE NOT EXISTS (id)`, so a part
that failed half-way can be rerun; rows stay hidden (status 0) until sql/draft_20261210_xmas_list_for_sale.sql.

usage:
  python3 scripts/xmas/split-xmas-seed.py           # write sql/xmas-seed-parts-20261210/part-NN.sql
  python3 scripts/xmas/split-xmas-seed.py --check   # fail if the parts on disk differ from the seed
"""
import base64
import pathlib
import sys
import zlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'ci'))
from sql_splitter import split_statements  # noqa: E402  (the runner's own splitter)

SEED = ROOT / 'sql' / 'draft_20261207_xmas_tree_hunt_31_topics.sql'
OUT = ROOT / 'sql' / 'xmas-seed-parts-20261210'
GUARD_MARK = '-- ---------- 0)'
TAIL_MARK = '-- ---------- 8)'
BUDGET = 60000          # compressed+base64 bytes of one part's SQL; runner bundle ~37 KB, helper cap 120 KB
DROP = 'DROP TEMPORARY TABLE IF EXISTS seed_xmas_guard, seed_xmas_one;'


def packed(text):
    return len(base64.b64encode(zlib.compress(text.encode('utf-8'), 9)))


def build():
    sql = SEED.read_text(encoding='utf-8')
    g, t = sql.index(GUARD_MARK), sql.index(TAIL_MARK)
    first_body = sql.index('\n-- =====', g) + 1
    prelude = sql[g:first_body].rstrip() + '\n'
    body = [s.strip() + ';' for s in split_statements(sql[first_body:t]) if s.strip()]
    tail = sql[t:].rstrip() + '\n'
    assert tail.rstrip().endswith(DROP), 'seed tail must drop the guard table'

    def wrap(n, total, stmts):
        head = ('-- runner: requires=transaction\n'
                '-- 圣诞颂歌种子 第 %d / %d 部分:由 scripts/xmas/split-xmas-seed.py 从 %s 切出,勿手改。\n'
                '-- 按顺序逐个以 --transaction 执行;可重跑(INSERT 都以 id 不存在为守卫);最后一部分做图片登记与整体回读。\n\n'
                % (n, total, SEED.relative_to(ROOT)))
        return head + prelude + '\n' + '\n'.join(stmts) + '\n'

    parts, cur = [], []
    for s in body:
        if cur and packed(wrap(1, 1, cur + [s]) + DROP) > BUDGET:
            parts.append(cur)
            cur = []
        cur.append(s)
        if packed(wrap(1, 1, cur) + DROP) > BUDGET:
            raise SystemExit('one statement alone exceeds the budget: ' + s[:80])
    if cur:
        parts.append(cur)
    total = len(parts) + 1
    files = [wrap(i + 1, total, p) + DROP + '\n' for i, p in enumerate(parts)]
    files.append(wrap(total, total, []) + tail)
    for f in files:
        assert packed(f) <= BUDGET + 4000, 'part over budget'
    # every body statement appears exactly once, in order
    joined = [s for p in parts for s in p]
    assert joined == body
    return files


def main():
    files = build()
    names = ['part-%02d.sql' % (i + 1) for i in range(len(files))]
    if '--check' in sys.argv:
        on_disk = sorted(p.name for p in OUT.glob('part-*.sql')) if OUT.exists() else []
        bad = on_disk != names or any((OUT / n).read_text(encoding='utf-8') != f for n, f in zip(names, files))
        if bad:
            raise SystemExit('sql/xmas-seed-parts-20261210 is stale: run python3 scripts/xmas/split-xmas-seed.py')
        print('parts up to date (%d)' % len(files))
        return
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob('part-*.sql'):
        old.unlink()
    for n, f in zip(names, files):
        (OUT / n).write_text(f, encoding='utf-8')
    print('wrote %d parts to %s' % (len(files), OUT.relative_to(ROOT)))


if __name__ == '__main__':
    main()
