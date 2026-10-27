# Reusing skills across workflows

Workflow creation checks the user's installed capabilities and published registry skills before proposing a new skill. The planner receives names, descriptions, versions, families, scope, and declared inputs/outputs. Domain-neutral matching also runs before saving nodes that have no existing skill reference, so an appropriate published capability can replace a redundant proposed ID. Distinct uncovered capabilities remain new drafts for review.

The generated workflow review labels existing published capabilities **Ready · Reused** (with the version when registered), missing capabilities **New draft proposed**, and empty executable steps **Will be created**. Draft and archived skills are not automatically selected for a new workflow. Reusing a capability does not bypass graph/assignment approval, permission checks, or its pinned version.

Published global skills are eligible across the owner's workflows. Workflow-scoped skills are offered only when revising that workflow; project-scoped skills are excluded from project-neutral creation. Foreign scoped references are rejected when saving instead of being silently broadened. Newly generated skills remain workflow-scoped drafts.

To reuse a generated skill from an older workflow:

1. Open the skill's editor from its workflow or the skill library.
2. Review its instructions and remove project-specific paths or assumptions.
3. Select **Reuse across workflows** and save/publish it.
4. Create the next workflow. Its planner can select the published global capability.

Editing an already published skill creates a new draft version. The earlier version retains its instructions, scope, and references in existing workflows/runs. For new matching, the latest matching published version in a family is preferred; an explicitly selected older version is preserved. This is capability matching with planner review, not a guarantee that lexical similarity proves full semantic equivalence. The generated graph and skill contracts remain reviewable before execution.
