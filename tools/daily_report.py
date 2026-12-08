"""每日巡检。产出送到 reports/、STATUS.md、CHANGELOG.md。

每天真正做的事：
  1. 跑全部测试，记录通过/失败数
  2. 跑一次调度演示，记录代价、拥塞、撕线次数
  3. 与上一份报告对比，判定改善或退步
  4. 统计源码行数与遗留标记数量

这不是给提交记录凑数。数值退步时它会在 STATUS.md 里标红，
这正是连续记录的意义 —— 出问题时能一眼看到是哪天退的。
"""

import json
import re
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPORTS = ROOT / "reports"
BEIJING = timezone(timedelta(hours=8))


def run_tests() -> dict:
    proc = subprocess.run(
        [sys.executable, "-m", "pytest", "--tb=no", "-q"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    text = proc.stdout + proc.stderr
    passed = int(m.group(1)) if (m := re.search(r"(\d+) passed", text)) else 0
    failed = int(m.group(1)) if (m := re.search(r"(\d+) failed", text)) else 0
    errors = int(m.group(1)) if (m := re.search(r"(\d+) error", text)) else 0
    return {
        "passed": passed,
        "failed": failed,
        "errors": errors,
        "exit_code": proc.returncode,
    }


def run_demo() -> dict:
    sys.path.insert(0, str(ROOT))
    from router.demo import build_case
    from router.scheduler import Scheduler

    grid, nets = build_case()
    result = Scheduler(grid, max_rounds=5).route(nets)
    final = result["final"]
    return {
        "nets": len(nets),
        "rounds": result["rounds"],
        "stop_reason": result["stop_reason"],
        "length": final.get("length", 0),
        "overflow": final.get("overflow", 0),
        "unrouted": final.get("unrouted", 0),
        "cost": final.get("total", 0),
        "ripped": sum(result["ripped"].values()),
    }


def scan_source() -> dict:
    files = list((ROOT / "router").rglob("*.py")) + list((ROOT / "tests").rglob("*.py"))
    lines = 0
    marks = 0
    for path in files:
        text = path.read_text(encoding="utf-8")
        lines += len([ln for ln in text.splitlines() if ln.strip()])
        marks += len(re.findall(r"\b(TODO|FIXME|XXX)\b", text))
    return {"py_files": len(files), "py_lines": lines, "open_marks": marks}


def previous_report(today: str) -> dict | None:
    if not REPORTS.exists():
        return None
    snaps = sorted(p for p in REPORTS.glob("*.json") if p.stem != "latest")
    earlier = [p for p in snaps if p.stem < today]
    if not earlier:
        return None
    return json.loads(earlier[-1].read_text(encoding="utf-8"))


def verdict(now: dict, prev: dict | None) -> str:
    if prev is None:
        return "baseline"
    if now["tests"]["failed"] > prev["tests"]["failed"]:
        return "regressed"
    if now["demo"]["cost"] > prev["demo"]["cost"]:
        return "regressed"
    if now["demo"]["cost"] < prev["demo"]["cost"]:
        return "improved"
    return "steady"


def rewrite_status(all_snaps: list[dict]) -> None:
    rows = [
        "| 日期 | 测试通过 | 失败 | 调度代价 | 拥塞 | 未布通 | 撕线 | 判定 |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for snap in all_snaps[-21:]:
        rows.append(
            "| {date} | {passed} | {failed} | {cost} | {overflow} | {unrouted} | {ripped} | {verdict} |".format(
                date=snap["date"],
                passed=snap["tests"]["passed"],
                failed=snap["tests"]["failed"],
                cost=snap["demo"]["cost"],
                overflow=snap["demo"]["overflow"],
                unrouted=snap["demo"]["unrouted"],
                ripped=snap["demo"]["ripped"],
                verdict=snap["verdict"],
            )
        )
    body = (
        "# 状态\n\n"
        "每日由 CI 跑测试并记录调度指标。`regressed` 表示相比前一天退步，需要当天排查。\n\n"
        + "\n".join(rows)
        + "\n\n最近一次更新："
        + all_snaps[-1]["date"]
        + "\n"
    )
    (ROOT / "STATUS.md").write_text(body, encoding="utf-8")


def append_changelog(snap: dict) -> None:
    path = ROOT / "CHANGELOG.md"
    head = "# 变更记录\n\n日期 | 内容 | 判定\n---|---|---\n"
    if not path.exists():
        path.write_text(head, encoding="utf-8")
    line = (
        f"{snap['date']} | 测试 {snap['tests']['passed']} 通过 / "
        f"{snap['tests']['failed']} 失败，调度代价 {snap['demo']['cost']}，"
        f"源码 {snap['source']['py_lines']} 行 | {snap['verdict']}\n"
    )
    with path.open("a", encoding="utf-8") as fh:
        fh.write(line)


def main() -> None:
    REPORTS.mkdir(exist_ok=True)
    today = datetime.now(BEIJING).strftime("%Y-%m-%d")

    snap = {
        "date": today,
        "generated_at": datetime.now(BEIJING).isoformat(timespec="seconds"),
        "tests": run_tests(),
        "demo": run_demo(),
        "source": scan_source(),
    }
    snap["verdict"] = verdict(snap, previous_report(today))

    (REPORTS / f"{today}.json").write_text(
        json.dumps(snap, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (REPORTS / "latest.json").write_text(
        json.dumps(snap, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    snaps = []
    for path in sorted(REPORTS.glob("*.json")):
        if path.stem == "latest":
            continue
        snaps.append(json.loads(path.read_text(encoding="utf-8")))

    rewrite_status(snaps)
    append_changelog(snap)

    print(json.dumps(snap, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
