import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { lstat, readlink, realpath } from "node:fs/promises";
import { sep } from "node:path";
import { WorkflowStop } from "./state.mjs";

export async function runGitCommand(root, args, allowedCodes = [0]) {
  const child = spawn("git", args, { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  const stdout = [];
  const stderr = [];
  child.stdout.on("data", chunk => stdout.push(chunk));
  child.stderr.on("data", chunk => stderr.push(chunk));
  const code = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
  if (!allowedCodes.includes(code)) {
    throw new Error(`git ${args[0]} exited ${code}: ${Buffer.concat(stderr).toString()}`);
  }
  return Buffer.concat(stdout);
}

function parseGitPathInventory(bytes) {
  const paths = new Map();
  let start = 0;
  for (let end = 0; end < bytes.length; end++) {
    if (bytes[end] !== 0) continue;
    const path = bytes.subarray(start, end);
    paths.set(path.toString("hex"), path);
    start = end + 1;
  }
  return [...paths.values()].sort(Buffer.compare);
}

function buildAbsolutePathBytes(root, path) {
  return Buffer.concat([Buffer.from(root + sep), path]);
}

async function hashFileContents(path) {
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(path)) digest.update(chunk);
  return digest.digest("hex");
}

async function readFilesystemEntryState(root, path) {
  const absolute = buildAbsolutePathBytes(root, path);
  try {
    const stat = await lstat(absolute);
    const mode = stat.mode;
    if (stat.isSymbolicLink()) {
      return { mode, target: (await readlink(absolute, { encoding: "buffer" })).toString("base64") };
    }
    if (stat.isFile()) return { mode, hash: await hashFileContents(absolute) };
    return { mode, kind: stat.isDirectory() ? "directory" : "special" };
  } catch (error) {
    if (["ENOENT", "ENOTDIR"].includes(error.code)) return { missing: true };
    throw error;
  }
}

async function readInventoryEntry(root, path) {
  for (let end = 0; end < path.length; end++) {
    if (path[end] !== 47) continue;
    const parent = path.subarray(0, end);
    const state = await readFilesystemEntryState(root, parent);
    if (state.target !== undefined || state.missing || state.kind !== "directory") {
      return { path: path.toString("base64"), ancestor: parent.toString("base64"), state };
    }
  }
  return { path: path.toString("base64"), state: await readFilesystemEntryState(root, path) };
}

export async function resolveCheckoutRoot(root) {
  const canonical = await realpath(root);
  const bytes = await runGitCommand(canonical, ["rev-parse", "--show-toplevel"]);
  const top = bytes.subarray(0, bytes.length - 1).toString();
  if (canonical !== await realpath(top)) throw new WorkflowStop("blocked", "Expected the owning checkout root.");
  return canonical;
}

export async function captureSourceSnapshot(root) {
  const head = await runGitCommand(root, ["rev-parse", "--verify", "HEAD"]);
  const ref = await runGitCommand(root, ["symbolic-ref", "-q", "HEAD"], [0, 1]);
  const index = await runGitCommand(root, ["ls-files", "--stage", "-z"]);
  const visible = await runGitCommand(root, ["ls-files", "-c", "-o", "--exclude-standard", "-z"]);
  const digest = createHash("sha256");
  for (const part of [root, head.toString("hex"), ref.toString("hex"), index.toString("hex")]) {
    digest.update(JSON.stringify(part));
  }
  for (const path of parseGitPathInventory(visible)) {
    digest.update(JSON.stringify(await readInventoryEntry(root, path)));
  }
  return { digest: digest.digest("hex") };
}
