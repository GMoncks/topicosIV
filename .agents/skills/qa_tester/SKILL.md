---
name: qa_tester
description: Use this skill to execute the tests described in TESTS.md, either the complete suite or a specific category, and record the results.
---

# QA Tester Skill

This skill is the execution engine and result recorder for tests in the MIST project. It is responsible for triggering the actual configured runners (`pytest`, `vitest`, `playwright`), capturing their objective results, and persisting them atomically in the [`resultados.json`] file.

---

## 1. Responsibilities and Permissions

- **Read-Only Permission**: [`TESTS.md`] — this skill never modifies the test catalog.
- **Atomic Write Permission**: [`resultados.json`] (also protected by file lock — see section 4).
- **Mandatory Real Execution**: The skill **must invoke the real runner** indicated in the `Runner` field via the command present in `Comando:`. It is strictly prohibited to deduce or infer whether a test passes or fails by reading the source code alone.
- **Handling Planned Tests**: Tests with `Status: planned` or without a defined command are silently treated as `pending`, **never** as `fail`.

---

## 2. Invocation Modes

The skill operates under three execution modes:

1. **Complete Mode**:
   - Traverses all tests in [`TESTS.md`].
   - Groups execution by runner type (`pytest`, `vitest`, `playwright`) to optimize time and minimize context and environment switching.
2. **Category Mode**:
   - Executes strictly tests belonging to the specified category (e.g., `Unitary`, `Integration`, `E2E / Full System`, `Regression`, `Smoke`).
3. **Point Validation Mode (Dry-run / Validation)**:
   - Triggered by the `qa_writer` skill to validate a specific test by its `<ID>`, either to promote it from `planned` to `implemented` (first execution without infrastructure error) or from `implemented` to `approved` (execution returning `pass`).
   - In this mode, the generated result is written with the attribute `"origem": "validation"` (different from the default `"origem": "execution"`).

---

## 3. Result Normalization and Schema

Results from all runners are normalized to the unique structure in `resultados.json`:

```json
{
  "<test-id>": {
    "runner": "<runner-name>",
    "historico": [
      {
        "run_id": "<ISO 8601 timestamp>",
        "status": "pass | fail | pending",
        "duracao_ms": 0,
        "erro": null,
        "origem": "execution | validation"
      }
    ]
  }
}
```

### FIFO History Rule (Last 10 Executions)
- For each test (`<test-id>`), the `historico` key maintains a chronological list of the last **10** executions.
- The most recent execution is always placed at the last position in the list.
- Upon reaching the **11th** execution, the oldest one is discarded (FIFO).

---

## 4. Atomic Write Guarantee and Concurrency Control

To prevent data corruption, race conditions, or silent update loss (*lost update*) when multiple adapter executions overlap — for example, a point validation triggered by `qa_writer` coinciding with a complete or category execution already in progress:

1. **Lock Acquisition**: before starting the read-merge-write cycle, the skill acquires an exclusive file lock (e.g., `resultados.json.lock`) for this operation. A second execution that attempts to write while the lock is active waits for release (or fails fast, signaling a new attempt).
2. The current data from `resultados.json` is loaded into memory and merged with the new entries.
3. The consolidated JSON payload is written to a temporary file in the same directory (e.g., `res_XXXXXX.tmp`).
4. The temporary file replaces the original `resultados.json` via an OS atomic rename operation (`os.replace`).
5. **Lock Release**: the lock is released as soon as the rename is complete — including in case of error (equivalent to a `finally` block) — to never leave the lock locked and block future executions.

> Note: even with low collision probability in local/solo usage, the lock is maintained as a cheap precaution against silent result loss — the wait cost is irrelevant given the execution volume of this project.

---

## 5. Helper Adapter Script

To ensure the normalization, atomicity, and concurrency control described above, the skill relies on the utility script [`runner_adapter.py`](./scripts/runner_adapter.py):

### Adapter Usage Examples:

```bash
# Complete execution of all tests
python .agents/skills/qa_tester/scripts/runner_adapter.py

# Execution of only Smoke category tests
python .agents/skills/qa_tester/scripts/runner_adapter.py --categoria "Smoke"

# Point validation of a single test (triggered by qa_writer)
python .agents/skills/qa_tester/scripts/runner_adapter.py --id "SMOKE-HEALTH-01" --origem "validacao"
```

