#!/usr/bin/env python3
"""
runner_adapter.py — Test execution adapter for qa_tester in the MIST project.

Features:
1. Parses TESTS.md to extract tests and their metadata.
2. Runs real tests via subprocess for pytest, vitest, and playwright.
3. Normalizes each runner's output to the common results.json schema.
4. Applies atomic writing (temp file + rename).
5. Maintains a FIFO history of the last 10 executions per test ID.
"""

import sys
import os
import re
import json
import time
import tempfile
import datetime
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[4]
TESTS_MD_PATH = ROOT_DIR / "TESTS.md"
RESULTADOS_JSON_PATH = ROOT_DIR / "resultados.json"


def parse_tests_md(category_filter=None, test_id_filter=None):
    if not TESTS_MD_PATH.exists():
        raise FileNotFoundError(f"File not found: {TESTS_MD_PATH}")

    content = TESTS_MD_PATH.read_text(encoding="utf-8")
    lines = content.splitlines()

    tests = []
    current_category = None
    current_feature = None
    current_test = None

    category_regex = re.compile(r"^##\s+(?!Runners registrados)(.+)$")
    feature_regex = re.compile(r"^###\s+(.+)$")
    test_header_regex = re.compile(r"^####\s+([A-Za-z0-9_\-]+)\s+—\s+(.+)$")

    for line in lines:
        cat_match = category_regex.match(line)
        if cat_match:
            current_category = cat_match.group(1).strip()
            continue

        feat_match = feature_regex.match(line)
        if feat_match:
            current_feature = feat_match.group(1).strip()
            continue

        test_match = test_header_regex.match(line)
        if test_match:
            if current_test:
                tests.append(current_test)
            test_id = test_match.group(1).strip()
            title = test_match.group(2).strip()
            current_test = {
                "id": test_id,
                "title": title,
                "categoria": current_category,
                "funcionalidade": current_feature,
                "prioridade": "P1",
                "status": "planejado",
                "runner": "pytest",
                "comando": ""
            }
            continue

        if current_test:
            if line.strip().startswith("- Prioridade:"):
                current_test["prioridade"] = line.split(":", 1)[1].strip()
            elif line.strip().startswith("- Status:"):
                current_test["status"] = line.split(":", 1)[1].strip()
            elif line.strip().startswith("- Runner:"):
                current_test["runner"] = line.split(":", 1)[1].strip()
            elif line.strip().startswith("- Comando:"):
                cmd_raw = line.split(":", 1)[1].strip()
                current_test["comando"] = cmd_raw.strip("`").strip()

    if current_test:
        tests.append(current_test)

    # Filtering
    filtered = []
    for t in tests:
        if test_id_filter and t["id"].lower() != test_id_filter.lower():
            continue
        if category_filter and t["categoria"].lower() != category_filter.lower():
            continue
        filtered.append(t)

    return filtered


def run_command(command, runner_name, cwd=ROOT_DIR):
    start_time = time.perf_counter()
    env = os.environ.copy()
    venv_bin = ROOT_DIR / ".venv" / ("Scripts" if os.name == "nt" else "bin")
    if venv_bin.exists():
        env["PATH"] = str(venv_bin) + os.pathsep + env.get("PATH", "")

    fnm_dir = Path.home() / ".local/share/fnm/node-versions"
    if fnm_dir.exists():
        for bin_dir in fnm_dir.glob("*/installation/bin"):
            env["PATH"] = str(bin_dir) + os.pathsep + env.get("PATH", "")
            break
    local_bin = Path.home() / ".local/bin"
    if local_bin.exists():
        env["PATH"] = str(local_bin) + os.pathsep + env.get("PATH", "")

    # Inject Node.js 20 into PATH for playwright and vitest tests
    if runner_name in ("playwright", "vitest"):
        nvm_node20_bin = Path.home() / ".nvm/versions/node/v20.20.2/bin"
        if nvm_node20_bin.exists():
            env["PATH"] = str(nvm_node20_bin) + os.pathsep + env.get("PATH", "")

    try:
        proc = subprocess.run(
            command,
            shell=True,
            cwd=cwd,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace"
        )
        duration_ms = int((time.perf_counter() - start_time) * 1000)
        success = (proc.returncode == 0)
        output = proc.stdout + "\n" + proc.stderr
        error_msg = None if success else (proc.stderr.strip() or proc.stdout.strip() or f"Process returned exit code {proc.returncode}")
        return {
            "status": "pass" if success else "fail",
            "duracao_ms": duration_ms,
            "erro": error_msg
        }
    except Exception as exc:
        duration_ms = int((time.perf_counter() - start_time) * 1000)
        return {
            "status": "fail",
            "duracao_ms": duration_ms,
            "erro": str(exc)
        }


def load_resultados():
    if not RESULTADOS_JSON_PATH.exists():
        return {}
    try:
        content = RESULTADOS_JSON_PATH.read_text(encoding="utf-8").strip()
        if not content:
            return {}
        return json.loads(content)
    except Exception:
        return {}


def atomic_save_resultados(data):
    parent_dir = RESULTADOS_JSON_PATH.parent
    fd, temp_file_path = tempfile.mkstemp(dir=parent_dir, prefix="res_", suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")

    # Atomic replacement at OS level
    os.replace(temp_file_path, RESULTADOS_JSON_PATH)


def execute_suite(category=None, test_id=None, origem="execucao"):
    tests = parse_tests_md(category_filter=category, test_id_filter=test_id)
    if not tests:
        print(f"[qa_tester] No tests found matching the criteria (category='{category}', id='{test_id}').")
        return

    resultados = load_resultados()
    run_timestamp = datetime.datetime.now(datetime.timezone.utc).isoformat()

    print(f"[qa_tester] Starting processing of {len(tests)} test(s) [origin={origem}]...")

    for test in tests:
        t_id = test["id"]
        t_runner = test["runner"]
        t_status = test["status"]
        t_cmd = test["comando"]

        if t_id not in resultados:
            resultados[t_id] = {
                "runner": t_runner,
                "historico": []
            }
        else:
            resultados[t_id]["runner"] = t_runner

        if t_status == "planejado" or not t_cmd:
            entry = {
                "run_id": run_timestamp,
                "status": "pending",
                "duracao_ms": 0,
                "erro": None,
                "origem": origem
            }
            print(f" - [{t_id}] PENDING (planned or without automated command)")
        else:
            print(f" - [{t_id}] RUNNING ({t_runner}): `{t_cmd}`")
            exec_res = run_command(t_cmd, t_runner)
            entry = {
                "run_id": run_timestamp,
                "status": exec_res["status"],
                "duracao_ms": exec_res["duracao_ms"],
                "erro": exec_res["erro"],
                "origem": origem
            }
            print(f"   |-> Result: {entry['status'].upper()} in {entry['duracao_ms']}ms")

        # Maintain FIFO history of the last 10 executions
        historico = resultados[t_id].get("historico", [])
        historico.append(entry)
        if len(historico) > 10:
            historico = historico[-10:]
        resultados[t_id]["historico"] = historico

    # Guaranteed atomic write
    atomic_save_resultados(resultados)
    print(f"[qa_tester] Results saved atomically to {RESULTADOS_JSON_PATH}")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Test executor for qa_tester skill")
    parser.add_argument("--categoria", help="Filter by category from TESTS.md")
    parser.add_argument("--id", help="Filter by single test ID")
    parser.add_argument("--origem", default="execucao", choices=["execucao", "validacao"], help="Execution origin")

    args = parser.parse_args()
    execute_suite(category=args.categoria, test_id=args.id, origem=args.origem)
