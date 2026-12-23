#!/usr/bin/env bash
# 掷骰:重复提交和同时提交。一条命令:bash contract/dice-run/race/run.sh
#   RACE_ON=origin/dice/m2-d   换成别的分支的产品代码跑(开一个临时工作树,跑完拆掉)
#   RACE_GAMES=500             随机跑少跑几局,默认 5000
#   RACE_SEED=… RACE_ONLY=17   只重放那一局
#   RACE_STAGES=1,8            两两同时做只跑第 1、8 处
#   RACE_MYSQL=no              不跑真 MySQL。装了 mysqld 8 就自己起一个临时的,只听本机,跑完删掉
# 结果和表在 chengyinhub-admin/target/race/ 下。最后一行是总的过没过。
set -uo pipefail
export LC_ALL=C.UTF-8
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
HOME_TREE=$(cd "$HERE/../../.." && pwd)
TESTS=chengyinhub-admin/src/test/java/com/chengyinhub/business/dicerun/race
PKG=com.chengyinhub.business.dicerun.race
TREE=$HOME_TREE
OUT=$HOME_TREE/chengyinhub-admin/target/race
WORK=$(mktemp -d)
DB_PID=
clean() {
  cd /
  if [ -n "$DB_PID" ]; then kill "$DB_PID" 2>/dev/null; wait "$DB_PID" 2>/dev/null; fi
  if [ "$TREE" != "$HOME_TREE" ]; then git -C "$HOME_TREE" worktree remove --force "$TREE"; fi
  rm -rf "$WORK"
}
trap clean EXIT
rm -rf "$OUT"; mkdir -p "$OUT"

if [ -n "${RACE_ON:-}" ]; then
  git -C "$HOME_TREE" worktree add -q --detach "$WORK/tree" "$RACE_ON" || exit 1
  TREE=$WORK/tree
  mkdir -p "$TREE/$TESTS" "$TREE/contract/dice-run/race"
  cp "$HOME_TREE/$TESTS"/*.java "$TREE/$TESTS/"; cp "$HERE"/oracle.js "$TREE/contract/dice-run/race/"
fi
cd "$TREE"
echo "产品代码:$(git log -1 --format='%h %s')"

if grep -q 'void diceAnswer' chengyinhub-system/src/main/java/com/chengyinhub/business/service/ITopicRouteRuntimeService.java; then echo "答题、到站:真的(diceAnswer、advance)"
else echo "答题、到站:替身 ArrivalStandIn,等 M2-d 合进来"; fi

# 合同以 dice/m2-contract 最新的为准;没取到就用手边这份
RULES=$WORK/rules.js
if git show origin/dice/m2-contract:contract/dice-run/rules.js > "$RULES" 2>/dev/null; then
  echo "rules.js:origin/dice/m2-contract $(git log -1 --format=%h origin/dice/m2-contract)"
else cp contract/dice-run/rules.js "$RULES"; echo "rules.js:手边这份"; fi

# ---- 编译:产品代码交给 maven,测试只编 race 这一个包 ----
mvn -q -pl chengyinhub-admin -am -Dmaven.test.skip=true compile \
  org.apache.maven.plugins:maven-dependency-plugin:build-classpath -Dmdep.outputFile="$WORK/cp.txt" -Dmdep.includeScope=test > "$OUT/compile.log" 2>&1 \
  || { grep -v 'Picked up' "$OUT/compile.log" | tail -20; echo "没过:编译失败"; exit 1; }
VER=$(tr ':' '\n' < "$WORK/cp.txt" | sed -n 's#.*/junit-platform-engine-\(.*\)\.jar#\1#p')
mvn -q -N org.apache.maven.plugins:maven-dependency-plugin:copy -Dartifact=org.junit.platform:junit-platform-console-standalone:"$VER" -DoutputDirectory="$WORK/junit" >> "$OUT/compile.log" 2>&1 \
  || { tail -5 "$OUT/compile.log"; echo "没过:取不到 JUnit 的命令行"; exit 1; }
