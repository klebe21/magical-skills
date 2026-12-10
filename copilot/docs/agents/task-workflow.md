# Run a development task

The manually invoked `development-dynamic-workflow` Dynamic Workflow handles one task in one owning checkout.
See the [installation guide](../../README.md) before loading this package.
Install the extension contents at the consumer's `.github/extensions/task-workflow/`.
The default root resolves `../../..` from `workflow.mjs` and must identify the owning Git checkout root.
Running the packaged copy in place resolves `copilot/`, not this repository's root, and returns `blocked`.
Nothing starts from a queue, GitHub event, nested workflow, monitor, or schedule.

## Load and invoke

1. Open a trusted checkout in Copilot with project extensions enabled.
2. Call `extensions_reload` in each new session and after changing extension files.
3. Call `extensions_manage` with `{"operation":"inspect","name":"project:task-workflow"}`.
4. Call `dynamic_workflows_manage` with `{"operation":"inspect","name":"development-dynamic-workflow"}`.
5. Call `run_dynamic_workflow` with these arguments:

```json
	{
	  "name": "development-dynamic-workflow",
	  "args": {
	    "task": "Improve README source navigation while preserving existing useful links.",
	    "maxCorrections": 1
	  }
	}
```

6. Call `dynamic_workflows_manage` with `{"operation":"inspect-run","runId":"<returned-run-id>"}`.
7. Read both the runtime status and the workflow's `result.status`. Inspect the actual diff.

The minimal workflow arguments are `{task: "...", maxCorrections: 1}`.
`task` is a nonempty task description or issue URL. The planner uses ordinary tools to read an issue and relevant context.
There is no separate `issue` argument or repository-specific issue URL filter.
`maxCorrections` is required and must be a nonnegative finite safe integer.
Zero permits only the initial implementation attempt.
Unknown arguments, including the obsolete `writablePaths`, `contextPaths`, and `checks` lists, return `blocked`.
The runtime may reject missing or malformed argument types before the workflow starts.

Dynamic Workflows are experimental and session-scoped. Registration does not execute the workflow, and a run ID does not prove execution.
Runtime eligibility and ordinary Copilot permissions still apply. A runtime rejection is not a successful run.
Use a Copilot runtime with project extensions, Dynamic Workflows, and ordinary child-agent execution available.
The runtime must provide `defineWorkflow` and `joinSession` from `@microsoft/copilot-sdk/extension`.
Use Copilot's bundled SDK, Node.js, and Git on `PATH`. No repository SDK package is needed.
Missing tools, disabled extensions, managed policy, trust requirements, or workflow eligibility can prevent registration or execution.
Treat these conditions as blocked setup. Do not bypass them or report a completed workflow.
The consumer needs an existing HEAD commit, exclusive ownership of the checkout, normal source access, and writable home-directory lease storage.
Authenticated issue access depends on the ordinary tools available to the session.

## Ordinary capabilities and permissions

Every call uses `ctx.agent(prompt, { label, schema })`.
There are no custom agent definitions, role references, tool filters, permission overrides, or workflow model overrides.
Model, reasoning effort, context, and resource defaults are inherited.
The workflow declares no credit, timeout, or subagent ceilings. Its required budget is correction rounds.
Normal platform limits, context limits, billing rules, and permission prompts still apply.

Agents can read files, write files, and run commands through their normal tools under inherited permissions.
The workflow adds no read/write path, file-count, byte-size, file-type, or command allowlists.
Configuration, JSON, binaries, symlinks, ignored files, and files outside the old pilot directories are not workflow-forbidden.
Actual tool availability and access are determined by Copilot and the platform.
A denial must be reported as `blocked`, not worked around with alternative privileges.
The workflow does not disable or autoapprove permission checks.

The role prompts ask the planner, verifier, reviewer, and orchestrator to inspect without editing source.
Those are task instructions, not reduced tool capabilities.
The implementer reads and edits directly. It does not return file-content proposals for the extension to apply.
Agents read context with tools. Prompts carry the task, root, plan, reports, and digests, not extension-selected source contents.
Verification follows the consumer repository's instructions and manifests, not the source repository's language or coding standards.
The separate `unclude-bob-reviewer-agent` profile is not bound to any workflow stage.

## Stages and evidence

Fresh, uniquely labeled agent calls run sequentially for planning, implementation, independent verification, and independent review.
The reviewer is a separate invocation, not the author's assessment.
Between stages, a fresh orchestrator call evaluates the current reports and source digest.
It can choose `continue` or `blocked`. Deterministic code controls the next stage and rejects invalid decisions.

| Responsibility | Actual functions |
| --- | --- |
| Registration | `extension.mjs` registers `taskWorkflow` through `defineWorkflow` and `joinSession`. |
| Run lifecycle | `runDevelopmentWorkflow`, `planDevelopmentTask`, `runDevelopmentAttempt`, `runDevelopmentStages`, and `completeDevelopmentTask` in `workflow.mjs` own sequencing, correction rounds, and completion. |
| Agent reports and decisions | `requestAgentResponse`, `validateStageReport`, `requestAgentReport`, and `requestStageDecision` in `reports.mjs` own ordinary calls, report validation, and transition decisions. |
| Source evidence | `resolveCheckoutRoot`, `runGitCommand`, `hashFileContents`, `readFilesystemEntryState`, `readInventoryEntry`, and `captureSourceSnapshot` in `source.mjs` observe the owning checkout. |
| Lease and outcomes | `parseWorkflowRequest`, `prepareLeaseDirectory`, `createExclusiveOwnerRecord`, `acquireRunLease`, and `buildStoppedResult` in `state.mjs` validate inputs, guard replay, and distinguish expected stops from hard failures. |

