import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { taskWorkflow } from "./workflow.mjs";
import {
  createRepositoryFixture, createWorkflowContext, createCorrectionWorkflowContext,
  runFixtureGitCommand, createStageReportFixture,
} from "./fixtures.mjs";

test("ordinary agents directly implement and independently verify a task", async t => {
  const root = await createRepositoryFixture(t);
  const ctx = createWorkflowContext(root);
  const result = await taskWorkflow.run(ctx, { root });
  assert.equal(result.status, "completed", JSON.stringify(result));
  assert.equal(await readFile(join(root, "settings.json"), "utf8"), '{"enabled":true}\n');
  assert.deepEqual(await readFile(join(root, "asset.bin")), Buffer.from([0, 255, 128]));
  assert.deepEqual(ctx.calls.filter(call => call.role !== "orchestrator").map(call => call.role),
    ["planner", "implementer", "verifier", "reviewer"]);
  assert.equal(result.verification.digest, result.digest);
  assert.equal(result.review.digest, result.digest);
  assert.equal(Object.hasOwn(taskWorkflow, "agents"), false);
  assert.equal(Object.hasOwn(taskWorkflow.meta, "limits"), false);
});

test("check failures and independent findings consume finite corrections and fresh receipts", async t => {
  const root = await createRepositoryFixture(t);
  const ctx = createCorrectionWorkflowContext(root);
  const result = await taskWorkflow.run(ctx, { root });
  assert.equal(result.status, "completed", JSON.stringify(result));
  assert.equal(result.corrections, 2);
  const verification = ctx.calls.filter(call => call.role === "verifier");
  assert.equal(verification.length, 3);
  assert.equal(new Set(verification.map(call => call.digest)).size, 3);
  assert.equal(ctx.calls.filter(call => call.role === "reviewer").length, 2);
  assert.equal(new Set(ctx.calls.map(call => call.label)).size, ctx.calls.length);
  assert.equal(result.verification.digest, result.digest);
  assert.equal(result.review.digest, result.digest);
  assert.match(await readFile(join(root, "generated.mjs"), "utf8"), /value = 3/);
});

test("zero corrections blocks at the first actual command failure", async t => {
  const root = await createRepositoryFixture(t);
  const ctx = createCorrectionWorkflowContext(root);
  ctx.args.maxCorrections = 0;
  const result = await taskWorkflow.run(ctx, { root });
  assert.equal(result.status, "blocked");
  assert.match(result.reason, /allowance exhausted/);
  assert.equal(result.corrections, 0);
  assert.equal(result.reports.at(-1).report.checks[0].outcome, "failed");
  assert.equal(ctx.calls.some(call => call.role === "reviewer"), false);
});

test("large task, report output, binary and more than 100 files have no workflow cap", async t => {
  const root = await createRepositoryFixture(t);
  const task = "Implement fixtures. " + "x".repeat(220 * 1024);
  const ctx = createWorkflowContext(root, {
    async implementer() {
      for (let index = 0; index < 110; index++) {
        await writeFile(join(root, `config-${index}.json`), "{}\n");
      }
      await writeFile(join(root, "large.bin"), Buffer.alloc(300 * 1024, 255));
      await writeFile(join(root, "generated.mjs"), "export const complete = true;\n");
      return createStageReportFixture();
    },
    verifier() {
      const command = 'node -e \'process.stdout.write("x".repeat(220 * 1024))\'';
      const evidence = execFileSync(process.execPath, ["-e", 'process.stdout.write("x".repeat(220 * 1024))']).toString();
      return createStageReportFixture({ evidence: ["Executed Node."], checks: [{ command, outcome: "passed", evidence }] });
    },
  }, { task });
  const result = await taskWorkflow.run(ctx, { root });
  assert.equal(result.status, "completed", JSON.stringify(result));
  assert.equal(ctx.calls[0].task, task);
  assert.ok(result.verification.report.checks[0].evidence.length > 200 * 1024);
  assert.equal((await readFile(join(root, "large.bin"))).length, 300 * 1024);
});

