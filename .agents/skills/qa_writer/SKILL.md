---
name: qa_writer
description: Use this skill to create or update TESTS.md entries whenever a new feature is developed, a test needs to be added/reviewed, or a fixed bug needs to become a regression case.
---

# QA Writer Skill

This skill acts as the author and technical curator of the MIST project's test catalog (`TESTS.md`). It ensures that any new behavior, requirement, or bug fix is documented under the test pyramid taxonomy.

---

## 1. Responsibilities and Permissions

- **Read and Write Permission**: [`TESTS.md`].
- **Read-Only Permission**: [`resultados.json`] — used to analyze recurring failures, evaluate stability, and select tests to transform into regression cases. Writing to this file (including during dry-run validations triggered by this skill) is protected by a file lock, implemented and managed by the `qa_tester` skill — this skill does not need to manage this directly.
- **Execution Isolation**: This skill **NEVER** runs tests directly. It has no tools or authorization to invoke runners (`pytest`, `vitest`, `playwright`, etc.).
- **Mandatory Incremental Editing**: When adding or editing a test, change **strictly** the relevant section/block (navigating the hierarchy `##`, `###`, `####`). **Never** overwrite the entire `TESTS.md` file after its initial creation.

---

## 2. Standard Test Structure

Each new test added must strictly follow the structure below:

```markdown
#### <ID> — <short title>
- Priority: P0 | P1 | P2
- Status: planned | implemented | approved | review
- Runner: <name of a runner from the "Registered runners" section>
- Command: `<exact command>`   (leave empty while status = planned)
- Prerequisites: <state required before execution>
- Steps:
  - Given <initial context>
  - When <action taken>
  - Then <observable expected result>
- Expected result: <objective acceptance criterion>
- Traceability: <related feature, requirement, file, or commit>
- Notes: <optional — e.g., context for a transition to "review">
```

**Fields additionally required only for Regression tests:**
```markdown
- Root cause: <summary of the root cause of the fixed defect>
- Original reproduction: <steps as the bug was originally observed>
- Related PR/Commit: <link or identifier>
```

### ID Naming Convention
- **Unit tests**: `<DOMAIN>-UNIT-<NUMBER>` (e.g., `AUTH-UNIT-02`, `FRONT-UNIT-03`)
- **Integration**: `<DOMAIN>-INT-<NUMBER>` (e.g., `GATEWAY-INT-02`, `STORE-LIB-INT-02`)
- **E2E / Full system**: `E2E-<DOMAIN/FLOW>-<NUMBER>` (e.g., `E2E-BUY-01`, `E2E-CHAT-01`)
- **Regression**: `REG-<DOMAIN>-<NUMBER>` (e.g., `REG-FRONT-02`, `REG-AUTH-01`)
- **Smoke**: `SMOKE-<DOMAIN/AREA>-<NUMBER>` (e.g., `SMOKE-HEALTH-02`)

### Numbering Rule

When assigning the `<NUMBER>` of a new ID, scan all existing IDs with that same prefix (category + domain) — including those that already existed in `TESTS.md` **and** those that were created earlier **during the same execution** — take the highest number found and increment sequentially. Never number based solely on the file state before the start of the current execution: this avoids ID collisions when multiple tests of the same domain are created in a single round, such as in batch scan mode (section 6).

---

## 3. Test Pyramid Categories

1. **Unit**: Isolated test of a function, class, method, or React component without coupling to external services or a real database.
2. **Integration**: Verification of communication between multiple internal components (e.g., Gateway validating a token and forwarding to Auth, or Store calling Library via HTTP).
3. **E2E / Full system**: Complete user flow from start to end using real browsers and integrated Docker environment.
4. **Regression**: Cases originating from reported defects or fixed bugs. Every resolved bug must be accompanied by a regression case here.
5. **Smoke**: Lean and critical set of tests for rapid system sanity validation after deploys or builds.

---

## 4. Status Transition Rules

1. **Test Creation**:
   - Every test must be created with `Status: planned` and the `Command:` field empty.
   - The runner selected in the `Runner:` field must appear in the `## Registered runners` section. If a new type of runner is adopted in the stack, add it to the registered runners list first before referencing it.

2. **Transition to `implemented`**:
   - This only means the test command exists and runs mechanically without infrastructure errors (environment configured, command resolves, execution reaches the end) — **it does not** imply that the test assertion necessarily passes.
   - Before making this transition, invoke the `qa_tester` skill in **point validation mode (dry-run)** specifying the `<ID>`.
   - This validation generates a record in `resultados.json` marked with `"origin": "validation"`.
   - If the execution occurs without infrastructure errors, fill in `Command: <exact command>` and change `Status:` to `implemented`.

