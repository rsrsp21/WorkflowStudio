# Workflow Studio Development Plan

This folder contains the staged product implementation plan for Workflow Studio.

The visual direction is documented in [design.md](./design.md), with reusable tokens and component rules in [design-system/README.md](../design-system/README.md).

Detailed execution tasks are organized in the [phases](./phases) folder.

Current task status is tracked in [phase1-tasks.md](./phases/phase1-tasks.md), [phase2-tasks.md](./phases/phase2-tasks.md), [phase3-tasks.md](./phases/phase3-tasks.md), [phase4-tasks.md](./phases/phase4-tasks.md), [phase5-tasks.md](./phases/phase5-tasks.md), and [phase6-tasks.md](./phases/phase6-tasks.md).

## Phase status

| Phase | Status | Notes |
| --- | --- | --- |
| Phase 1 | Complete | Foundation, typed workflow model, SQLite authentication and workflow ownership, public landing/auth routes, persistence, safe defaults, responsive shell, and build verification are complete. |
| Phase 2 | Core complete | Structured multi-part planning, App Server/CLI adapters, streaming lifecycle, strict schemas, iterative open-question review, installed-skill matching, validation, and safety boundaries are complete. Electron packaging remains unverified on managed Windows devices. |
| Phase 3 | Complete | Reusable workflow creation/deletion, isolated project assignments, routed graph/skill workspaces, generated and version-pinned skills, editable graphs, loop-aware validation, external-input autofill, and validated approval are implemented. |
| Phase 4 | Complete | Approved assignments compile with external input values into durable runs, execute focused Codex tasks, select explicit routes, run bounded revision cycles, enforce exact project-root permissions, persist events/artifacts, and recover interrupted execution. |
| Phase 5 | Complete | Independent lifecycle gates, explicit permission confirmations, editable harness/output/completion contracts, stale-write protection, idempotent mutations, strict runtime boundaries, resource ceilings, and edge-case regression coverage are complete. |

The current automated suite has 105 passing tests. Phases 1–5 are additionally verified by lint, TypeScript, and an optimized Next.js production build.

## Current local run modes

- `npm run dev` is the supported browser-mode development path.
- Node.js `24.15.0` is pinned in `.nvmrc`, `.node-version`, and `package.json`.
- The project-pinned `@openai/codex` runtime starts Codex App Server for planning and falls back to non-interactive Codex CLI on provider failure.
- Electron remains an optional local shell. Its executable may be blocked by enterprise application-control software even when the build itself succeeds.

## Plan structure

| Phase | Focus | Target days |
| --- | --- | --- |
| [Phase 1](./phase-01-foundation.md) | Project foundation and data model | Days 1–2 |
| [Phase 2](./phase-02-planning.md) | Natural-language planning and WorkflowPlan generation | Days 3–4 |
| [Phase 3](./phase-03-skills-and-graph-review.md) | Project workspaces, reusable workflows, skills, and graph review | Days 5–6 |
| [Phase 4](./phase-04-runtime-and-codex.md) | Mastra runtime and Codex execution | Days 7–8 |
| [Phase 5](./phase-05-validation-and-harness.md) | Validation and harness controls | Days 9–10 |
| [Phase 6](./phase-06-live-runs-and-polish.md) | Live runs, approvals, history, recovery, and product readiness | Days 11–14 |

## Project and workflow model

Phase 3 now includes project workspaces and reusable workflow assignment. The intended flow is:

```text
Generate reusable workflow -> Answer and re-plan, keep current, or continue unresolved -> Save draft
-> Open routed graph or skill workspaces -> Approve reusable graph
-> Choose Use workflow -> Select project root -> Create assignment -> Approve assignment -> Compile -> Execute
```

Project folders may be empty or existing and may contain software, documents, research, operations, media, or other work. A project can use multiple workflows, and a reusable workflow can be assigned to multiple projects.

The dashboard creates reusable workflows without requiring a project. Project selection and root confirmation occur from `Use workflow`, immediately before project-specific assignment and future execution.

The authoritative lifecycle keeps four gates independent: draft persistence, reusable-definition approval, project-assignment approval, and in-run human approval. Open questions remain visible context and do not prevent saving a draft. A project is not required to approve a reusable graph; it is required for assignment approval and execution.

## Product outcome

The product shall support this complete flow:

```text
User prompt → Codex planning → Answer and re-plan, keep current, or continue unresolved
→ Save reusable draft → Skill selection → Reusable graph approval
→ Project assignment → Assignment approval → Compile → Mastra execution
→ Focused Codex task → Validation/revision loop → In-run human approval
→ Final artifacts, history, and recovery trace
```

## Scope guardrails

Prioritize reliable, recoverable end-to-end behavior before expanding integrations. Workflows must remain reusable and domain-neutral rather than assuming software development. Capabilities outside the current product release remain deferred until their requirements, security boundaries, migration behavior, and operational ownership are defined.
