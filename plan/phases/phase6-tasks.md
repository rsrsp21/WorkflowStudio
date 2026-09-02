# Phase 6 Tasks: Live Runs, History, and Product Readiness

## P6-T01 — Lifecycle timeline and statuses

- Present planning, definition approval, assignment approval, compile, runtime, in-run approvals, completion, and recovery as distinct events.
- Show unresolved planning questions as context rather than graph failures.

## P6-T02 — Live execution dashboard

- Show active, pending, completed, failed, blocked, and approval-waiting nodes.
- Show branch choices, loop iterations, retries, elapsed time, Codex activity, artifacts, and findings.

## P6-T03 — Node inspection and runtime approvals

- Inspect node inputs, outputs, history, errors, decisions, and artifacts.
- Support approve, reject, request revision, and resume with persisted actor and feedback.

## P6-T04 — Reconnection and durable recovery

- Reconnect to active runs and recover latest state.
- Recover after process restart without duplicating completed work or events.

## P6-T05 — Run history, artifacts, and skill traceability

- Build run history and detail screens.
- Trace artifact source/version/producer/validation and exact skill versions.
- Add workflow-definition and run-summary exports.

## P6-T06 — Data lifecycle and resilience

- Add versioned migrations, backup, restore, corruption-safe recovery, retention, and deletion.
- Prevent dangling references across users, workflows, assignments, runs, events, artifacts, and skill versions.

## P6-T07 — Diagnostics and security hardening

- Add redacted operational logs, support bundles, error boundaries, and recovery actions.
- Verify authentication, workflow ownership, project isolation, least privilege, and secret redaction.

## P6-T08 — Performance, accessibility, and responsive QA

- Test large libraries, long histories, and concurrent independent runs.
- Complete keyboard, focus, contrast, screen-size, and loading-state checks.

## P6-T09 — Distribution and product documentation

- Define supported platforms, runtime versions, browser-first installation, updates, and rollback.
- Document onboarding, lifecycle gates, operation, safety, recovery, and troubleshooting.

## P6-T10 — End-to-end release qualification

- Test representative software, documentation, research, compliance, content, and operations workflows.
- Cover the full lifecycle: generate → re-plan/keep/continue unresolved → save → graph approve → assign → assignment approve → compile → execute → revise/approve → complete → history/recovery.
- Add negative tests for every blocked transition and verify each message points to the correct next action.

## P6-T11 — Runtime and product edge cases

- Test browser refresh, tab duplication, navigation away, network loss, reconnect storms, stale clients, expired sessions, and sign-out during active or approval-waiting runs.
- Test process crashes before and after task dispatch, output persistence, event persistence, approval persistence, branch selection, completion, and retry scheduling.
- Make event ingestion, approval actions, task dispatch, recovery, export, deletion, and webhook-style callbacks idempotent under duplicate or out-of-order delivery.
- Resolve races between approve/reject/revise, cancel/complete, retry/recover, edit/compile, delete/run, and concurrent users viewing or acting on the same version.
- Detect partial writes, truncated JSON, SQLite lock/busy states, disk-full/read-only conditions, migration interruption, backup interruption, and restore of incompatible or corrupted data.
- Handle deleted users, projects, workflows, assignments, skills, artifacts, or files referenced by retained history without crashing or losing audit meaning.
- Handle Codex App Server unavailability, CLI fallback failure, malformed model output, tool timeout, process termination, rate limits, context exhaustion, and unavailable models.
- Redact secrets from prompts, model output, errors, logs, exports, support bundles, and persisted events while preserving useful diagnostics.
- Test zero-state and extreme-state UI: no data, very long names/content, Unicode, large graphs, thousands of events, many artifacts, slow loading, errors, and narrow or zoomed layouts.
- Verify clocks, durations, ordering, and audit timestamps under timezone differences and clock skew.

## Phase completion gate

- The complete lifecycle works without conflating draft save, definition approval, assignment approval, or in-run approval.
- Active and recovered runs are traceable, secure, accessible, and do not duplicate completed work.
- Product data can be migrated, backed up, restored, retained, exported, and deleted safely.
- Every P6-T11 failure can be retried, recovered, or clearly terminated without duplicate work, silent data loss, dangling state, or secret exposure.
