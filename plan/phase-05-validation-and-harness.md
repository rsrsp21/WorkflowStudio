# Phase 5: Validation and Harness Controls

**Schedule:** Days 9–10

## Goal

Make workflow execution safe, bounded, observable, and contract-driven.

## Tasks

- Implement pre-execution graph validation for:
  - Missing inputs
  - Incompatible outputs
  - Unreachable nodes
  - Unbounded loops
  - Missing failure paths
  - Approval gates without continuation paths
- Validate node outputs against declared schemas.
- Validate required artifacts and completion criteria.
- Keep automated acceptance checks separate from human approval decisions.
- Build the harness panel for permissions, workspace scope, sandbox, schemas, retries, approvals, and completion rules.
- Require explicit confirmation for broader workspace access or destructive actions.
- Record blocked actions and missing-context conditions.
- Add clear distinction between validation failure, human rejection, tool failure, and missing context.

## Deliverables

- Incomplete or unsafe workflows cannot start.
- Invalid outputs cannot silently reach downstream nodes.
- Harness decisions are visible during execution.

## Acceptance criteria

- The system refuses completion when the completion contract is not satisfied.
- Retry and revision limits stop repeated failures.
- Blocked actions explain what must be resolved.

