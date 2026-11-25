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
























































