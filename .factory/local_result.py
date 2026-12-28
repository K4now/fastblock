"""Return a local worker's verdict and usage without echoing its tool transcript."""
import json
import subprocess
import sys


def main():
    answer = ""
    failed = False
    completed = False
    with subprocess.Popen(["codex", "exec", "--json", *sys.argv[1:]], stdout=subprocess.PIPE) as process:
        for line in process.stdout:
            try:
                event = json.loads(line)
            except ValueError:
                failed = True
                continue
            kind = event.get("type")
            if kind == "item.completed":
                item = event["item"]
                if item.get("type") == "agent_message":
                    answer = item["text"]
            elif kind == "turn.failed":
                failed = True
            elif kind == "turn.completed":
                completed = True
                usage = event.get("usage") or {}
                print("Токены · ввод {} · из них из кэша {} · вывод {}".format(
                    usage.get("input_tokens", "?"), usage.get("cached_input_tokens", "?"),
                    usage.get("output_tokens", "?")), file=sys.stderr)
    if process.returncode or failed or not completed or not answer.strip():
        print("Нет подтверждённого ответа агента. Проверь исходный запуск.", file=sys.stderr)
        return process.returncode or 1
    print(answer)
    return 0


if __name__ == "__main__":
    sys.exit(main())
