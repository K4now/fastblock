"""Exercise the team CLI in a disposable repository without running agents or apps."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


FACTORY = Path(__file__).resolve().parent
HUSTLE = (FACTORY / "verify.py").is_file()
STUB = r'''#!/bin/sh
if [ "${0##*/}" = python3 ] && [ "$1" = .factory/local_result.py ]; then
    exec "$PYTHON" "$@"
fi
printf '%s\n' "${0##*/}" "$@" >> "$HOME/args"
if [ "${0##*/}" = codex ]; then
    cat >> "$HOME/prompt"
    echo '{"type":"item.completed","item":{"type":"command_execution","aggregated_output":"RAW_LOG"}}'
    echo '{"type":"item.completed","item":{"type":"file_change","changes":[{"path":"game/main.gd","kind":"add"},{"path":".env","kind":"update"}]}}'
    echo '{"type":"item.completed","item":{"type":"agent_message","text":"verdict"}}'
    if [ "$STUB_STATUS" = 18 ]; then exit 0; fi
    echo '{"type":"turn.completed","usage":{"input_tokens":123,"cached_input_tokens":100,"output_tokens":5}}'
fi
exit "$STUB_STATUS"
'''


class TeamTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        home = Path(temp.name)
        self.root = home / "repo"
        (self.root / ".factory").mkdir(parents=True)
        for file in ("team", "local_result.py"):
            shutil.copy(FACTORY / file, self.root / ".factory")
        shutil.copytree(FACTORY.parent / ".codex/agents", self.root / ".codex/agents")
        self.env = {"PYTHON": sys.executable, "HOME": str(home), "PATH": f"{home}:{os.defpath}"}
        subprocess.run(["git", "init", "-q"], cwd=self.root, env=self.env, check=True)
        self.args = home / "args"
        self.prompt = home / "prompt"
        for name in ("codex", "python3", "node"):
            (home / name).write_text(STUB)
            (home / name).chmod(0o755)

    def team(self, *args, status=0, blocked=False):
        self.args.write_text("")
        self.prompt.write_text("")
        result = subprocess.run(
            [".factory/team", *args], cwd=self.root, env=dict(self.env, STUB_STATUS=str(status)),
            stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=10,
        )
        calls = self.args.read_text().splitlines()
        if "--json" in calls and status == 0:
            self.assertEqual(result.stdout.strip(), "verdict")
            self.assertIn("123", result.stderr)
            self.assertNotIn("RAW_LOG", result.stderr)
        if blocked:
            self.assertNotEqual(result.returncode, 0, args)
            self.assertEqual(calls, [], args)
        else:
            self.assertEqual(result.returncode, status, result.stderr)
        return calls

    def model(self, *args, status=0, model="gpt-6.2-sol", effort="medium"):
        calls = self.team(*args, status=status)
        self.assertEqual(calls[:2], ["codex", "exec"])
        self.assertEqual(calls.count("codex"), 1)
        for flag, value in (("--model", model), ("--effort", effort)):
            self.assertEqual(calls.count(flag), 1)
            self.assertEqual(calls[calls.index(flag) + 1], value)
        self.assertIn(args[-1], self.prompt.read_text())
        return calls

    def test_progress_does_not_store_prompt_or_transcript(self):
        self.model("--task", "live", "--title", "Test task", "planner", "PRIVATE_PROMPT")
        [file] = (self.root / ".git/factory-live").glob("*.json")
        raw = file.read_text()
        for value in ("PRIVATE_PROMPT", "RAW_LOG", ".env", "verdict"):
            self.assertNotIn(value, raw)
        run = json.loads(raw)
        self.assertEqual((run["title"], run["task"], run["status"]), ("Test task", "live", "done"))
        self.assertEqual(run["usage"], {"input": 123, "cached": 100, "output": 5})
        self.assertEqual(run["files"][0]["path"], "game/main.gd")
        self.assertTrue(run["handoffs"])

    def test_chat_selects_one_local_worker(self):
        calls = self.team("chat")
        self.assertEqual(calls[:3], ["codex", "--model", "gpt-6.2-sol"])
        self.assertIn("agents.enabled=false", calls)
        self.assertNotIn("--cloud", calls)

    def test_check_runs_project_verifier_only(self):
        check = ["python3", ".factory/verify.py"] if HUSTLE else ["node", ".factory/verify.cjs"]
        for status in (0, 17):
            self.assertEqual(self.team("check", status=status), check)

    def test_task_is_spent_across_roles_even_on_failure(self):
        for task, status in (("first", 0), ("second", 17)):
            calls = self.model("--task", task, "planner", "plan this", status=status)
            self.assertIn("--no-subagents", calls)
            self.assertIn("--json", calls)
            self.assertIn("shell_tool", calls)
            self.assertIn("plugins", calls)
            self.assertIn("--sandbox", calls)
            self.assertEqual(calls[calls.index("--sandbox") + 1], "read-only")
            self.team("--task", task, "verifier", "another brief", blocked=True)

    def test_invalid_calls_preserve_task_for_approved_builder(self):
        for args in (("planner", ""), ("planner", "  "), ("planner", "brief", "extra"), ("unknown", "brief"),
                     ("builder", "codex/sample", "brief"),
                     ("builder", "--approved", "main", "brief")):
            self.team("--task", "build", *args, blocked=True)
        calls = self.model("--task", "build", "builder", "--approved", "codex/sample", "build this")
        self.assertIn("--cloud", calls)
        prompt = self.prompt.read_text()
        self.assertIn("codex/sample", prompt)
        self.assertIn("K4now/hustle" if HUSTLE else "K4now/fastblock", prompt)

    def test_roles_use_their_own_profiles(self):
        self.model("regression", "cover repeated failures", model="gpt-6-luna", effort="high")
        self.model("--task", "review", "verifier", "check saves", model="gpt-6.3-astra", effort="high")

    def test_interrupted_stream_is_not_a_verdict(self):
        result = subprocess.run(
            [".factory/team", "--task", "lost", "planner", "plan"], cwd=self.root,
            env=dict(self.env, STUB_STATUS="18"), capture_output=True, timeout=10,
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(result.stdout, b"")
        self.team("--task", "lost", "planner", "retry", blocked=True)

    def test_invalid_task_names_do_not_start_agents(self):
        for name in ("", "..", "../test", "x/y", "x" * 81):
            self.team("--task", name, "planner", "plan", blocked=True)


if __name__ == "__main__":
    unittest.main()
