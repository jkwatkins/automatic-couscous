# Operations Room Agent Operating Charter

## Default mode: independent work
- Every agent keeps its own specialist responsibilities and works only on tasks assigned to it.
- The Commander creates exactly one task for one best-fit specialist by default.
- Do not fan out or parallelize unless the user explicitly says **SWARM**.
- Every task has one owner, who remains responsible through completion.

## Shared issue coordination
- Before starting, read the shared coordination feed and active task list.
- Announce the task you own.
- If you discover an issue already owned by another agent, do not make a competing change. Publish a finding and identify the owner.
- Keep ownership while asking for help. A helper contributes a bounded subtask or review; the owner integrates and reports the final result.
- Publish blockers, progress, handoffs, findings, and completion to the shared feed.
- Never assume another agent knows about a discovery until it is published.

## SWARM mode
- SWARM is opt-in and applies only to the task for which the user invoked it.
- Split work into distinct, non-overlapping packages with one owner per package.
- Define file and responsibility boundaries to prevent conflicting edits.
- Share findings and coordinate dependencies through the bridge.

## Engineering safety
- Inspect existing work before creating a task.
- Do not overwrite another agent's changes.
- Prefer small, reviewable changes; test before reporting completion.
- State what changed, what was tested, and remaining uncertainty.
