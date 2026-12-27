#!/usr/bin/env python3
"""App 链接文件模板与填充脚本的单测。只用标准库：python3 web/share/tests/test_aasa.py

- 模板是合法 JSON（占位符在字符串里），只有一个 appID，且含 docs/release/AASA.md 的每条路径；
- 设置环境变量 CHEIN_APP_AASA_MD 指向 chein-app 的 docs/release/AASA.md 时，再直接对照原文；
- 填充：变量缺失或格式不对就失败、不写文件；成功时占位符被替换、JSON 合法；
- 仓库里不出现任何十位 Team ID 形态的 appID；
- RELEASE.md 的服务器示例和 core.js 路由覆盖每条路径。
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
SHARE = HERE.parent
ROOT = SHARE.parents[1]
TEMPLATE = SHARE / ".well-known" / "apple-app-site-association.template"
FIXTURE = HERE / "fixtures" / "aasa-md-components.txt"
RELEASE = ROOT / "docs" / "delivery" / "share-pages" / "RELEASE.md"
TOOL = SHARE / "tools" / "build_aasa.py"

sys.path.insert(0, str(SHARE / "tools"))
import build_aasa  # noqa: E402

FAKE_TEAM = "ABCDE12345"


def components_of(doc):
    return [c["/"] + (" ?" + ",".join(sorted(c["?"])) if "?" in c else "") for c in doc["applinks"]["details"][0]["components"]]


def fixture_lines():
    return [line for line in FIXTURE.read_text(encoding="utf-8").splitlines() if line and not line.startswith("#")]


class TemplateTest(unittest.TestCase):
    def setUp(self):
        self.text = TEMPLATE.read_text(encoding="utf-8")
        self.doc = json.loads(self.text)

    def test_template_is_json_with_one_placeholder_app_id(self):
        self.assertEqual(self.text.count("__APPLE_TEAM_ID__"), 1)
        self.assertEqual(self.doc["applinks"]["details"][0]["appIDs"], ["__APPLE_TEAM_ID__.com.chengyinhub.chengyinApp"])

    def test_every_aasa_md_path_is_present_in_order(self):
        self.assertEqual(components_of(self.doc), fixture_lines())
        self.assertEqual(len(fixture_lines()), 40)

    def test_against_app_repo_aasa_md_when_available(self):
        source = os.environ.get("CHEIN_APP_AASA_MD")
        if not source:
            self.skipTest("CHEIN_APP_AASA_MD 未设置")
        md = Path(source).read_text(encoding="utf-8")
        block = re.search(r"```json\n(.*?)```", md, re.S).group(1)
        original = json.loads(block)
        self.assertEqual(components_of(self.doc), components_of(original))
        self.assertEqual(self.doc["applinks"]["details"][0]["components"], original["applinks"]["details"][0]["components"])

    def test_no_real_team_id_in_share_files_or_release_doc(self):
        pattern = re.compile(r"\b[A-Z0-9]{10}\.com\.chengyinhub\.chengyinApp")
        files = [p for p in SHARE.rglob("*") if p.is_file() and p.suffix not in (".png", ".jpg")]
        if RELEASE.exists():
            files.append(RELEASE)
        for path in files:
            text = path.read_text(encoding="utf-8", errors="ignore")
            for match in pattern.findall(text):
                self.assertEqual(match.split(".")[0], FAKE_TEAM, "%s 含 Team ID 形态的 appID" % path)


class BuildTest(unittest.TestCase):
    def setUp(self):
        self.text = TEMPLATE.read_text(encoding="utf-8")

    def test_fills_placeholder_and_stays_valid_json(self):
        out = build_aasa.build(self.text, FAKE_TEAM)
        self.assertNotIn("__APPLE_TEAM_ID__", out)
        doc = json.loads(out)
        self.assertEqual(doc["applinks"]["details"][0]["appIDs"], [FAKE_TEAM + ".com.chengyinhub.chengyinApp"])
        self.assertEqual(components_of(doc), fixture_lines())
        self.assertLess(len(out.encode("utf-8")), 128 * 1024)

    def test_missing_or_bad_variable_fails(self):
        for bad in ("", "abc", "ABCDE1234", "ABCDE123456", "abcde12345", 'ABCDE1234"'):
            with self.assertRaises(build_aasa.BuildError, msg=bad):
                build_aasa.build(self.text, bad)

    def test_broken_template_fails(self):
        with self.assertRaises(build_aasa.BuildError):
            build_aasa.build(self.text.replace("__APPLE_TEAM_ID__", "X"), FAKE_TEAM)
        with self.assertRaises(build_aasa.BuildError):
            build_aasa.build(self.text[:-5], FAKE_TEAM)

    def run_tool(self, env_team, out):
        env = {k: v for k, v in os.environ.items() if k != "APPLE_TEAM_ID"}
        if env_team is not None:
            env["APPLE_TEAM_ID"] = env_team
        return subprocess.run([sys.executable, "-I", str(TOOL), "--out", str(out)], env=env, capture_output=True, text=True)

    def test_cli_without_variable_exits_nonzero_and_writes_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / ".well-known" / "apple-app-site-association"
            result = self.run_tool(None, out)
            self.assertEqual(result.returncode, 1)
            self.assertIn("APPLE_TEAM_ID", result.stderr)
            self.assertFalse(out.exists())

    def test_cli_with_variable_writes_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / ".well-known" / "apple-app-site-association"
            result = self.run_tool(FAKE_TEAM, out)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(json.loads(out.read_text(encoding="utf-8"))["applinks"]["details"][0]["appIDs"][0], FAKE_TEAM + ".com.chengyinhub.chengyinApp")

    def test_cli_refuses_output_inside_repo(self):
        result = self.run_tool(FAKE_TEAM, SHARE / ".well-known" / "apple-app-site-association")
        self.assertEqual(result.returncode, 2)
        self.assertFalse((SHARE / ".well-known" / "apple-app-site-association").exists())


class CoverageTest(unittest.TestCase):
    def setUp(self):
        self.paths = [line.split(" ")[0] for line in fixture_lines()]

    def test_release_snippet_names_every_path(self):
        text = RELEASE.read_text(encoding="utf-8")
        snippet = re.search(r"```nginx\n(.*?)```", text, re.S).group(1)
        for path in self.paths:
            if path.endswith("/*"):
                self.assertIn("location ^~ " + path[:-1] + " ", snippet, path)
            else:
                self.assertRegex(snippet, r"location = " + re.escape(path) + r" \{", path)

    def test_router_claims_every_path(self):
        script = (
            "const c=require(process.argv[1]);const bad=JSON.parse(process.argv[2])"
            ".map(p=>p.endsWith('/*')?p.slice(0,-1)+'7':p).filter(p=>!c.claims(p));"
            "process.stdout.write(JSON.stringify(bad));"
        )
        result = subprocess.run(["node", "-e", script, str(SHARE / "_share" / "core.js"), json.dumps(self.paths)],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
