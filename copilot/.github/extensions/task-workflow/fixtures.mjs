import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

export function runFixtureGitCommand(root, ...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" });
}

export async function createRepositoryFixture(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "ordinary-workflow-")));
  runFixtureGitCommand(root, "init", "-q");
  runFixtureGitCommand(root, "config", "user.name", "Workflow fixture");
  runFixtureGitCommand(root, "config", "user.email", "fixture@example.invalid");
  await writeFile(join(root, "seed.txt"), "Read this with ordinary tools.\n");
  runFixtureGitCommand(root, "add", ".");
  runFixtureGitCommand(root, "commit", "-qm", "Fixture");
  t.after(async () => {
    await rm(root, { recursive: true, force: true });
    const key = createHash("sha256").update(root).digest("hex");
    await rm(join(homedir(), ".copilot", "task-workflow-state", key), {
      recursive: true, force: true,
    });
  });
  return root;
}

export function createStageReportFixture(overrides = {}) {
  return {
    status: "passed", summary: "Inspected the task and current checkout.",
    evidence: ["Read seed.txt in the owning checkout."], checks: [], limitations: [],
    ...overrides,
  };
}

async function applyFixtureChanges(root) {
  assert.match(await readFile(join(root, "seed.txt"), "utf8"), /ordinary tools/);
  await writeFile(join(root, "settings.json"), '{"enabled":true}\n');
  await writeFile(join(root, ".env.fixture"), "FIXTURE=1\n");
  await writeFile(join(root, "asset.bin"), Buffer.from([0, 255, 128]));
  await writeFile(join(root, "generated.mjs"), "export const enabled = true;\n");
  assert.equal(await readFile(join(root, ".env.fixture"), "utf8"), "FIXTURE=1\n");
  assert.deepEqual(await readFile(join(root, "asset.bin")), Buffer.from([0, 255, 128]));
  return createStageReportFixture({ summary: "Read the seed and created config, JSON, binary, and source." });
}

function verifyFixtureChanges(root) {
  let outcome = "passed";
  let evidence = "Exited 0.";
  try { execFileSync(process.execPath, ["--check", "generated.mjs"], { cwd: root, stdio: "pipe" }); }
  catch (error) {
    outcome = "failed";
    evidence = error.stderr.toString();
  }
  return createStageReportFixture({ status: outcome, checks: [{
    command: "node --check generated.mjs", outcome, evidence,
  }] });
}

async function reviewFixtureChanges(root) {
  const actual = await readFile(join(root, "generated.mjs"), "utf8");
  assert.match(actual, /export const/);
  return createStageReportFixture({ summary: "Inspected the actual generated source independently.", evidence: [actual] });
}

export function createWorkflowContext(root, overrides = {}, args = {}) {
  const ctx = {
    runId: randomUUID(), args: { task: "Implement the fixture task.", maxCorrections: 0, ...args },
    calls: [], signal: new AbortController().signal,
    phase() {},
    async agent(prompt, options) {
      assert.deepEqual(Object.keys(options).sort(), ["label", "schema"]);
      const packet = JSON.parse(prompt);
      ctx.calls.push({ ...packet, label: options.label });
      if (overrides[packet.role]) return overrides[packet.role](packet, options);
      if (packet.role === "implementer") return applyFixtureChanges(root);
      if (packet.role === "verifier") return verifyFixtureChanges(root);
      if (packet.role === "reviewer") return reviewFixtureChanges(root);
      if (packet.role === "orchestrator") {
        return { action: "continue", reason: "Current evidence supports this transition." };
      }
      return createStageReportFixture();
    },
  };
  return ctx;
}

export function createCorrectionWorkflowContext(root) {
  let version = 0;
  return createWorkflowContext(root, {
    async implementer() {
      version++;
      const value = version === 1 ? ";" : String(version);
      await writeFile(join(root, "generated.mjs"), `export const value = ${value};\n`);
      return createStageReportFixture();
    },
    verifier() {
      return verifyFixtureChanges(root);
    },
    async reviewer() {
      const actual = await readFile(join(root, "generated.mjs"), "utf8");
      const passed = actual.includes("value = 3;");
      return createStageReportFixture({ status: passed ? "passed" : "changes_requested", evidence: [actual],
        summary: passed ? "Confirmed value 3." : "Use value 3 to satisfy the task." });
    },
  }, { task: "Set value to 3.", maxCorrections: 2 });
}
