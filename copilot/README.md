# Install the Copilot workflow and reviewer

Copy these artifacts into a consumer repository to reuse the existing
`development-dynamic-workflow` and the separate `unclude-bob-reviewer-agent`.
This directory is a distribution package. Copilot does not auto-discover it here.
It is neither a skill nor a GitHub Actions workflow.

## Check prerequisites

Use a trusted Git checkout with an existing HEAD commit. The Copilot runtime must
support project extensions, Dynamic Workflows, and ordinary child-agent execution.
It must supply `defineWorkflow` and `joinSession` through its bundled
`@microsoft/copilot-sdk/extension`. Do not install an npm SDK into the consumer.
Node.js and Git must be on `PATH`.

Runtime eligibility, managed policy, trust, and normal permissions still apply.
If the extension tools or workflow tools are unavailable, setup is blocked.
Do not substitute a schedule, bypass permissions, or claim that registration ran
the workflow. No minimum Copilot version has been established by this port.
Windows runtime support has not been validated.

Keep the consumer checkout exclusively owned during a run. The workflow needs
normal source access and writable `~/.copilot/task-workflow-state/` lease storage.
Issue URLs also require the session's ordinary authenticated issue-reading tools.

## Copy the workflow

Set the package and consumer paths below. Review existing destination files before
copying. These commands overwrite matching files but do not delete obsolete files.
Do not create a second `task-workflow` directory inside the destination.

On macOS or Linux:

```sh
	package="/absolute/path/to/magical-skills/copilot"
	consumer="/absolute/path/to/consumer"
	mkdir -p "$consumer/.github/extensions/task-workflow"
	cp -R "$package/.github/extensions/task-workflow/." "$consumer/.github/extensions/task-workflow/"
```

In PowerShell:

```powershell
	$Package = "C:\path\to\magical-skills\copilot"
	$Consumer = "C:\path\to\consumer"
	New-Item -ItemType Directory -Force "$Consumer\.github\extensions\task-workflow" | Out-Null
	Copy-Item "$Package\.github\extensions\task-workflow\*" "$Consumer\.github\extensions\task-workflow\" -Recurse -Force
```

Copy the directory's **contents**. Keep all eight `.mjs` files together.
The installed `workflow.mjs` resolves `../../..` to the consumer root.
Running the distribution copy in place resolves `copilot/` instead and is blocked.
Do not install this package in the user's personal extension directory.

## Register and inspect the workflow

Open the consumer root in Copilot with project extensions enabled. Ask Copilot to
make these tool calls in order:

1. `extensions_reload` with `{}` after installation, in each new session, and after extension changes.
2. `extensions_manage` with `{"operation":"inspect","name":"project:task-workflow"}`.
3. `dynamic_workflows_manage` with `{"operation":"inspect","name":"development-dynamic-workflow"}`.

These are tool names, not slash commands. Registration is not execution.
If inspection fails, inspect the extension's returned log path and fix setup before
requesting a run.

## Request a task explicitly

Only when you intend to execute a development task, ask Copilot to call
`run_dynamic_workflow` with:

```json
	{
	  "name": "development-dynamic-workflow",
	  "args": {
	    "task": "Describe the development task or provide its issue URL.",
	    "maxCorrections": 1
	  }
	}
```

Both `task` and `maxCorrections` are required. The latter is a nonnegative finite
safe integer. Zero allows the initial attempt without corrections.
Do not supply obsolete path or check lists. This example adds no credit, timeout,
or subagent ceilings. Model and permission defaults remain inherited.

Use `dynamic_workflows_manage` with `operation: "inspect-run"` and the returned
`runId`. Read both the runtime status and `result.status`, then inspect the diff.
The workflow plans, implements, verifies, and reviews independently. Deterministic
stages validate structured reports and decision receipts against source fingerprints.
It never commits, pushes, creates a PR, merges, deploys, or publishes.

Keep edits for inspection after a blocked or failed run. There is no automatic
rollback. Never delete permanent attempt records or replay a run ID.
Unknown failures retain an active lease and require manual inspection before
recovery. See the [workflow reference](docs/agents/task-workflow.md) for the exact
failure behavior, evidence limits, correction rules, and lease recovery constraints.

## Install the reviewer separately

The workflow uses ordinary independent agent calls. Installing the reviewer does
not bind it to a workflow stage. To use the reviewer separately, copy both the agent
and its required research document. Keep their relative paths.

On macOS or Linux, using the same variables:

```sh
	mkdir -p "$consumer/.github/agents" "$consumer/docs/research"
	cp "$package/.github/agents/unclude-bob-reviewer-agent.agent.md" "$consumer/.github/agents/"
	cp "$package/docs/research/clean-code-review-principles.md" "$consumer/docs/research/"
```

In PowerShell, using the same variables:

```powershell
	New-Item -ItemType Directory -Force "$Consumer\.github\agents", "$Consumer\docs\research" | Out-Null
	Copy-Item "$Package\.github\agents\unclude-bob-reviewer-agent.agent.md" "$Consumer\.github\agents\" -Force
	Copy-Item "$Package\docs\research\clean-code-review-principles.md" "$Consumer\docs\research\" -Force
```

Start a new consumer Copilot CLI session if needed for agent discovery. Supply a
diff with exact base and head revisions, or explicit target files. For example:

```sh
	copilot --agent=unclude-bob-reviewer-agent --prompt "Review README.md only. Return findings without edits."
```

Preserve `unclude` in both the filename and agent name. The upstream profile omits
model and tool overrides. Host permissions still apply. A review request asks for
findings, but this profile does not enforce read-only tools. Desktop agent loading
and live reviewer behavior remain unverified.

## Verify the packaged files

From the magical-skills repository root:

```sh
	node --test copilot/.github/extensions/task-workflow/*.test.mjs
```

In PowerShell:

```powershell
	$Tests = Get-ChildItem "copilot/.github/extensions/task-workflow/*.test.mjs"
	node --test @($Tests.FullName)
```

These tests use fake agents, temporary Git repositories, actual filesystem
operations, and home-directory lease records. Use a disposable home directory.
Run as a non-root POSIX user for the permission-denial test. The tests do not
register an extension or execute a live workflow. Windows tests are unverified.
See the [fixture details](docs/agents/task-workflow.md#run-extension-tests) before
running them.

## Source provenance

The source is `Gundwane21/ai-jobs` at commit
`8a830d294e8ffc4d58163194f6fcdaaf2b5edb51`.
The current upstream reviewer resolved to the same commit when this port was made.
Its exact path is `.github/agents/unclude-bob-reviewer-agent.agent.md`, with Git blob
`896efd29d2375faf671b49b164d2d732f7be8c4d`.

All eight extension modules and the reviewer profile are verbatim copies.
The research document changes only the source `CODING_STANDARDS.md` link and the
Python-repository assumption. The workflow reference adapts upstream instructions
to this package's installation paths and removes source-only style assumptions.
No consumer language, verification command registry, model, or reviewer binding is
hard-coded into the workflow.
