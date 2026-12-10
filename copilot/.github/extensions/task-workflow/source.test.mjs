import assert from "node:assert/strict";
import { chmod, mkdir, readFile, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { captureSourceSnapshot, runGitCommand } from "./source.mjs";
import { taskWorkflow } from "./workflow.mjs";
import { createWorkflowContext, createRepositoryFixture, runFixtureGitCommand } from "./fixtures.mjs";

test("semantic index survives cache refresh but tracks staged entries, ref, HEAD and modes", async t => {
  const root = await createRepositoryFixture(t);
  const initial = await captureSourceSnapshot(root);
  const index = join(root, runFixtureGitCommand(root, "rev-parse", "--git-path", "index").trim());
  const cached = await readFile(index);
  const later = new Date(Date.now() + 3000);
  await utimes(join(root, "seed.txt"), later, later);
  runFixtureGitCommand(root, "update-index", "--refresh");
  runFixtureGitCommand(root, "status", "--porcelain");
  assert.notDeepEqual(await readFile(index), cached);
  assert.equal((await captureSourceSnapshot(root)).digest, initial.digest);
  await writeFile(join(root, "seed.txt"), "Updated bytes.\n");
  const unstaged = await captureSourceSnapshot(root);
  assert.notEqual(unstaged.digest, initial.digest);
  runFixtureGitCommand(root, "add", "seed.txt");
  const staged = await captureSourceSnapshot(root);
  assert.notEqual(staged.digest, unstaged.digest);
  runFixtureGitCommand(root, "checkout", "-qb", "another-ref");
  const switched = await captureSourceSnapshot(root);
  assert.notEqual(switched.digest, staged.digest);
  runFixtureGitCommand(root, "commit", "-qm", "Updated seed");
  const committed = await captureSourceSnapshot(root);
  assert.notEqual(committed.digest, switched.digest);
  await chmod(join(root, "seed.txt"), 0o755);
  assert.notEqual((await captureSourceSnapshot(root)).digest, committed.digest);
});

test("raw filename bytes, missing files, binaries and symlink targets are honest inventory", async t => {
  const root = await createRepositoryFixture(t);
  const unusual = Buffer.from(root + "/tab\tline\n-ü");
  await writeFile(unusual, Buffer.from([0, 255, 128]));
  await symlink("seed.txt", join(root, "alias"));
  await symlink("absent", join(root, "dangling"));
  runFixtureGitCommand(root, "add", ".");
  const initial = await captureSourceSnapshot(root);
  await rm(join(root, "seed.txt"));
  const missing = await captureSourceSnapshot(root);
  assert.notEqual(missing.digest, initial.digest);
  await rm(join(root, "dangling"));
  await symlink("another-absent", join(root, "dangling"));
  assert.notEqual((await captureSourceSnapshot(root)).digest, missing.digest);
  await writeFile(join(root, "seed.txt"), "Read this with ordinary tools.\n");
  assert.equal((await taskWorkflow.run(createWorkflowContext(root), { root })).status, "completed");
});

test("symlink inventory does not follow external target bytes", async t => {
  const root = await createRepositoryFixture(t);
  const target = root + "-external";
  t.after(() => rm(target, { force: true }));
  await writeFile(target, "First external content.");
  await symlink(target, join(root, "external-link"));
  const initial = await captureSourceSnapshot(root);
  await writeFile(target, "Changed external content.");
  assert.equal((await captureSourceSnapshot(root)).digest, initial.digest);
});

test("tracked ancestors replaced by links are observed without following them", async t => {
  const root = await createRepositoryFixture(t);
  await mkdir(join(root, "nested"));
  runFixtureGitCommand(root, "mv", "seed.txt", "nested/seed.txt");
  runFixtureGitCommand(root, "commit", "-qm", "Rename seed");
  const before = await captureSourceSnapshot(root);
  await rm(join(root, "nested"), { recursive: true });
  await symlink("absent", join(root, "nested"));
  assert.notEqual((await captureSourceSnapshot(root)).digest, before.digest);
});

test("Git capture and streamed file hashing accept binary content beyond 200 KiB", async t => {
  const root = await createRepositoryFixture(t);
  const content = Buffer.alloc(512 * 1024, 255);
  await writeFile(join(root, "large.bin"), content);
  runFixtureGitCommand(root, "add", "large.bin");
  runFixtureGitCommand(root, "commit", "-qm", "Large binary");
  const actual = await runGitCommand(root, ["show", "HEAD:large.bin"]);
  assert.deepEqual(actual, content);
  const before = await captureSourceSnapshot(root);
  content[content.length - 1] = 128;
  await writeFile(join(root, "large.bin"), content);
  assert.notEqual((await captureSourceSnapshot(root)).digest, before.digest);
  assert.equal((await readFile(join(root, "large.bin"))).at(-1), 128);
});
