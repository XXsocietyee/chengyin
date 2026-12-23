#!/usr/bin/env bash
# 老主题逐字段不变。
#   bash contract/dice-run/regress/run.sh              比:拿现在这份代码跟标准答案比
#   bash contract/dice-run/regress/run.sh <提交或分支>   比:拿那个提交的产品代码来比(测试用现在这份)
#   bash contract/dice-run/regress/run.sh --record      录:在起点上重录标准答案(平时不用)
# 接口回来的整段文本和发出去的每一条 SQL 都比。平时整套后端测试里也有这几条,那时只比文本。
# 合同同意的变化写进 agreed.json:哪一步、哪条路径、合同第几节。不写进去的,一个字节都不许动;不要为了变绿去重录。
set -euo pipefail
export LC_ALL=C.UTF-8 MAVEN_OPTS="${MAVEN_OPTS:-} -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8"
BASE=2370ded6a77ebd3c373e845ca09eefa4e0fabc05   # 合同合入以前的那个提交
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
HERE=contract/dice-run/regress
TESTS=chengyinhub-admin/src/test/java/com/chengyinhub/business/dicerun/regress
AT="$ROOT"; EXTRA=(); LOG="$(mktemp)"
WANT="${1:-}"
[ "$WANT" = --record ] && { WANT=$BASE; EXTRA+=(-Dregress.record=true); }
if [ -n "$WANT" ]; then
  SHA="$(git -C "$ROOT" rev-parse --verify "$WANT^{commit}")"
  AT="$(mktemp -d)/code"
  git -C "$ROOT" worktree add --quiet --detach "$AT" "$SHA"
  trap 'git -C "$ROOT" worktree remove --force "$AT"' EXIT
  rm -rf "${AT:?}/$TESTS"; mkdir -p "$AT/$TESTS"; cp "$ROOT/$TESTS"/*.java "$AT/$TESTS/"
  # 别的测试跟着产品代码走,这里不需要,只编译这一组
  find "$AT/chengyinhub-admin/src/test/java" -name '*.java' ! -path "$AT/$TESTS/*" -delete
else
  SHA="$(git -C "$ROOT" rev-parse HEAD)"
fi
PICK='com.chengyinhub.business.dicerun.regress.*Test'
[ ${#EXTRA[@]} -gt 0 ] && PICK='com.chengyinhub.business.dicerun.regress.OldTheme*Test'   # 录的时候不跑写坏的那几条
echo "跑的是 $SHA"
cd "$AT"
echo "编译,然后跑…"
# 几个测试类互不相干,各开一个进程同时跑
mvn -q -pl chengyinhub-admin -am test -DforkCount="${REGRESS_FORKS:-4}" -DreuseForks=true \
  -Dtest="$PICK" -Dsurefire.failIfNoSpecifiedTests=false \
  -DargLine="-XX:TieredStopAtLevel=1" -Dregress.sql=true -Dregress.home="${REGRESS_HOME:-$ROOT/$HERE}" ${EXTRA[@]+"${EXTRA[@]}"} > "$LOG" 2>&1 || {
  # 只留要看的:哪条主题、哪一步、哪条路径;整份日志在 $LOG
  grep -E '和起点不一样|^「|^多走|^少走|^步子|没抓到|Tests run|BUILD|ERROR.*(COMPILATION|\.java)' "$LOG" | awk '!seen[$0]++' | head -200 || tail -60 "$LOG"
  echo "没过:$SHA(整份日志 $LOG)"; exit 1
}
SECS="$(grep -h '^Tests run' chengyinhub-admin/target/surefire-reports/*dicerun.regress*.txt | sed -E 's/.*elapsed: ([0-9]+).*/\1/' | sort -n | tail -1)"
echo "全过,编译以后最慢的一组 ${SECS} 秒:$SHA"
