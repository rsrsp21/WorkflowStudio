# Phase 10: Spec-driven product delivery

## Product outcome

Give users a dedicated **Create end-to-end product** entry. Turn requirements into a reviewed constitution, guardrails, specifications, delivery phases, actionable tasks, implemented code, and verification evidence in their selected project.

This is a native Workflow Studio flow inspired by specification-driven development. It does not install or depend on Spec Kit.

## Slice 1: Guided creation — implemented

- Dedicated authenticated `/products/new` page and Studio button.
- Collect product name, requirements or a project-relative source location, current delivery scope, optional constitution principles, and additional guardrails.
- Reuse the existing streaming planner, graph review, skill reuse, project assignment, execution settings, approval gates, and recovery flow.
- Request visible constitution, guardrails, specification, planning, implementation, and verification nodes with human review and bounded revisions.
- Request `constitution.md`, `guardrails.md`, `specs/product.md`, `plan/phases.md`, `plan/tasks.md`, and `docs/verification.md` as actual workspace outputs during execution.
- Keep permissions unchanged until the user reviews their project assignment. Project documents cannot expand harness permissions.
- Scope each compiled graph to an approved increment. Later phases use separately reviewed workflows against the same project.

This slice provides structured planning input. The provider generates the graph and document contracts; graph review remains required. It does not add a product database, automatic cross-run phase advancement, or a machine-enforced constitution policy engine.

## Slice 2: Persistent product workspace — planned

- Product record tied to a project, owner/organization, and its runs.
- Versioned document registry with file references, hashes, approval revisions, and artifact provenance.
- Product overview with constitution, guardrails, specifications, phases, tasks, and evidence tabs.
- Durable task IDs and requirement references instead of relying on Markdown status alone.
- Import existing documents with an explicit mapping review; preserve existing approved decisions.

## Slice 3: Phase execution and change control — planned

- Compile only the selected approved phase into a fixed workflow graph.
- Link task outcomes and existing runtime artifacts transactionally to product progress.
- Reject stale approvals when their approved specification or constitution revision changes.
- Propose amendments and identify affected phases/tasks before requesting approval.
- Resume eligible failures through existing recovery; never claim a task complete without its evidence.
- Keep writers serialized within a run. Do not introduce concurrent writers across separate runs against one project.

## Slice 4: Acceptance and release qualification — planned

- Requirement-to-task-to-test traceability with actual command results.
- Separate blocked, not-run, passed, failed, and accepted-with-tradeoff states.
- Human acceptance for each phase and final local handoff.
- Representative real companion canaries for a new project, existing repository, requirements amendment, failed task recovery, and multi-phase delivery.
- Deployment and external publication remain separately authorized actions.

## Acceptance boundary

The guided form is usable now. Completion of the entire feature requires slices 2–4 and real end-to-end qualification. Do not advertise guaranteed autonomous software delivery or automatic policy enforcement from prompt instructions alone.
