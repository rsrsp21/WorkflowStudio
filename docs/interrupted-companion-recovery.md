# Recovering a step after a companion disconnect

A file appearing in the project does not by itself complete a workflow node. The companion must finish its task, verify the structured output, and deliver a receipt that the server applies to the current attempt.

The FlowBridge incident exposed a transport failure in this sequence: `constitution.md` existed, approvals were accepted, but the leased job had no final receipt. Its last uploaded activity preceded connection failures. Code inspection found that a broken cancellation event stream could reject the provider race, and a second failed status request could discard the failure outcome. These observations identify a viable failure path; there is no saved provider result proving the exact point of interruption.

## Fixes

- Reconnect notification streams after network errors, closed streams, rate limits, and server failures. Reconnection checks durable approval and cancellation state.
- Preserve aborts and authorization failures; never treat a disconnect as an approval.
- Save error outcomes to the local result spool before trying to upload them.
- Reserve spool capacity for the configured worker count. Previously, reserving ten maximum-size records could treat any nonempty default spool as full.

## Existing interrupted run

1. Pause the companion runtime and inspect files already written. Do not leave an old provider task writing while restarting its step.
2. Refresh the run page.
3. For a missing outcome that normal recovery cannot reconcile, select **Restart interrupted step** and confirm local work has stopped.
4. Resume the companion runtime so its worker loads the updated code and receives the new attempt.

Explicit restart cancels the old queued/leased job, resets only the one interrupted node, and retains earlier completed steps and approvals. It does not delete project files. The repeated step can amend existing files under its approved permissions. Completed server receipts are reserved for normal reconciliation, and ambiguous parallel restarts are rejected.

Normal recovery respects an existing execution lock. **Restart interrupted step**, after confirmation that local work has stopped, transfers that lock to a new recovery token. The old coordinator can no longer renew ownership, dispatch tasks, commit run changes, or release the new owner's lock. The transfer rolls back if the run no longer has exactly one running node. Never force a database status to completed just because an output file exists.