test("ordinary implementation can write ignored configuration and use symlinks", async t => {
  const root = await createRepositoryFixture(t);
  await writeFile(join(root, ".gitignore"), "cache/\n");
  const ctx = createWorkflowContext(root, { async implementer() {
    await mkdir(join(root, "cache"));
    await writeFile(join(root, "cache", "tool.config.json"), '{"fixture":true}\n');
    await symlink("seed.txt", join(root, "alias"));
    await writeFile(join(root, "alias"), "Updated through the symlink with ordinary tools.\n");
    await writeFile(join(root, "generated.mjs"), "export const complete = true;\n");
    return createStageReportFixture();
  } });
  const result = await taskWorkflow.run(ctx, { root });
  assert.equal(result.status, "completed");
  assert.match(await readFile(join(root, "cache", "tool.config.json"), "utf8"), /fixture/);
  assert.match(await readFile(join(root, "seed.txt"), "utf8"), /through the symlink/);
});

for (const role of ["planner", "verifier", "reviewer", "orchestrator"]) {
  test(`a ${role} write invalidates read-only stage evidence`, async t => {
    const root = await createRepositoryFixture(t);
    const ctx = createWorkflowContext(root, { async [role]() {
      await writeFile(join(root, "unexpected.txt"), "Source changed.\n");
      return role === "orchestrator" ? { action: "continue", reason: "Proceed." } : createStageReportFixture();
    } });
    const result = await taskWorkflow.run(ctx, { root });
    assert.equal(result.status, "blocked");
    assert.match(result.reason, /changed Git-visible source/);
    assert.notEqual(result.stage, "completed");
  });
}

test("normal permission denial stays blocked with its evidence and no correction", async t => {
  const root = await createRepositoryFixture(t);
  const directory = join(root, "denied");
  await mkdir(directory, { mode: 0o500 });
  const ctx = createWorkflowContext(root, { async implementer() {
    try {
      await writeFile(join(directory, "config.json"), "{}");
      assert.fail("The fixture write must be denied.");
    } catch (error) {
      assert.ok(["EACCES", "EPERM"].includes(error.code));
      return createStageReportFixture({ status: "blocked", summary: "Normal write permission denied.",
        evidence: [error.code], limitations: ["Cannot write denied/config.json."] });
    }
  } }, { maxCorrections: 2 });
  const result = await taskWorkflow.run(ctx, { root });
  assert.equal(result.status, "blocked");
  assert.equal(result.corrections, 0);
  assert.equal(result.reports.at(-1).report.status, "blocked");
  assert.equal(ctx.calls.some(call => call.role === "verifier"), false);
});

for (const value of [null, { summary: "Missing structured fields." }]) {
  test(`ordinary ${value === null ? "null" : "malformed"} agent output fails without pretending blocked`, async t => {
    const root = await createRepositoryFixture(t);
    const ctx = createWorkflowContext(root, { planner() { return value; } });
    const result = await taskWorkflow.run(ctx, { root });
    assert.equal(result.status, "failed");
    const replay = await taskWorkflow.run(ctx, { root });
    assert.equal(replay.status, "blocked");
    assert.equal(ctx.calls.length, 1);
    const fresh = await taskWorkflow.run(createWorkflowContext(root), { root });
    assert.equal(fresh.status, "completed");
  });
}

test("SDK hard failure after a write propagates and retains the fresh-ID lease", async t => {
  const root = await createRepositoryFixture(t);
  const failure = new Error("SDK transport disconnected.");
  failure.name = "ConnectionError";
  failure.code = "EACCES";
  const ctx = createWorkflowContext(root, { async implementer() {
    await writeFile(join(root, "uncertain.json"), "{}\n");
    throw failure;
  } });
  await assert.rejects(taskWorkflow.run(ctx, { root }), error => error === failure);
  assert.equal(await readFile(join(root, "uncertain.json"), "utf8"), "{}\n");
  const count = ctx.calls.length;
  assert.equal((await taskWorkflow.run(ctx, { root })).status, "blocked");
  assert.equal(ctx.calls.length, count);
  const fresh = createWorkflowContext(root);
  const result = await taskWorkflow.run(fresh, { root });
  assert.equal(result.status, "blocked");
  assert.match(result.reason, /Lease\/attempt already exists/);
  assert.equal(fresh.calls.length, 0);
});

