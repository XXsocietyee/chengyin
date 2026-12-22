#!/usr/bin/env bash
# r17 L23 / c7-I-5 + P1-5 + P2-14:发布前的只读「在玩」检查。不写库、不输出玩家信息,只输出计数。
#   用法: MYSQL_DEFAULTS=/path/to/client.cnf scripts/ops/play-deploy-preflight.sh [--yes]
#   client.cnf 由运维在部署机上提供(不入库)。有人在限时站里时默认中止,--yes 才放行。
# 停机期间限时站的截止由 TimedStationDowntimeCompensator 在启动后顺延;此检查仍建议避开高峰(02:00–06:00 最佳)。
set -euo pipefail

defaults="${MYSQL_DEFAULTS:-}"
[[ -n "$defaults" && -r "$defaults" ]] || { echo "需要 MYSQL_DEFAULTS 指向可读的 mysql 客户端配置" >&2; exit 2; }
q() { mysql --defaults-extra-file="$defaults" -N -B -e "$1"; }

session_tz="$(q 'select timestampdiff(minute, utc_timestamp(), now())')"
running_timed="$(q 'select count(*) from game_runtime_session where status=0 and deadline_at is not null and deadline_at > now()')"
active_routes="$(q 'select count(*) from topic_route_session where status=0 and update_time > now() - interval 30 minute')" || active_routes='?'

echo "数据库会话时区偏移(分钟): $session_tz"
echo "进行中的限时站: $running_timed"
echo "最近 30 分钟有动作的进行中路线: $active_routes"
echo "上海时间: $(TZ=Asia/Shanghai date '+%F %T')"

status=0
[[ "$session_tz" == 480 ]] || { echo "警告:数据库会话不是 +08:00,SQL now() 与 Java 上海时刻会错位" >&2; status=1; }
if [[ "$running_timed" != 0 && "${1:-}" != --yes ]]; then
  echo "有玩家正在限时站内;等其结束或加 --yes 确认发布(启动后会按停机时长顺延截止)" >&2
  status=1
fi
exit "$status"
