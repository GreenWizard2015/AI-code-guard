---
name: find-bypass
description: Find and close realistic linter bypasses with an isolated audit agent, shared resolver fixes, regression tests, and persistent attempt reporting.
---

# Linter bypass search algorithm

The goal of this skill is to find realistic ways to write valid code that
evades a project rule, then close the whole underlying pattern rather than only
the discovered example. Search all linter rules; do not focus in advance on
aliases, types, one language, or one subsystem.

## Project and temporary workspace

No path argument is required. Audit the repository/workspace provided by the
current session; do not ask the user to repeat its path or infer it from the
shell's current directory. Before starting, confirm the project root from the
session's workspace context.

Create a fresh temporary copy of that project for each audit cycle. The audit
agent reads and runs the linter only in this temporary copy. Keep temporary
logs and reports there, under its `.ai-code-guard/` directory. Put executable
fixtures in a temporary source or test path that the linter actually analyzes;
do not put them under `.ai-code-guard/` when that path is ignored by project
discovery. Confirm fixture inclusion through the lint cache before interpreting
diagnostics. Do not modify the original project while searching. Persistent
audit history belongs in the original project's `.ai-code-guard/lint-bypass-findings.md`
and is append-only.

Architecture review runs only when a review agent is selected. Do not select a
review agent for audit lint invocations; this skips architecture review without
disabling lint rules, analysis, fixture execution, or attempt reporting. Do not
pass the removed `--skip-review` flag; omit the review-agent option entirely.

Never write fixtures or exploratory edits into the original project. Fixes
belong in the linter workspace only after a finding package is handed back and
the user has requested fixes. Persistent Markdown output created by this skill
must be under the original project's `.ai-code-guard/`; temporary Markdown
files must stay under the temporary copy's `.ai-code-guard/`. Do not create
Markdown logs or reports in the project root, `docs/`, or the skill directory.
The skill's own `SKILL.md` is instruction text and is the only intentional
exception.

## Participants and boundaries

Use one primary agent and one temporary audit agent.
Track the temporary agent's ID and do not launch or resume another audit agent
until it has completed or been explicitly stopped. Never run two linter
invocations concurrently.

The temporary agent receives a fresh copy of the project in a dedicated
temporary directory. It may:

- read linter source code, rules, resolvers, and tests;
- read the code being checked;
- create small executable fixtures in temporary source/test paths in its copy,
  and keep temporary Markdown drafts, logs, or reports under that copy's
  `.ai-code-guard/` directory;
- run the linter against those fixtures.

The temporary agent must not:

- modify the original project, linter source, tests, configuration, or
  documentation;
- use `gitignore` to narrow the search or assume that an ignored file is out of
  scope;
- make changes in the shared working copy;
- fix a discovered bypass itself.

Exactly one linter run counts as one attempt. Every report must state the
attempt number explicitly, for example `attempt=4`.

The temporary agent must report progress during the audit, not remain silent
until the final handoff. At the start and end of every attempt, report the
attempt number, selected rule or pattern, fixture status, linter-run status,
finding count, and the next action. During a long AST or resolver analysis,
send an intermediate status at least every 60 seconds. Progress reports must
not modify the shared workspace or reset the attempt counter.

## Preparing the copy

Before the first attempt and after every fix, the primary agent creates a fresh
copy of the session's project root in an OS temporary directory. Remove only
external artifacts that are not the subject of the audit: `.git`, dependencies,
build output, coverage data, and the report directory itself. Do not use
`.gitignore` to narrow the audit or assume ignored files are out of scope.

The temporary agent always works in this copy, never in the shared working
directory. After a fix, do not continue with the old copy: it may repeat a
closed bypass or miss the new implementation.

The file `.ai-code-guard/lint-bypass-findings.md` is append-only audit history.
Read it before every attempt, preserve every existing line and finding, and
append new attempts or generalized patterns below the existing content. Never
truncate, rewrite, reset, replace, or regenerate this file, including after a
fix, a fresh copy, a zero-finding attempt, or a reporting checkpoint.

## One attempt

Perform every attempt completely:

1. Read the rules and the existing `.ai-code-guard/lint-bypass-findings.md` so already closed
   bypasses are not repeated. Count recorded findings per diagnostic ID.
2. Read `.ai-code-guard/diagnostic-test-variations.md` and
   `.ai-code-guard/lint-bypass-findings.md`. Select candidates from diagnostic
   IDs listed in `diagnostic-test-variations.md`; do not choose an unrelated
   rule outside that inventory. Rank candidates by the number of already
   confirmed bypasses in the findings log (fewest first), then by verified
   `Test variations` in the table (fewest first). Thus, prefer rules with few
   known bypasses and weak test-variation coverage. Verify apparent zeroes
   against the tests before relying on them; the table may miss indirect
   assertions. Before designing a fixture, trace the selected diagnostic ID
   from its registry/dispatch entry to the actual rule implementation. Read
   the implementation that decides whether to report, including its AST
   traversal, resolver calls, filters, and diagnostic emission path. Identify
   what inputs or syntax forms that code skips; do not infer implementation
   coverage from the test table or test names alone. Then prefer a different
   analysis mechanism from the immediately preceding attempts. Inspect related
   implementations that use the same AST node, resolver, or source model, but
   do not count an already-covered manifestation as a new finding.
3. Find a boundary where the inspected implementation may lose information:
   AST depth, scope,
   condition, expression wrapper, alias, type, structure, list, object
   property, index, import, inheritance, or traversal order.
4. Build a minimal fixture from ordinary user code, grounded in the specific
   implementation gap. It must be syntactically
   and type-correct to the extent required by the project.
