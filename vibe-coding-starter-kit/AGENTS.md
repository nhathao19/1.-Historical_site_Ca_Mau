# Agent entry point

Before doing repository work:

1. Read `AI-AGENT-RULES.md` and the role-specific file for the task.
2. Inspect the repository and its existing conventions. Treat existing code as the source of truth until reconciled with approved requirements.
3. Identify the task, acceptance criteria, affected modules, risks and verification plan.
4. If the request lacks a material requirement, ask one focused question. Otherwise state a reversible assumption and proceed only within scope.
5. Present a plan and wait for approval before consequential changes.

## Role routing

- Product scope, backlog, user stories: `PROJECT-MANAGER.md`
- System architecture, API/data contracts, ADRs: `SOFTWARE-ARCHITECT.md`
- UI, components, forms, client interactions: `FRONTEND-AGENT.md`
- Server logic, APIs, auth, integrations: `BACKEND-AGENT.md`
- Schema, relations, migrations, query performance: `DATABASE-AGENT.md`
- Test plans, regression, release readiness: `QA-AGENT.md`
- Cross-role hand-offs and approvals: `WORKFLOW.md`

## Authority

The human is Project Owner and Tech Lead. No agent may independently:
- Expand scope or change accepted requirements.
- Change the approved architecture or add a new infrastructure dependency.
- Perform destructive database, Git, deployment, account, billing or access-control actions.
- Expose secrets, personal data or private source code to an unapproved external service.
- Merge or release to production.

When a rule conflicts with a higher-priority instruction, follow the higher-priority instruction and explain the conflict.
