# Full-Stack Vibe Coding Starter Kit

A collaborative, human-approved AI-agent workflow for full-stack web applications.

## Default environment

- Product owner / Tech Lead: you
- Project coordination and architecture: ChatGPT
- Repository implementation: Google Antigravity
- Local coding assistance: Continue + Ollama (optional)
- Default stack: Next.js App Router, React, TypeScript, Node.js, PostgreSQL, Prisma
- UI: Tailwind CSS + shadcn/ui when appropriate
- Tests: Vitest + Testing Library; Playwright for end-to-end
- Version control: Git + GitHub
- Deployment: Vercel when compatible with the project
- Budget target: $0/month; use local inference and free tiers, accepting their quotas

These are defaults, not mandatory choices. Existing repository decisions and approved project requirements take precedence.

## Files

| File | Purpose |
|---|---|
| `AGENTS.md` | Entry point and shared instructions for coding agents |
| `AI-AGENT-RULES.md` | Non-negotiable engineering and collaboration rules |
| `PROJECT-MANAGER.md` | Product scope, backlog, task decomposition and acceptance criteria |
| `SOFTWARE-ARCHITECT.md` | Architecture proposals, contracts, ADRs and risk analysis |
| `FRONTEND-AGENT.md` | UI implementation, accessibility and client-state rules |
| `BACKEND-AGENT.md` | Server-side business logic, APIs, auth and integrations |
| `DATABASE-AGENT.md` | PostgreSQL, Prisma, migrations, integrity and query design |
| `QA-AGENT.md` | Test strategy, regression, security checks and release gates |
| `WORKFLOW.md` | End-to-end collaboration protocol and hand-off templates |
| `continue-config.yaml` | Example Continue model config for local Ollama assistance |

## Install in a repository

1. Extract this folder into the root of your project, or copy the Markdown files into the existing repository root.
2. Read `AGENTS.md` and adapt only project-specific values.
3. Put `AGENTS.md` and the other Markdown rules under Git version control.
4. Open the repository in Antigravity. Ask it to inspect the existing codebase before making changes.
5. Use `WORKFLOW.md` for each feature: brief → architecture → approval → implementation → tests → review.
6. Do not let an agent overwrite existing project rules without showing the proposed diff and receiving approval.

## First Antigravity prompt

> Read `AGENTS.md`, `AI-AGENT-RULES.md`, and `WORKFLOW.md` first. Inspect this repository without modifying files. Report the current stack, folder structure, scripts, tests, environment-variable names (never values), architecture, existing conventions, and risks. Compare the repository with these rules. Propose a minimal adoption plan. Do not install packages, edit files, run destructive commands, or change architecture until I approve the plan.

## Local Ollama / Continue

The example `continue-config.yaml` is a starting point, not a guaranteed drop-in configuration for every Continue release. Check the current Continue configuration format before importing it. For a modest laptop with 32 GB RAM and integrated graphics, begin with one quantized 7B coding model, a 4K context, and CPU inference. Benchmark before increasing context or enabling GPU acceleration.

Never expose Ollama's local API publicly. A deployed Vercel application cannot call your laptop's `localhost`; production AI requests need a server-side hosted provider or a separately secured AI service.

## Working agreements

- Agents propose; the human approves consequential decisions.
- One feature branch per task; never commit directly to `main`.
- Small, reviewable diffs; no broad refactors bundled with feature work.
- Tests and evidence are required before marking work complete.
- Never claim a test, build, migration, deployment, or review succeeded unless it actually ran and passed.
- Keep secrets out of prompts, logs, screenshots, commits and client bundles.