Structured stage reports contain `status`, `summary`, `evidence`, `checks`, and `limitations`.
The report status is `passed`, `changes_requested`, `blocked`, or `failed`.
Each check contains its actual `command`, an `outcome` of `passed`, `failed`, or `blocked`, and nonempty execution `evidence`.
Only attempted checks belong in that list. Future commands belong in the plan or limitations, not as blocked checks.
The verifier reads repository instructions and manifests and derives appropriate checks with ordinary tools.
The extension contains no command registry, manifest parser, or shell executor for verification.
Completion requires a passed verifier report with nonempty inspection evidence and at least one passed check with execution evidence.
It also requires a passed independent review on the same current source digest.

Check commands, outcomes, findings, and limitations are validated model reports.
They are not cryptographic tool attestation or independently observed host command execution.
The host independently observes source fingerprints, stage ordering, report structure, and correction counts.
A real SDK run and its tool evidence are needed to prove actual runtime capabilities.

An implementation failure, a verifier command failure, or review findings can consume one correction round.
After a correction, previous verification and review receipts are cleared.
Verification runs again, and a fresh review follows passed verification.
No failed attempt can skip directly to completion. Once `maxCorrections` is exhausted, the workflow returns `blocked`.
A permission block stops immediately without expanding authority or consuming a correction.
The SDK can also perform its own same-agent structured-output correction turns.
Those runtime-owned turns are separate from implementation correction rounds.

`completed` means the current digest passed these gates. It does not mean publication happened.
`blocked` covers denied access, required user input, source changes during inspection, an orchestrator stop, or exhausted corrections.
`failed` covers ordinary null or malformed agent output and a planner report that cannot proceed.
SDK rejections, cancellation, and unknown failures propagate rather than becoming successful or blocked reports.
Stopped results preserve the stage, correction count, historical digests, and validated stage reports.
Edits can remain after any stop or failure. There is no automatic rollback.

## Source evidence and replay

The fingerprint covers the actual owning checkout root, HEAD commit and symbolic ref, semantic staged index entries, and all Git-visible tracked and nonignored untracked entries.
Normal `git status` index-cache refreshes do not invalidate unchanged source.
File bytes are hashed as streams, including large and binary files, without an artificial byte or count cap.
Git output uses streamed process capture, not a 200 KiB `maxBuffer`.
Paths from Git use NUL-delimited raw filename bytes without shell interpolation.
Inventory records file modes, symlink target bytes without following links, and missing tracked paths.
A linked or missing ancestor is observed rather than followed or rejected as an edit permission rule.

The host snapshots before and after each inspection stage, including orchestrator calls.
Git-visible changes during those stages block completion.
Verification and review receipts carry host-observed digests. Both must match a final fingerprint.
The inventory is observational evidence, not an edit permission layer.
Ignored files, external files, nested submodule contents, empty directories, and most Git-internal files are outside that evidence guarantee.
Only the selected HEAD/ref and staged-entry facts cover Git internals.
Source snapshots are not an atomic filesystem transaction or a defense against hostile concurrent writers.
Keep the checkout exclusively owned until the run settles.

`acquireRunLease` stores a checkout-specific active lease and durable per-run attempt records under `~/.copilot/task-workflow-state/`.
These records require normal filesystem permission and live outside the checkout.
The same run ID cannot resume, even after a normal outcome releases its active lease.
A second fresh run ID cannot enter while an active lease remains.
Normal settled outcomes release only the active lease. Attempt records remain.
Unknown failures retain the lease because agent writes may be uncertain.
The workflow never automatically takes over or removes a stale lease.
Inspect the recorded PID/run ID and checkout diff first.
After confirming the owner stopped, manually resolve the exact reported active lease and use a newly authorized run ID.
Do not delete attempt records.
SDK memoization and journaling do not guarantee exactly-once side effects. This workflow blocks replay instead of retrying uncertain writes.

The child agents have no authorization to commit, push, create PRs, merge, deploy, or publish.
Their prompts preserve this boundary without tool filters.
The separately authorized outer owner inspects changes and handles publication under the repository's normal review rules.

## Run extension tests

```bash
	node --test .github/extensions/task-workflow/*.test.mjs
```

These Node built-in tests drive the public `taskWorkflow.run(ctx, { root })` with fake ordinary agents in real temporary Git repositories.
The injected root changes the actual filesystem and Git checkout, not a replacement workflow implementation.
Fixture agents perform actual reads, writes, commands, and a denied filesystem operation.
Source tests cover fingerprint semantics. These tests do not invoke a real Dynamic Workflow or prove the live SDK's tool capabilities.
Fixtures create commits only in temporary repositories and lease records beneath the current home directory.
Cleanup removes each fixture's temporary repository and corresponding lease directory.
Use a disposable home directory for isolated tests. The permission-denial fixture requires a non-root user and POSIX permission semantics.
The suite also exercises symbolic links, executable modes, and filenames containing tabs and newlines.
Windows test and runtime behavior require separate validation.
