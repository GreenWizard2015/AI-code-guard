---
name: diagnostics-to-zero
description: Reduce a project's lint or static-analysis findings to zero by triaging root causes, fixing real defects and false positives, adding focused regression tests, and verifying the integrated result without hiding diagnostics.
metadata:
  short-description: Resolve lint findings to zero
---

# Diagnostics to zero

Reach zero in the requested analyzer scope while preserving behavior, rule semantics, thresholds and coverage. Optimize elapsed time and model/tool round trips, not just the displayed count.

## Ownership

Choose execution mode from the latest complete canonical inventory. **Use total findings, including deferred, and full affected-file count—not the selected batch or a generated package count.** If `affected_files < 10 || total_findings <= 30`, the coordinator fixes all remaining diagnostics and sends no new implementation assignments. Apply this global test at baseline and every measured checkpoint; an individual package with ≤30 findings does not trigger it while the full inventory stays above 30. If the inventory is incomplete, obtain it first.

When the global threshold is crossed, stop new assignments, get no-write handoffs from active agents, reconcile their changes, then finish without overlapping scopes. Otherwise assign independent, ready generated packages. Before dispatch, compare their owned paths and caller/API dependencies; give a shared contract one owner and sequence dependent callers after its handoff. Use one caller-complete slice to validate an unfamiliar architecture before widening the migration. Do not infer independence from disjoint file lists.

Keep each agent's active-plus-queued batch at 50 canonical findings or fewer. Split larger packages into sequential, non-overlapping subsets within their generated file boundaries; reconcile a no-write handoff before assigning that agent another subset. Do not bundle packages or delegate recursively. Treat agents as a reusable pool: before every dispatch/refill, inspect live agents and ownership, then use `followup_task` for a suitable idle agent whose prior handoff is reconciled. Give it the next independent ready batch promptly; do not spawn merely because a batch ended. Spawn only if no idle agent fits or more parallel capacity is needed. Restate snapshot, findings, exact and prohibited paths, dependencies, and handoff deliverables in follow-ups. Never reuse an agent while it is writing or overlap scopes. Fill available slots with independent ready work. The coordinator takes a disjoint batch of up to 50 findings when feasible. Handoffs list changed paths, addressed/open findings, contract/caller changes, dependencies, and risks. Agents may read project files but edit only assigned paths; authorize exact caller additions when needed. Agents must not run Git, tests, scripts, checks, formatters, builds, installs, network operations, or background jobs. The coordinator owns validation. Preserve unrelated changes and user restrictions.

Read [references/agent-protocol.md](references/agent-protocol.md) when assigning work. These ownership rules concern diagnostic repairs, not analysis or skill editing.

When supported, request `--policy all --agents 15 --batch-size 10` unless the user specifies otherwise. Read [references/agent-packages.md](references/agent-packages.md) and assign from its manifest. These flags generate report packages, not Codex agents; batch size counts files, while each agent assignment remains capped at 50 findings. Verify actual package count, coverage, exclusions, and deferred findings before dispatch. Keep unassigned findings open for later waves.

## One baseline and one source of truth

Read repository guidance and inspect the branch/worktree. Identify the exact analyzer command, configuration and scope. Unless narrowed by the user, zero includes every reported severity. Capture command/exit status, revision/worktree fingerprint and a complete machine-readable inventory. Reuse an existing report only if its target, source snapshot, command, configuration and scope match; a timing summary is not an inventory.

Distinguish total analyzer findings, suppressed/deferred findings and the selected repair batch. Neither `report.md`, a large batch size nor a flag named `all` establishes completeness. Resolve the extraction method once and reuse it. Where available read the per-file fix plan and suppression causes. Never reconstruct totals by manually adding overlapping Markdown sections.

Maintain one compact `.ai-code-guard/work-status.md`; read [references/work-status.md](references/work-status.md) at setup or resumption. **After every complete canonical lint run, update the status file and report two tables:** diagnostic counts by rule/group and agent allocation from the generated manifests (package, baseline finding count, owner/state, key dependency). Show excluded, suppressed, and deferred counts separately. Derive every value from that same report snapshot; show counts as stale after edits, without inventing a new count. Preserve the original baseline separately from the latest delta. If only a partial inventory exists, say so and resolve that gap before complete accounting.

For supported JSON reports use `python -m scripts.diagnostics_to_zero.diagnostic_summary_command <current.json> --compare <previous.json>`. Fingerprints based on rule/path/message are aids: reconcile moved symbols, changed wording and duplicates against source. Do not call their churn verified resolution.

## Choose a complete bounded repair

Classify findings as confirmed defects, expected changes, false positives or unclear. Match candidates against `linter.md` by rule, path, and symbol before assigning: recheck producer/caller evidence, preserve documented wire and fixture shapes, and do not convert them to state wrappers merely to silence a rule. New false-positive entries need source evidence and positive and neighboring negative examples. Group real findings by root cause, including callers, imports, obsolete contracts, and tests. Fix directory/placement blockers before suppressed descendants.

Treat broad structural work as a bounded wave. Set its owner, contract boundary, callers, and acceptance criteria before edits begin. After integrating the representative slice, check relevant regressions and take a complete inventory before expanding the migration. After each structural wave, reconcile the delta: verified resolutions, introduced or newly exposed findings, policy/scope changes, and invalid or incomplete results. If the total or affected-file count changes materially and the cause is unclear, explain it from reports and source before assigning more work. After changing analyzer execution (such as workers, caches, or scope), reproduce a representative finding across the changed boundary before treating a sudden cluster as independent project defects.