3. **Transition to `approved`**:
   - This means the test, in addition to running mechanically, actually passed its assertion (pass result returned by the runner).
   - An `implemented` test transitions to `approved` as soon as a validation (dry-run or regular execution via `qa_tester`) returns `pass`.

4. **Transition to `review`**:
   - Used in two scenarios:
     - **(a) Validation failure**: the dry-run validation fails — whether due to infrastructure/config errors (incorrect command, missing environment) or genuine assertion failure. Log the error context in the `Notes` field, referencing the corresponding `run_id` in `resultados.json`.
     - **(b) Suspected obsolescence**: integrity check (section 6) detects that an `implemented`/`approved` test is no longer valid (e.g., the `Command` no longer resolves to an existing file/function/route).
   - A test in `review` is **never** automatically deleted by this skill. The decision to fix, revert to `planned`, or remove permanently is always human.

---

## 5. Step-by-Step Workflow

1. **Context Reading**:
   - Read the section in `TESTS.md` corresponding to the intended category.
   - If creating a **Regression** test, verify that the request contains the minimum required fields (Root cause, Original reproduction, Related PR/Commit — section 2). **If any field is missing or ambiguous, ask the requester before creating the test** — never infer or reconstruct this data from memory. Also consult `resultados.json` for related failure history.
2. **Incremental Insertion**:
   - Locate the correct subsection (`### <Feature>`) or create a new one if it doesn't exist.
   - Add the `#### <ID> — <short title>` block preserving indentation and required fields.
3. **Transition Validation**:
   - If the test already has automated code ready, invoke `qa_tester` for point validation (`dry-run`) with `"origin": "validation"`.
   - Update `Status` and `Command` according to the response (see section 4).

---

## 6. Batch Scan Mode (Addendum)

**Objective**: identify coverage gaps (eligible functionalities without tests) and, complementarily, check the integrity of already cataloged tests — without ever writing new content to `TESTS.md` without explicit human approval.

### Invocation Parameters

- **`scope`** (mandatory — no silent default value):
  - name of a specific functionality/module (e.g., `"game library"`)
  - a pyramid category (e.g., `"regression"`)
  - `"diff"` — only what has changed since the last scan
  - `"full system"` — only accepted when explicitly stated by the requester; never inferred from a generic request like "check what's missing" and never the default behavior.
- **`rigor`** (optional, default: `shallow`):
  - `shallow` — checks if each eligible functionality has at least one test per relevant pyramid category.
  - `standard` — includes obvious edge cases (empty, null, boundary).
  - `deep` — also considers interactions between functionalities and error/security scenarios.

If `scope` is not provided, the skill **must not** assume "full system" — it should ask which scope to use, or fall back to the immediate module/context of the ongoing work.

### Eligibility Criterion (Allowlist)

Only paths/patterns explicitly listed in a permission list — maintained and reviewed by you — enter the scan (e.g., route directories, services, components with user interaction). Configuration files, generated code, test files, and trivial utilities are excluded by default, even when technically within the provided `scope`.

### Flow — Gap Detection

1. **Reading**: the skill scans the entire `TESTS.md` within the defined scope and traverses eligible paths from the allowlist, collecting routes, components, services, and exported functions relevant to the chosen `rigor`.
2. **Detection**: compares what was found with sections already existing in `TESTS.md`, matching by **module/route name** (stable key — never by free text from titles, to avoid creating duplicate sections for the same concept). For each eligible functionality without a corresponding `#### <ID> — …` block, generates a **proposal** for the gap containing: name/path, suggested category, and suggested ID (following the Numbering Rule from section 2).
3. **Human approval**: the skill presents the complete list of proposed gaps for your approval. **No new block is inserted into `TESTS.md` without explicit confirmation.**
4. **Point insertion**: after approval, each approved gap is inserted via incremental edit (never full rewrite), following the Standard Test Format (section 2), with `Status: planned`.

### Flow — Integrity Check

Within the same scope, for each test already `implemented` or `approved`, the skill verifies whether the referenced `Command` still resolves (file/function/route still exists). If it no longer resolves, the test is moved to `Status: review`, with a `Note` indicating the reason (e.g., "command no longer resolves — possible refactoring or removal"). Unlike new gap insertion, this transition **does not** require prior approval — it is a defensive signal about an existing test, not new content creation.

### Recording

At the end of execution, the skill generates a summary indicating: how many gaps were proposed and approved (with created IDs), and how many existing tests were flagged for review by the integrity check.

**Characteristics**:
- New content creation is always conditioned on human approval; `review` flagging by integrity check is automatic, as it is defensive and non-destructive.
- 100% additive/incremental: no existing section is removed or rewritten by this skill.
