#!/usr/bin/env python3
"""Fail closed when a Grype JSON report contains Critical or High findings."""

import json
import pathlib
import sys


BLOCKING_SEVERITIES = {"critical", "high"}
KNOWN_SEVERITIES = BLOCKING_SEVERITIES | {"medium", "low", "negligible", "unknown"}


def read_matches(report_path):
    try:
        content = pathlib.Path(report_path).read_text(encoding="utf-8")
        report = json.loads(content)
    except (OSError, json.JSONDecodeError) as error:
        raise ValueError("无法读取 Grype JSON 报告") from error

    if not isinstance(report, dict):
        raise ValueError("Grype JSON 报告必须是对象")
    if report.get("error") or report.get("errors"):
        raise ValueError("Grype 报告包含 scanner error")

    matches = report.get("matches")
    if not isinstance(matches, list):
        raise ValueError("Grype JSON 报告缺少 matches 数组")
    return matches


def severity_of(match):
    vulnerability = match.get("vulnerability") if isinstance(match, dict) else None
    severity = vulnerability.get("severity") if isinstance(vulnerability, dict) else None
    if not isinstance(severity, str) or severity.lower() not in KNOWN_SEVERITIES:
        raise ValueError("Grype finding 缺少可识别的 vulnerability.severity")
    return severity.lower()


def describe(match):
    """一行可读明细：漏洞 ID / 严重度 / 包@版本 / 类型 / 修复版本 / 来源位置。只用于输出，不参与判定。"""
    def field(obj, key):
        value = obj.get(key) if isinstance(obj, dict) else None
        return value if isinstance(value, (str, list, dict)) else None
    vulnerability = field(match, "vulnerability") or {}
    artifact = field(match, "artifact") or {}
    fix = field(vulnerability, "fix") or {}
    fixed = ",".join(v for v in (field(fix, "versions") or []) if isinstance(v, str)) or "none"
    related = [field(r, "id") for r in (field(match, "relatedVulnerabilities") or []) if isinstance(r, dict)]
    ids = [i for i in [field(vulnerability, "id")] + related if isinstance(i, str)]
    locations = [field(l, "path") for l in (field(artifact, "locations") or []) if isinstance(l, dict)]
    return "  - %s [%s] %s@%s (%s) fix=%s state=%s at %s" % (
        "/".join(dict.fromkeys(ids)) or "?", field(vulnerability, "severity") or "?",
        field(artifact, "name") or "?", field(artifact, "version") or "?", field(artifact, "type") or "?",
        fixed, field(fix, "state") or "?", ",".join(l for l in locations if isinstance(l, str)) or "?")


def main(argv):
    if len(argv) != 2:
        print("用法: dependency-audit-gate.py <grype-report.json>", file=sys.stderr)
        return 2

    try:
        matches = read_matches(argv[1])
        severities = [severity_of(match) for match in matches]
    except ValueError as error:
        print("❌ 依赖漏洞门禁无法验证，按 fail-closed 处理: " + str(error), file=sys.stderr)
        return 2

    blocking = [match for match, severity in zip(matches, severities) if severity in BLOCKING_SEVERITIES]
    if blocking:
        print("❌ 依赖漏洞门禁阻断: Critical/High=" + str(len(blocking)))
        for match in blocking:
            print(describe(match))
        return 1

    print("✅ 依赖漏洞门禁通过: Critical/High=0，已检查 finding=" + str(len(severities)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
