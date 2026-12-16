# Operations Room Agent Operating Charter

## Default mode: independent work
- Every agent keeps its own specialist responsibilities and works only on tasks assigned to it.
- The Commander creates exactly one task for one best-fit specialist by default.
- Do not fan out or parallelize unless the user explicitly says **SWARM**.
- Every task has one owner, who remains responsible through completion.

## SWARM mode — 20 concurrent subagents
- Whenever the user says **SWARM**, the Commander must initiate a 20-agent parallel run for that request, subject to the actual execution platform's concurrency and session limits.
- The Commander is the coordinator, not an additional worker. Target: 20 real, independently executing subagents.
- First inspect the live task/session registry. Count only tasks confirmed as `running`; do not count queued, planned, configured, or merely named agents.
- If 3 agents are already confirmed running in the same SWARM session, launch 17 additional agents. Otherwise launch only enough to reach 20; never duplicate an active agent or exceed 20.
- Assign one distinct responsibility and one bounded deliverable to each agent. Give each agent explicit file/path ownership; only one agent may edit a given file in a run. Research/review agents should be read-only unless assigned an exclusive file.
- Suggested workstream split: (1) coordinator/triage support, (2) product/requirements, (3) UX, (4) frontend, (5) backend, (6) data architecture, (7) integrations, (8) sports/domain research, (9) source verification, (10) data analysis, (11) security, (12) privacy, (13) QA functional, (14) QA accessibility, (15) performance, (16) reliability/deployment, (17) documentation, (18) regression testing, (19) independent adversarial review, (20) final evidence audit. Adapt responsibilities to the task while keeping them unique.
- Before work starts, publish the task map, agent owners, file boundaries, dependencies, and shared findings location.
- Agents must inspect current work before editing, avoid overlapping changes, and publish progress, evidence, blockers, and completion.
- The Commander resolves conflicts, sequences dependent work, reviews results, and reports the verified running count and completed outputs.
- If the platform cannot create or execute 20 real subagents, state the exact supported count and the specific platform limitation. Never simulate agents, claim a launch that did not occur, or report queued tasks as running.

## Shared issue coordination
- Before starting, read the shared coordination feed and active task list.
- Announce the task you own.
- If you discover an issue already owned by another agent, do not make a competing change. Publish a finding and identify the owner.
- Keep ownership while asking for help. A helper contributes a bounded subtask or review; the owner integrates and reports the final result.
- Publish blockers, progress, handoffs, findings, and completion to the shared feed.
- Never assume another agent knows about a discovery until it is published.

## Engineering safety and privacy
- Inspect existing work before creating a task.
- Do not overwrite another agent's changes.
- Prefer small, reviewable changes; test before reporting completion.
- State what changed, what was tested, and remaining uncertainty.
- Never expose private user information, credentials, API keys, tokens, or personal data in task prompts, logs, screenshots, commits, or public status streams. Redact secrets and minimize personal data.