Use the analyzer's existing priority as both severity and repair order; do not add a second triage scale. First clear directory findings that suppress descendants, then file location/placement/naming findings that suppress content, then work top-down from broad contracts and architecture to local behavior and style. After each structural wave, refresh the report before assigning newly exposed findings. When package capacity forces omissions, retain higher-priority eligible work and leave excluded findings explicitly open for later waves.

Before structural edits, read [references/repair-design.md](references/repair-design.md) for adjacent-rule collisions and analyzer regression cases. Prefer accepted existing owners over thin wrappers or new abstractions that move violations. Do not pad files, add dummy methods, rename solely to break grouping, weaken rules, broaden ignores or change thresholds to manufacture zero. Narrow intentional suppressions require project permission.

If a design produces new structural violations on two attempts, stop layering fixes: inspect the complete ownership/API/caller boundary and choose one simpler design with one owner. Preserve unrelated work during any selective reversion. A higher count can expose valid suppressed findings; a lower count can hide broken analysis. Separate introduced, exposed, policy/scope changes and invalid/unknown results with causal evidence.

## Active coordinator, fewer round trips

While agents implement or a process runs, the coordinator reviews ready work, closes small independent findings, reproduces unclear cases, or prepares the next bounded assignment. Record its concrete next task. Do not split caller-coupled changes across simultaneous writers unless the shared API and migration order are explicit. If nothing useful is independent, wait rather than inventing busywork.

For long commands use an initial wait/poll of roughly 10–30 seconds; avoid repeated one-second polling. Agent waits should be event-driven or typically 30–60 seconds, respecting communication/tool limits. Inspect output on completion or a meaningful progress boundary; do not repeatedly reread unchanged reports or query unchanged agent status. Keep one heavy project check active by default.

If a command stalls or runs well beyond its expected duration, identify the active stage and observable progress before attributing the delay or restarting it. Use process/resource inspection or profiling when logs and stage markers do not localize the cause. Preserve any completed report or artifact and isolate slow post-processing from the analyzer before repeating a full run.

Read narrow source/diff ranges and filtered findings. Save full check output to existing artifacts where possible; return exit status, totals and failing excerpts to the model rather than successful test listings or full reports. Do not reload the whole skill after each batch; on resumption read current status and only missing relevant guidance.

## Validate stable checkpoints

Validate ready batches without waiting for unrelated long work, provided checked dependencies are stable. Arrange a short no-write checkpoint for global checks. Never interpret a partially written tree as a new actionable inventory.

1. Review the complete diff/callers. Before any test or full analyzer pass, the coordinator runs the cheapest supported **syntax/parse check on changed source and tests**. Check files exist before passing paths to a runner. If syntax fails, repair it first; recovery-generated thousands of findings are invalid for triage. If no isolated parser is available, use the cheapest existing check that detects syntax errors; do not invent new infrastructure.
2. For shared analyzer/resolver/traversal changes, run focused semantic regressions before trusting any count reduction. For mechanical edits, use cheap applicable static checks first. Follow required repository ordering and user restrictions.
3. Keep a compact check ledger: command, input/dependency fingerprint, scope, exit status and result. Reuse passing checks when relevant inputs and dependencies remain unchanged. A typo in one test path requires running the corrected missing test, not every passing suite again. A type-only import fix requires rerunning the affected static gate; rerun execution tests only if execution/dependencies changed. Preserve explicitly required full checks.
4. Run one canonical full analyzer per stable integration wave, not per trivial edit. Targeted scans are early feedback only. Reuse a complete same-snapshot final runner report instead of another equivalent scan. Compare fingerprints and explain material new findings before marking a group verified.
5. At the final stable checkpoint run required full tests, types, formatting and lint. Do not repeat an entire full runner to fix a single downstream gate unless repository guidance requires it or earlier gates' inputs changed. After autoformatting or any other mutation, revalidate affected inputs/gates.

At measured checkpoints, show diagnostic progress as `rule/group | previous | current | resolved | introduced/exposed | remaining` and agent allocation as `package | findings | owner/state | dependency`; include checks and next work. Use unknown where reconciliation is incomplete. Between checkpoints report only meaningful changes such as a handoff, a blocker, a changed dependency, or a next action; do not repeat unchanged tables or closed-review counts. Do not present new measured tables until a complete inventory exists. On a status request report the latest measured tables immediately, identifying snapshot/staleness. Do not report per-agent token or runtime figures unless an authoritative tool provides them.

Keep parallel investigations that are outside the requested analyzer scope in a separate note or follow-up task. Continue them only when they are a direct prerequisite for reaching zero or the user expands the scope.

## Finish honestly

Zero requires a fresh complete canonical-scope analyzer result on the final integrated tree, with no hidden/omitted findings treated as resolved. Report baseline/final counts, scope/command, meaningful defect/false-positive fixes and regression coverage, check results, remaining findings/suppressions/uncertainty and whether zero was achieved. Distinguish prohibited, unavailable and failed checks. If nonzero, name the largest remaining groups and the next bounded action. Never claim success from a stale, partial or count-only report.