CP=$WORK/classes:chengyinhub-admin/target/classes:$(cat "$WORK/cp.txt")
javac -proc:none -parameters -nowarn -d "$WORK/classes" -cp "$CP" "$TESTS"/*.java > "$OUT/javac.log" 2>&1 \
  || { grep -A3 'error:' "$OUT/javac.log"; echo "没过:测试没编译过"; exit 1; }
START=$(date +%s)

# ---- 临时的 MySQL:只听 127.0.0.1,数据放临时目录 ----
MYSQL=
if [ "${RACE_MYSQL:-}" != no ] && command -v mysqld >/dev/null; then
  PORT=$((20000 + RANDOM % 20000))
  AS=(); [ "$(id -u)" = 0 ] && AS=(--user=root)
  if mysqld --no-defaults "${AS[@]}" --initialize-insecure --datadir="$WORK/db" > "$OUT/mysqld.log" 2>&1; then
    mysqld --no-defaults "${AS[@]}" --datadir="$WORK/db" --socket="$WORK/s" --port=$PORT --bind-address=127.0.0.1 --mysqlx=OFF --skip-log-bin \
      --innodb-flush-log-at-trx-commit=2 --max-connections=600 >> "$OUT/mysqld.log" 2>&1 &
    DB_PID=$!
    for _ in $(seq 60); do (echo > /dev/tcp/127.0.0.1/$PORT) 2>/dev/null && { MYSQL=jdbc:mysql://127.0.0.1:$PORT; break; }; sleep 0.5; done
  fi
  [ -n "$MYSQL" ] && echo "真库:$(mysqld --version | sed 's/.*Ver/MySQL/')" || echo "MySQL 没起来,见 target/race/mysqld.log"
fi
[ -n "$MYSQL" ] || echo "没跑真库"

run() { # 名字 同时跑几份 [-D…] -- 类名…
  local name=$1 at=$2; shift 2
  local flags=() classes=()
  while [ "$1" != -- ]; do flags+=("$1"); shift; done; shift
  for one in "$@"; do classes+=(-c "$PKG.$one"); done
  java -Xmx2g -XX:+UseParallelGC -XX:+EnableDynamicAgentLoading -Dstdout.encoding=UTF-8 -Dfile.encoding=UTF-8 \
    -Djunit.jupiter.execution.parallel.enabled=true -Djunit.jupiter.execution.parallel.config.strategy=fixed \
    -Djunit.jupiter.execution.parallel.config.fixed.parallelism="$at" -Drace.rules="$RULES" -Drace.out="$OUT" \
    ${RACE_STAGES:+-Drace.stages=$RACE_STAGES} "${flags[@]}" \
    -cp "$WORK/junit/junit-platform-console-standalone-$VER.jar:$CP" org.junit.platform.console.ConsoleLauncher execute --disable-banner --details=summary "${classes[@]}" > "$OUT/$name.log" 2>&1
  echo $? > "$OUT/$name.exit"
  echo "$name 用了 $(($(date +%s) - START)) 秒"
}
FUZZ=(-Drace.games="${RACE_GAMES:-5000}"); [ -n "${RACE_SEED:-}" ] && FUZZ+=(-Drace.seed="$RACE_SEED"); [ -n "${RACE_ONLY:-}" ] && FUZZ+=(-Drace.only="$RACE_ONLY")
JOBS=()
if [ -n "${RACE_ONLY:-}" ]; then run 随机跑 4 "${FUZZ[@]}" -- RaceFuzzTest; JOBS=(随机跑)
else
  run 重复提交 2 -- RaceRepeatTest RaceSeqTest RaceSabotageTest &
  run 同时提交 2 -- RacePairTest &
  run 随机跑 4 "${FUZZ[@]}" -- RaceFuzzTest &
  JOBS=(重复提交 同时提交 随机跑)
  if [ -n "$MYSQL" ]; then run 真库 4 -Drace.mysql="$MYSQL" -- RaceRepeatTest RacePairTest RaceSeqTest & JOBS+=(真库); fi
  for job in $(jobs -p); do [ "$job" = "$DB_PID" ] || wait "$job"; done
  run 合同缺口 2 -- RaceContractTest
fi

# ---- 报告 ----
BAD=0
for job in "${JOBS[@]}" 合同缺口; do
  [ -f "$OUT/$job.exit" ] || continue
  good=$(sed -n 's/^\[ *\([0-9]*\) tests successful.*/\1/p' "$OUT/$job.log"); lost=$(sed -n 's/^\[ *\([0-9]*\) tests failed.*/\1/p' "$OUT/$job.log")
  echo "$job:${good:-0} 过,${lost:-?} 没过"
  if [ "$(cat "$OUT/$job.exit")" != 0 ]; then
    [ "$job" = 合同缺口 ] && echo "  (合同刚加、产品代码还没有的,单独算,不影响下面的总结果)" || BAD=1
    sed -n '/^Failures/,/^Test run finished/p' "$OUT/$job.log" | grep -vE '^ +(org|java|jdk|com)\.|^ +\[\.\.\.\]|MethodSource' | cut -c1-600 | head -40
  fi
done
for db in h2 mysql; do
  [ -f "$OUT/$db/pairs.txt" ] && awk -F' \\| ' -v db=$db '{n++; if ($NF!="对") bad++; a+=$4; b+=$5; c+=$6; d+=$7} END {print db ":" n " 对,不对 " bad+0 ";先 a 后 b " a " 次,先 b 后 a " b " 次,挡下重读 " c " 次,其中掷了又作废 " d " 次"}' "$OUT/$db/pairs.txt"
done
grep -h '局和 rules.js 对不上' "$OUT/h2/fuzz.txt" 2>/dev/null
echo "编译以后用了 $(($(date +%s) - START)) 秒"
[ $BAD = 0 ] && echo "过:重复提交和同时提交" || echo "没过:见上面"
exit $BAD
