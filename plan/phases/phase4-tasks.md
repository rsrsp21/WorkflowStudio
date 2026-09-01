# Phase 4 Tasks: Runtime Compilation and Focused Codex Execution

**Parent phase:** [Phase 4 - Mastra runtime and Codex execution](../phase-04-runtime-and-codex.md)  
**Schedule:** Days 7-8  
**Outcome:** A validated, approved project assignment can be compiled into a durable run and executed through governed, focused node tasks.

**Current status:** In progress. P4-T01 and P4-T02 are complete; P4-T03 sequential execution is next.

## Day 7 - Compilation and run foundation

### P4-T01 - Define compiled workflow and run contracts

- Define versioned compiled-workflow, workflow-run, node-run, and run-event records.
- Bind every run to its user, project, reusable workflow, workflow version, assignment, root path, and source plan.
- Compile only assignments persisted as `ready` after Phase 3 validation.
- Preserve node prompts rather than copying the full planning prompt into every task.
- Preserve graph edges, retry limits, loop limits, approval gates, selected skill versions, and harness permissions.
- Persist compiled runs in SQLite with user ownership.
- Reject cross-user assignment/run access.

**Done when:** An authenticated user can compile their own ready assignment into a durable, inspectable run, while draft, invalid, missing, and cross-user assignments are rejected.

**Status:** Done. Versioned compiled workflow, workflow run, and node run contracts are implemented. Ready-only compilation preserves all required identities and focused prompts, SQLite persists runs by user ID, assignments record run IDs, and tests cover durable compilation, planning-prompt exclusion, draft rejection, and cross-user isolation.

### P4-T02 - Add approval-to-compilation API and UI

- Add a compilation endpoint for ready assignments.
- Add a graph action that creates a run without starting it implicitly.
- Show compilation errors beside the approval state.
- Add a routed run workspace with a compiled summary.

**Status:** Done. Approved assignment graphs show an explicit compile boundary, compilation errors remain in the graph workspace, successful compilation opens a protected `/runs/{runId}` route, and the read-only run summary displays identities, harness locks, focused node tasks, and pending states. Execution remains explicitly disabled until P4-T03.

### P4-T03 - Implement sequential runtime execution

- Execute one runnable node at a time.
- Persist node and run state transitions.
- Resolve prior outputs into downstream node inputs.
- Respect retry limits and terminal success/failure nodes.

**Status:** Next. The compiled run and pending node records are ready for the sequential transition engine.

### P4-T04 - Implement focused Codex task execution

- Send only the node prompt, relevant prior outputs, selected skills, workspace context, and harness state.
- Preserve run, task, planning, workflow, assignment, and node identifiers.
- Return and validate structured node output.
- Surface provider failures as durable node failures.

**Status:** Pending.

## Day 8 - Branches, loops, and recovery

### P4-T05 - Add conditional branches and bounded revision loops

- Evaluate explicit edge conditions.
- Implement draft, review, revise, and validate loops.
- Enforce the compiled maximum iteration count.
- Route exhausted loops to a visible failure state.

**Status:** Pending.

### P4-T06 - Enforce runtime workspace boundaries

- Reject file access outside the assignment root.
- Keep read-only assignments unable to write.
- Require explicit workspace-write permission before creating or modifying files.
- Preserve the approved root and permissions in every task request and artifact.

**Status:** Pending.

### P4-T07 - Persist events, outputs, and recovery state

- Store append-only run and node events.
- Store structured node outputs and artifact references.
- Resume interrupted sequential runs from durable state.
- Keep failures and retries visible to the monitor.

**Status:** Pending.

### P4-T08 - Test Phase 4 behavior

- Test approval-to-compilation boundaries and ownership isolation.
- Test focused prompt construction and planning-prompt exclusion.
- Test sequential transitions, retries, branches, bounded loops, root confinement, failures, and recovery.

**Status:** Pending.

## Phase 4 acceptance checklist

- [x] A ready assignment compiles into a durable user-owned run.
- [x] Draft or invalid assignments cannot compile.
- [x] Every run preserves project, workflow, assignment, root, plan, skill-version, and user identity.
- [x] The original planning prompt is not copied into each node task.
- [ ] At least one node executes through focused Codex execution.
- [ ] Sequential transitions and terminal outcomes are durable.
- [ ] Conditional branches and bounded revision loops execute correctly.
- [ ] Runtime writes cannot escape the approved project root.
- [ ] Codex failures produce visible, recoverable node and run states.
