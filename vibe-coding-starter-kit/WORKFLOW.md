# Collaborative Agent Workflow

## Operating model

The human is Product Owner and Tech Lead. Agents collaborate but do not replace human approval.

| Stage | Owner | Output | Approval gate |
|---|---|---|---|
| 1. Product framing | Human + PM | PRD, scope, stories, acceptance criteria | Human approves scope |
| 2. Architecture | SA | Architecture package, API/data contracts, ADRs | Human approves consequential decisions |
| 3. Task planning | PM + SA | Small implementation tasks and dependencies | Human approves plan |
| 4. Implementation | Antigravity / coding agent | Code and focused diff | Human reviews before merge |
| 5. Local support | Continue + Ollama | Explanations, draft edits, debugging help | Human verifies output |
| 6. QA | QA agent | Test evidence, defects, release recommendation | Human decides release |
| 7. Delivery | Human | Merge, deploy, monitor | Human authorizes production |

## Feature loop

1. Select one ready task.
2. Confirm task ID, outcome, acceptance criteria and non-goals.
3. Ask the agent to inspect the relevant repository paths before proposing edits.
4. Review the implementation plan and affected files.
5. Approve the plan. If new architecture or scope is needed, pause and return to PM/SA.
6. Implement on a feature branch in small steps.
7. Run targeted tests after each meaningful change.
8. Ask QA to compare behavior and diff against acceptance criteria.
9. Review code, tests, migration impact, secrets and dependency changes.
10. Merge only after human approval.

## Stop-and-ask conditions

Stop the affected work and request a decision if:
- Requirements conflict or a key business rule is missing.
- The task requires scope expansion.
- Approved architecture must change.
- A database migration may delete, rewrite or expose data.
- Authorization, payment, identity or security behavior changes.
- A new paid service, external data transfer or infrastructure dependency is required.
- A destructive Git, database, account or deployment action is proposed.

## Task hand-off template

```text
Task ID:
Role:
Goal:
Context / source of truth:
In scope:
Out of scope:
Acceptance criteria:
Affected modules:
Approved contracts:
Constraints:
Verification required:
Risks / assumptions:
Approval status:
```

## Implementation prompt template

```text
Read AGENTS.md and AI-AGENT-RULES.md plus the relevant role prompt.
Inspect the repository and the exact files involved before editing.
Implement only Task [ID] and its approved acceptance criteria.
First return a short plan with files to change, risks and tests.
Wait for approval before edits.
After approval, make the smallest coherent diff.
Run relevant tests/checks and report exact commands and results.
Do not claim checks passed unless they ran and passed.
Do not modify unrelated files or perform destructive actions.
```

## Review checklist

- [ ] Change maps to approved task and acceptance criteria.
- [ ] No unrelated refactor or scope expansion.
- [ ] Authorization and validation are server-side.
- [ ] Data integrity and migration impact reviewed.
- [ ] Errors, loading and empty states handled.
- [ ] Tests cover success and important failure paths.
- [ ] Lint, typecheck, build and relevant tests checked.
- [ ] No secrets or sensitive data in diff/logs.
- [ ] Dependency additions justified and cost disclosed.
- [ ] Human approved merge/release.

## Definition of Done

A task is Done only when implementation is reviewed, acceptance criteria are evidenced, relevant checks are reported, known limitations are recorded, and required human approvals are complete. "Code written" is not the same as "Done".