for (const value of [undefined, null, -1, 0.1, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
  test(`maxCorrections ${String(value)} never silently gets a default`, async t => {
    const root = await createRepositoryFixture(t);
    const ctx = createWorkflowContext(root, {}, { maxCorrections: value });
    assert.equal((await taskWorkflow.run(ctx, { root })).status, "blocked");
    assert.equal(ctx.calls.length, 0);
  });
}

test("the sole task string accepts issue URLs and rejects obsolete list arguments", async t => {
  const root = await createRepositoryFixture(t);
  const task = "https://github.com/Gundwane21/ai-jobs/issues/126";
  const ctx = createWorkflowContext(root, {}, { task });
  assert.equal((await taskWorkflow.run(ctx, { root })).status, "completed");
  assert.equal(ctx.calls[0].task, task);
  const obsolete = createWorkflowContext(root, {}, { writablePaths: ["settings.json"] });
  assert.equal((await taskWorkflow.run(obsolete, { root })).status, "blocked");
  assert.equal(obsolete.calls.length, 0);
});

for (const action of ["blocked", "completed"]) {
  test(`orchestrator ${action} cannot bypass deterministic stages`, async t => {
    const root = await createRepositoryFixture(t);
    const ctx = createWorkflowContext(root, { orchestrator() {
      return { action, reason: "Evidence does not support continuing." };
    } });
    const result = await taskWorkflow.run(ctx, { root });
    assert.equal(result.status, action === "blocked" ? "blocked" : "failed");
    assert.equal(ctx.calls.some(call => call.role === "implementer"), false);
  });
}

test("a verifier cannot complete without nonempty actual check evidence", async t => {
  const root = await createRepositoryFixture(t);
  const ctx = createWorkflowContext(root, { verifier() { return createStageReportFixture(); } });
  const result = await taskWorkflow.run(ctx, { root });
  assert.equal(result.status, "failed");
  assert.match(result.reason, /nonempty check execution evidence/);
  assert.equal(ctx.calls.some(call => call.role === "reviewer"), false);
});

test("normal git status refresh during verification does not invalidate source", async t => {
  const root = await createRepositoryFixture(t);
  const ctx = createWorkflowContext(root, { verifier() {
    const evidence = runFixtureGitCommand(root, "status", "--porcelain");
    return createStageReportFixture({ checks: [{ command: "git status --porcelain", outcome: "passed", evidence }] });
  } });
  const result = await taskWorkflow.run(ctx, { root });
  assert.equal(result.status, "completed");
  assert.equal(result.verification.digest, result.review.digest);
});

for (const nextAction of ["review", "completed"]) {
  test(`changed bytes before ${nextAction} cannot reuse current receipts`, async t => {
    const root = await createRepositoryFixture(t);
    const ctx = createWorkflowContext(root, { async orchestrator(packet) {
      if (packet.nextAction === nextAction) {
        await writeFile(join(root, "generated.mjs"), "export const stale = true;\n");
      }
      return { action: "continue", reason: "Proceed using reported evidence." };
    } });
    const result = await taskWorkflow.run(ctx, { root });
    assert.equal(result.status, "blocked");
    assert.match(result.reason, /evidence is stale/);
    assert.equal(result.reports.some(receipt => receipt.role === "verifier"), true);
    if (nextAction === "completed") {
      assert.equal(result.reports.some(receipt => receipt.role === "reviewer"), true);
    }
  });
}
