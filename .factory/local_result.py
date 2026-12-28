"""Forward the verdict and write only task metadata to the local Git directory."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import threading
import time
import uuid


STAGES = {"command_execution": "Выполняет команду", "file_change": "Изменяет файлы",
          "mcp_tool_call": "Работает с инструментом", "web_search": "Ищет источники",
          "todo_list": "Уточняет план", "agent_message": "Подготовлен ответ"}
NAMES = {"planner": "Планирование", "verifier": "Независимая проверка",
         "builder": "Задача в Codex Cloud", "regression": "Разбор повторного сбоя"}


def clean(value):
    if re.search(r"(?i)(?:bearer\s|://|@|\b(?:sk-|gh[pousr]_|github_pat_|AKIA)[a-z0-9_-]{8,}|(?:secret|token|key|password|пароль|токен)\s*[:=]|[a-z0-9_-]{38,})", value):
        return ""
    return " ".join(value.split())[:180]


class Progress:
    def __init__(self):
        self.lock = threading.Lock()
        role = os.environ.get("FACTORY_ROLE", "planner")
        stamp = time.time()
        self.cloud = role == "builder"
        self.data = dict(id=uuid.uuid4().hex, role=role, source="cloud" if self.cloud else "local",
                         model=os.environ.get("FACTORY_MODEL", ""), task=clean(os.environ.get("FACTORY_TASK", "")),
                         title=clean(os.environ.get("FACTORY_TITLE", "")) or NAMES[role],
                         started=stamp, updated=stamp, status="running", finished=None, usage=None,
                         files=[], events=[], handoffs=[])
        self.folder = None
        try:
            git = subprocess.check_output(["git", "rev-parse", "--git-common-dir"], text=True).strip()
            folder = Path(git) / "factory-live"
            if not folder.is_symlink():
                folder.mkdir(mode=0o700, exist_ok=True)
                self.folder = folder
        except (OSError, subprocess.SubprocessError):
            pass
        self.note("Запуск Codex Cloud" if self.cloud else "Запуск Codex")
        threading.Thread(target=self.heartbeat, daemon=True).start()

    def heartbeat(self):
        while self.folder:
            time.sleep(15)
            self.save()

    def save(self):
        if not self.folder:
            return
        with self.lock:
            if not self.folder:
                return
            try:
                self.data["heartbeat"] = time.time()
                with tempfile.NamedTemporaryFile(mode="w", dir=self.folder, delete=False) as out:
                    json.dump(self.data, out, ensure_ascii=False)
                os.replace(out.name, self.folder / (self.data["id"] + ".json"))
            except OSError:
                self.folder = None

    def note(self, label):
        stamp = time.time()
        if self.data.get("stage") != label:
            self.data["events"] = self.data["events"][-35:] + [dict(at=stamp, label=label)]
        self.data.update(updated=stamp, stage=label)
        self.save()

    def change(self, change):
        name = change.get("path")
        if not isinstance(name, str) or not name:
            return
        path = Path(name)
        if path.is_absolute():
            try:
                path = path.relative_to(Path.cwd())
            except ValueError:
                return
        if ".." in path.parts or re.search(r"(?i)(^|/)(\.git/|\.env|\.local/|\.npmrc|id_rsa|auth\.json)|secret|credential|\.(key|pem|pfx|p12|keystore)$", str(path)):
            return
        name = clean(path.as_posix())
        if not name:
            return
        kind = change.get("kind")
        file = dict(path=name, kind=kind if kind in ("add", "delete") else "update", at=time.time())
        self.data["files"] = [file] + [e for e in self.data["files"] if e["path"] != name][:149]

    def item(self, item, completed):
        kind = item.get("type")
        if not completed:
            if kind in STAGES and kind != "agent_message":
                self.note(STAGES[kind])
        elif kind == "file_change" and item.get("status", "completed") == "completed":
            for change in item.get("changes", []):
                self.change(change)
            self.note("Правки внесены")
        elif kind == "command_execution":
            self.note("Команда завершена" if item.get("exit_code") == 0 else "Проверяет результат команды")

    def complete(self, ok, answer):
        if ok:
            repo = os.environ.get("FACTORY_REPO", "")
            ref = re.search(r"https://github\.com/"+re.escape(repo)+r"/pull/([1-9][0-9]*)\b", answer)
            if self.cloud and ref:
                self.data["handoffs"].append(dict(to="GitHub · PR №" + ref[1], url=ref[0], at=time.time()))
            recipient = "Основному Codex" if os.environ.get("CODEX_THREAD_ID") else "В терминал"
            self.data["handoffs"].append(dict(to=recipient, at=time.time()))
        self.data.update(status="done" if ok else "failed", finished=time.time())
        self.note("Ответ передан" if ok else "Нет подтверждённого ответа")


def main():
    report = Progress()
    answer = ""
    failed = completed = False
    try:
        with subprocess.Popen(["codex", "exec", "--json", *sys.argv[1:]], stdout=subprocess.PIPE) as process:
            for line in process.stdout:
                try:
                    event = json.loads(line)
                    kind = event["type"]
                    if kind == "turn.started":
                        completed = False
                        answer = ""
                        report.note("В работе")
                    elif kind in ("item.started", "item.completed"):
                        item = event["item"]
                        report.item(item, kind == "item.completed")
                        if kind == "item.completed" and item["type"] == "agent_message":
                            answer = item["text"]
                    elif kind == "turn.failed":
                        failed = True
                    elif kind == "turn.completed":
                        completed = True
                        usage = event.get("usage") or {}
                        if type(usage.get("input_tokens")) is int and type(usage.get("output_tokens")) is int:
                            report.data["usage"] = dict(input=usage["input_tokens"], output=usage["output_tokens"],
                                                        cached=usage.get("cached_input_tokens"))
                        print("Токены · ввод {} · из них из кэша {} · вывод {}".format(
                            usage.get("input_tokens", "?"), usage.get("cached_input_tokens", "?"),
                            usage.get("output_tokens", "?")), file=sys.stderr)
                except (TypeError, KeyError, ValueError, AttributeError):
                    failed = True
        if process.returncode or failed or not completed or not answer.strip():
            report.complete(False, "")
            print("Нет подтверждённого ответа агента. Проверь исходный запуск.", file=sys.stderr)
            return process.returncode or 1
        print(answer, flush=True)
        report.complete(True, answer)
        return 0
    except (OSError, KeyboardInterrupt):
        report.complete(False, "")
        return 1


if __name__ == "__main__":
    sys.exit(main())
