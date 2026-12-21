---

name: executing-plans
description: Use when an approved plan already exists and work should be executed in controlled batches with verification.
---

# Executing Plans

Execute an approved plan in small verified batches without scope drift.

## Workflow

1. Review the plan for contradictions against current code.
2. Execute in small, logical batches.
3. Run targeted verification (`lint`, `typecheck`, relevant tests) after each batch.
4. Report concise factual progress.
5. Stop and ask on blockers instead of guessing.

## Rules

- Do not expand scope unprompted.
- Never skip verification gates.
- Keep relevant docs/contracts synchronized when architectural behavior changes.
