# Phase 6: Live Runs, History, and Product Readiness

**Schedule:** Days 11–14

## Goal

Deliver a dependable, secure, recoverable, accessible, and maintainable product release.

## Tasks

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
- Add integration and recovery tests for interrupted runs, process restarts, duplicate events, migration failures, and partial writes.
- Add performance checks for large workflow libraries, long event histories, and concurrent independent runs.
- Perform keyboard accessibility, focus, contrast, and responsive-layout checks.
- Complete product documentation for installation, onboarding, workflow operation, safety boundaries, recovery, and troubleshooting.
- Validate multiple representative end-to-end workflows across software, documentation, research, compliance, content, and operations domains.

## Deliverables

- Live execution view with approval controls.
- Persistent run history and artifact inspection.
- Exportable workflow and run summary.
- Versioned migration, backup, restore, retention, and recovery tooling.
- Product diagnostics and support documentation.
- Automated unit, integration, recovery, accessibility, and critical runtime coverage.
- Release-quality workflow lifecycle across supported domains.

## Acceptance criteria

- A disconnected UI can reconnect to an active run without restarting it.
- A process restart can recover durable runs without silently repeating completed work.
- Users can trace prompts, context, artifacts, validation findings, and decisions.
- Product data can be migrated, backed up, restored, retained, and deleted without dangling references.
- Operational failures provide a user-facing recovery action and a redacted diagnostic record.
- Project-root and permission boundaries remain enforced across planning, execution, recovery, and history.
- Critical workflows pass automated accessibility, regression, interruption, and recovery checks.
- The product supports the complete lifecycle: planning, graph review, execution, revision, approval, completion, history, and recovery.
