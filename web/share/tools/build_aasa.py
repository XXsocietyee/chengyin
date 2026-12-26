#!/usr/bin/env python3
"""发布时生成 apple-app-site-association：用环境变量 APPLE_TEAM_ID 填模板占位，校验 JSON 后写到 --out。

用法：APPLE_TEAM_ID=<十位 Team ID> python3 web/share/tools/build_aasa.py --out <发布目录>/.well-known/apple-app-site-association

真实 Team ID 只在发布机的环境变量里出现，不写进本仓库；--out 不得指向仓库内。
只用标准库。
"""
import argparse
import json
import os
import re
import sys
from pathlib import Path

PLACEHOLDER = "__APPLE_TEAM_ID__"
BUNDLE_ID = "com.chengyinhub.chengyinApp"
TEAM_ID_RE = re.compile(r"^[A-Z0-9]{10}$")
MAX_BYTES = 128 * 1024
HERE = Path(__file__).resolve().parent
TEMPLATE = HERE.parent / ".well-known" / "apple-app-site-association.template"
REPO_ROOT = HERE.parents[2]


class BuildError(Exception):
    pass


def build(template_text, team_id):
    """返回填好的 JSON 文本；任何不合规都抛 BuildError。"""
    if not team_id:
        raise BuildError("缺少环境变量 APPLE_TEAM_ID")
    if not TEAM_ID_RE.match(team_id):
        raise BuildError("APPLE_TEAM_ID 不是十位大写字母或数字")
    if template_text.count(PLACEHOLDER) != 1:
        raise BuildError("模板里的占位符应恰好出现一次")
    filled = template_text.replace(PLACEHOLDER, team_id)
    try:
        doc = json.loads(filled)
    except ValueError as exc:
        raise BuildError("模板不是合法 JSON: %s" % exc) from None
    details = (doc.get("applinks") or {}).get("details")
    if not isinstance(details, list) or len(details) != 1:
        raise BuildError("applinks.details 应只有一项")
    if details[0].get("appIDs") != [team_id + "." + BUNDLE_ID]:
        raise BuildError("appIDs 应只有 <Team ID>." + BUNDLE_ID)
    components = details[0].get("components")
    if not isinstance(components, list) or not components:
        raise BuildError("components 为空")
    for item in components:
        path = item.get("/") if isinstance(item, dict) else None
        if not isinstance(path, str) or not path.startswith("/") or path == "/":
            raise BuildError("components 里有不合规的路径: %r" % (path,))
    out = json.dumps(doc, ensure_ascii=False, indent=2) + "\n"
    if len(out.encode("utf-8")) > MAX_BYTES:
        raise BuildError("生成的文件超过 128 KB")
    return out


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", required=True, help="输出文件（发布目录里，不在本仓库内）")
    parser.add_argument("--template", default=str(TEMPLATE))
    args = parser.parse_args(argv)
    out_path = Path(args.out).resolve()
    if out_path == REPO_ROOT or REPO_ROOT in out_path.parents:
        print("build_aasa: --out 不能在仓库内，真实 Team ID 不进仓库", file=sys.stderr)
        return 2
    try:
        text = build(Path(args.template).read_text(encoding="utf-8"), os.environ.get("APPLE_TEAM_ID", "").strip())
    except BuildError as exc:
        print("build_aasa: %s" % exc, file=sys.stderr)
        return 1
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(text, encoding="utf-8")
    print("build_aasa: 已写入 %s（%d 字节）" % (out_path, len(text.encode("utf-8"))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
