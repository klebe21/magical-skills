import { createHash } from "node:crypto";
import { lstat, mkdir, open, realpath, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { join, sep } from "node:path";

function createContentDigest(value) {
  return createHash("sha256").update(value).digest("hex");
}

export class WorkflowStop extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function isNonemptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function parseWorkflowRequest(args) {
  if (!args || typeof args !== "object" || Array.isArray(args) ||
      Object.keys(args).some(key => !["task", "maxCorrections"].includes(key)) ||
      !isNonemptyString(args.task)) throw new WorkflowStop("blocked", "Supply task text or an issue URL in task.");
  if (!Number.isSafeInteger(args.maxCorrections) || args.maxCorrections < 0) {
    throw new WorkflowStop("blocked", "Explicit nonnegative finite safe-integer maxCorrections is required.");
  }
  return args;
}

async function prepareLeaseDirectory(root) {
  let directory = await realpath(homedir());
  for (const component of [".copilot", "task-workflow-state", createContentDigest(root)]) {
    directory = join(directory, component);
    if (directory === root || directory.startsWith(root + sep)) {
      throw new WorkflowStop("blocked", "Lease storage must be outside the checkout.");
    }
    try { await mkdir(directory, { mode: 0o700 }); }
    catch (error) { if (error.code !== "EEXIST") throw error; }
    if (!(await lstat(directory)).isDirectory()) {
      throw new WorkflowStop("blocked", `Invalid or linked lease directory: ${directory}`);
    }
  }
  return directory;
}

async function createExclusiveOwnerRecord(path, owner) {
  let handle;
  try {
    handle = await open(path, "wx", 0o600);
    await handle.writeFile(JSON.stringify(owner));
    await handle.sync();
  } catch (error) {
    if (error.code === "EEXIST") {
      throw new WorkflowStop("blocked", `Lease/attempt already exists at ${path}. Inspect the owner and checkout; manual recovery only, then use a fresh run ID.`);
    }
    throw error;
  } finally {
    await handle?.close();
  }
}

export async function acquireRunLease(root, runId) {
  const directory = await prepareLeaseDirectory(root);
  const owner = { root, runId, pid: process.pid };
  await createExclusiveOwnerRecord(join(directory, `attempt-${createContentDigest(runId)}`), owner);
  const lock = join(directory, "active");
  await createExclusiveOwnerRecord(lock, owner);
  return () => unlink(lock);
}

export function buildStoppedResult(error, state) {
  if (state.awaitingAgent) throw error;
  if (["EACCES", "EPERM"].includes(error?.code)) {
    error = new WorkflowStop("blocked", `Normal filesystem/process permission denied: ${error.message}`);
  }
  if (!(error instanceof WorkflowStop)) throw error;
  return {
    status: error.status, reason: error.message, stage: state.stage,
    corrections: state.corrections, baselineDigest: state.baselineDigest,
    lastKnownDigest: state.digest, reports: state.reports,
  };
}
