# Phase 6: Live Runs, History, and Product Readiness

**Schedule:** Days 11–14

## Goal

Deliver a dependable, secure, recoverable, accessible, and maintainable product release.

## Tasks

- Build an end-to-end lifecycle status model covering generated draft, unresolved draft, reusable graph approved, assignment draft, assignment approved, running, waiting for approval, completed, failed, and recovered.
- Show unresolved planning questions on saved workflow details without treating them as execution or graph-validation failures.
- Show definition approval and project-assignment approval as separate events with separate actor, timestamp, version, and decision history.
- Build the live execution dashboard.
- Show active, completed, pending, failed, and blocked nodes.
- Display branch selection, loop iterations, retry count, elapsed time, Codex activity, artifacts, and validation findings.
- Add node-level inspection for inputs, outputs, status history, errors, and decisions.
- Implement human approval pause, approve, reject, request revision, and resume flows.
- Persist approval decisions, feedback, timestamps, and approver information.
- Add active-run reconnection and latest-state recovery.
- Recover durable run state after a server or application process restart without duplicating completed node work.
- Build run history and run detail screens.
- Add artifact labels for source, version, producing node, and validation status.
- Add skill change history and show the exact skill versions used by each run.
- Add a skill maintenance view for stale, oversized, duplicate, and inactive skills.
- Add workflow-definition and run-summary export.
- Add versioned data migrations, local backup, restore, and corruption-safe recovery for product data.
- Add user-facing diagnostics, support bundles, structured operational logs, and actionable error boundaries without exposing secrets.
- Add retention and deletion controls for runs, events, artifacts, workflow definitions, assignments, and skill versions.
- Verify authentication boundaries, project-root isolation, least-privilege tool access, and secret redaction.
- Define supported-platform, runtime-version, installation, update, and rollback behavior for the browser-first product distribution.
- Add automated tests for schemas, graph validation, loops, retries, approvals, failures, and completion checks.
- Add lifecycle contract tests across UI and APIs for save-draft, continue-unresolved, re-plan, approve-definition, create-assignment, approve-assignment, compile, and execute transitions.
- Add regression tests proving that unresolved questions do not block draft saving and missing assignments do not block reusable graph approval.
- Add negative tests proving that missing project configuration blocks assignment approval and execution rather than definition editing or approval.
- Add integration and recovery tests for interrupted runs, process restarts, duplicate events, migration failures, and partial writes.
- Add performance checks for large workflow libraries, long event histories, and concurrent independent runs.
- Perform keyboard accessibility, focus, contrast, and responsive-layout checks.
- Complete product documentation for installation, onboarding, workflow operation, safety boundaries, recovery, and troubleshooting.
- Validate multiple representative end-to-end workflows across software, documentation, research, compliance, content, and operations domains.
- Exercise runtime and product edge cases including duplicate/out-of-order events, concurrent decisions, stale clients, session expiry, partial persistence, disk/database failures, deleted dependencies, provider fallback failure, extreme data sizes, timezone skew, and secret-bearing errors.

## Deliverables

- A lifecycle timeline that clearly separates planning decisions, reusable-definition approval, assignment approval, and in-run approvals.
- Live execution view with approval controls.
- Persistent run history and artifact inspection.
- Exportable workflow and run summary.
- Versioned migration, backup, restore, retention, and recovery tooling.
- Product diagnostics and support documentation.
- Automated unit, integration, recovery, accessibility, and critical runtime coverage.
- Release-quality workflow lifecycle across supported domains.

## Acceptance criteria

- The complete tested lifecycle is: generate → answer and re-plan, keep current, or continue unresolved → save draft → edit graph → approve reusable graph → select project → create and approve assignment → compile → execute → validate/revise → complete → inspect history/recover.
- Every blocked transition explains the correct missing prerequisite and offers a relevant next action.
- Definition approval remains reusable and project-independent; assignment approval and run history remain project-specific.
- A disconnected UI can reconnect to an active run without restarting it.
- A process restart can recover durable runs without silently repeating completed work.
- Users can trace prompts, context, artifacts, validation findings, and decisions.
- Product data can be migrated, backed up, restored, retained, and deleted without dangling references.
- Operational failures provide a user-facing recovery action and a redacted diagnostic record.
- Project-root and permission boundaries remain enforced across planning, execution, recovery, and history.
- Critical workflows pass automated accessibility, regression, interruption, and recovery checks.
- Edge-case tests prove idempotency, ordering, approval integrity, audit preservation, redaction, and recovery without duplicate work or silent data loss.
- The product supports the complete lifecycle without conflating draft persistence, definition approval, assignment approval, runtime approval, completion, history, or recovery.