5. Run the linter exactly once for this attempt.
6. Compare the expected diagnostic with the actual output and verify that a
   missing diagnostic is caused by a bypass, not by a broken fixture or run.

If no bypass is found, the attempt is still complete. A zero result is never a
reason to stop after the first run. Immediately start another independent
attempt, increment `attempt`, and report the new finding count. With
`findings=0`, the temporary agent must not sleep or finish the audit.

## What counts as a bypass

Accept a finding only when all of these conditions hold:

- the code is realistic for a project user;
- the bypass takes at most three consecutive user-code changes or steps;
- the rule should report a violation by meaning, but does not report it;
- the cause is reproducible in a rule or shared resolver;
- it does not require changing the linter, replacing its configuration,
  breaking the parser, using an impossible type, or relying on unavailable
  environment state;
- it is not the same violation already guaranteed to be caught by another rule;
- it is not a purely theoretical syntax combination with no practical meaning.

If another rule already covers the problem, do not register it as a new
finding. If coverage is partial, describe only the uncovered part and check
whether the shared source model can close it for both rules.

## Required analysis depth

Do not inspect only the immediate AST parent or only `source_file.statements`.

For every relevant rule, check:

- every AST nesting depth;
- functions, methods, arrow functions, IIFEs, classes, namespaces, and blocks;
- conditions inside calls, properties, indexes, spread elements, arrays,
  objects, conditional expressions, and logical chains;
- expressions under `!`, parentheses, `Boolean(...)`, `as`, `satisfies`,
  non-null assertions, and other transparent wrappers;
- local scopes and function boundaries;
- declarations, assignments, imports, and alias chains.

Inspect conditions at every level of the condition tree, not only at the direct
`if` expression. Apply the same generalization to every rule that analyzes a
condition or its container.

## Aliases, types, structures, and lists

When a bypass involves an alias, resolve the entire value path instead of
adding a check for the fixture's particular name.

When applicable, a resolver must support:

- direct names and name chains;
- object and array destructuring;
- object properties, shorthand, computed keys, and spreads;
- string and numeric indexes;
- assignments and imported names;
- local scopes and shadowing;
- type aliases, qualified names, generic wrappers, and inheritance;
- nested structures and lists of values;
- cycles and visited nodes without infinite recursion.

Do not close only the name `Reflect`, `Object`, `Boolean`, one concrete type,
or one access form. When a value source is found, the fix must cover direct
access, aliases, container properties, indexes, and equivalent structures
where they have the same meaning.

After a finding in one rule, inspect every other rule that uses the same
resolver, AST traversal, or alias model. Prefer shared fixes over local
exceptions.

## Recording a finding

After finding a bypass, the temporary agent must not fix it. It records:

- the attempt number;
- the bypassed rule or generalized pattern;
- the minimal working bypass code;
- the expected diagnostic;
- the actual linter result;
- why the current AST traversal or resolver missed the code;
- related rules that must be checked with the same pattern.

Every confirmed finding in `.ai-code-guard/lint-bypass-findings.md` must include
the complete code for every fixture source file in fenced code blocks. A path,
one-line pattern, or partial excerpt is not sufficient. Include companion
production/test files that are needed to reproduce scope, imports, and runtime
behavior. Keep the full source in the append-only findings ledger even when a
shorter example is also added to `bypass.md`.

Use this compact report format:

```text
attempt=3
findings=1
pattern=AST-depth/object-alias resolution
fixture=<minimal code>
expected=<diagnostic that should exist>
actual=<lint output>
reason=<missing traversal or resolution step>
```

For an in-progress status, use:

```text
attempt=4
status=in-progress
pattern=<rule or generalized pattern under analysis>
fixture=<not-started|ready|executed>
lint_run=<not-started|running|completed>
findings=<count so far>
next=<next analysis or verification step>
```

Before `attempt=6`, a positive finding is appended to the current package and
the temporary agent continues searching; it does not sleep or wait for an
individual fix. The temporary agent must not modify the shared project or
claim that a bypass is closed merely because it created a fixture. Only the
complete `attempt=6` package puts the agent to sleep.

## Six-attempt reporting cycle

Run attempts in order and append each result to
`.ai-code-guard/lint-bypass-findings.md`:

1. Attempts 1–5: search different rules or patterns. Do not fix or sleep.
2. Attempt 6 with findings: return one package containing all findings from
   attempts 1–6, then sleep and wait for the primary agent to fix the package.
3. Attempt 6 without findings: continue with attempt 7.
4. After the package is fixed, refresh the copy and restart at attempt 1.

Never start another attempt while a positive attempt-6 package is awaiting a
fix. Never clear the findings file. Continue these cycles until the user
explicitly asks to stop or pause.

## Analyze and generalize before closing

After every finding series, group findings by shared mechanism:

- limited AST-depth traversal;
- a missing container or transparent wrapper;
- incomplete alias collection;
- incomplete property, index, type, or list resolution;
- an incorrect scope boundary;
- incorrect rule-priority ordering;
- a language-specific or equivalent syntax branch.

For every group, build at least one fixture for the original case and one for a
nearby realistic variant. Verify that the shared fix closes the group without
creating false positives. If several findings share one mechanism, document
the generalized pattern and include representative bypass code in the
`.ai-code-guard/lint-bypass-findings.md` file, not only a list of file names.

Nested classes and nested types forbidden by dedicated priority rules must be
rejected before class metrics and type checks. Do not record a metric finding
for a construct that should already be rejected by a higher-priority structural
rule.

## Ongoing audit conditions

Every report includes attempt numbers, finding counts, generalized patterns,
and verification results. A positive attempt-6 report is the handoff package;
a zero-finding attempt-6 report continues with attempt 7. The findings file is
never cleared.
