import { fileURLToPath } from "node:url";
import { acquireRunLease, parseWorkflowRequest, buildStoppedResult, WorkflowStop, isNonemptyString } from "./state.mjs";
import { resolveCheckoutRoot, captureSourceSnapshot } from "./source.mjs";
import { requestAgentReport, requestStageDecision } from "./reports.mjs";

async function planDevelopmentTask(ctx, state) {
  ctx.phase("Planning");
  const receipt = await requestAgentReport(ctx, state, "planner");
  if (receipt.report.status !== "passed") throw new WorkflowStop("failed", receipt.report.summary);
  state.plan = receipt.report.summary;
  await requestStageDecision(ctx, state, "implementation", receipt);
}

async function runDevelopmentAttempt(ctx, state) {
  state.stage = "implementation";
  state.verification = null;
  state.review = null;
  ctx.phase("Implementation");
  const receipt = await requestAgentReport(ctx, state, "implementer");
  if (receipt.report.status !== "passed") return receipt;
  await requestStageDecision(ctx, state, "verification", receipt);
  state.stage = "verification";
  ctx.phase("Verification");
  state.verification = await requestAgentReport(ctx, state, "verifier");
  if (state.verification.report.status !== "passed") return state.verification;
  if (!state.verification.report.evidence.length || !state.verification.report.checks.length) {
    throw new WorkflowStop("failed", "Verifier must supply actual nonempty check execution evidence.");
  }
  await requestStageDecision(ctx, state, "review", state.verification);
  state.stage = "review";
  ctx.phase("Review");
  state.review = await requestAgentReport(ctx, state, "reviewer");
  return state.review;
}

async function completeDevelopmentTask(ctx, state) {
  await requestStageDecision(ctx, state, "completed", {
    verification: state.verification, review: state.review,
  });
  const current = await captureSourceSnapshot(state.root);
  if (!state.verification || !state.review || current.digest !== state.digest ||
      state.verification.digest !== current.digest || state.review.digest !== current.digest) {
    throw new WorkflowStop("blocked", "Stale verification or review receipt.");
  }
  state.stage = "completed";
  ctx.phase("Completed");
  return {
    status: "completed", reason: "Current source verified and independently reviewed.",
    corrections: state.corrections, digest: current.digest, baselineDigest: state.baselineDigest,
    changed: current.digest !== state.baselineDigest,
    verification: state.verification, review: state.review,
    publication: "Not performed. The separately authorized outer owner handles publication.",
  };
}

async function runDevelopmentStages(ctx, state) {
  const initial = await captureSourceSnapshot(state.root);
  state.baselineDigest = initial.digest;
  state.digest = initial.digest;
  await planDevelopmentTask(ctx, state);
  while (true) {
    const receipt = await runDevelopmentAttempt(ctx, state);
    if (receipt === state.review && receipt.report.status === "passed") return completeDevelopmentTask(ctx, state);
    if (state.corrections >= state.args.maxCorrections) {
      throw new WorkflowStop("blocked", "Finite correction allowance exhausted. Inspect the remaining changes.");
    }
    await requestStageDecision(ctx, state, "correction", receipt);
    state.corrections++;
  }
}

async function runDevelopmentWorkflow(ctx, { root = fileURLToPath(new URL("../../..", import.meta.url)) } = {}) {
  let release;
  let settled = false;
  const state = { stage: "planning", corrections: 0, reports: [], plan: null, digest: null, baselineDigest: null };
  try {
    state.args = parseWorkflowRequest(ctx.args);
    state.root = await resolveCheckoutRoot(root);
    if (!isNonemptyString(ctx.runId)) throw new WorkflowStop("blocked", "Missing durable run ID.");
    release = await acquireRunLease(state.root, ctx.runId);
    const result = await runDevelopmentStages(ctx, state);
    settled = true;
    return result;
  } catch (error) {
    const result = buildStoppedResult(error, state);
    settled = true;
    return result;
  } finally {
    // Unknown failures retain the lease because agent writes may be uncertain.
    if (release && settled) await release();
  }
}

export const taskWorkflow = {
  meta: {
    name: "development-dynamic-workflow",
    description: "Manual development task with normal Copilot agents, independent verification/review, and explicit maxCorrections. Never publishes.",
    phases: ["Planning", "Implementation", "Verification", "Review", "Completed"].map(title => ({ title })),
    argsSchema: {
      type: "object", required: ["task", "maxCorrections"], additionalProperties: false,
      properties: { task: { type: "string" }, maxCorrections: { type: "integer" } },
    },
  },
  run: runDevelopmentWorkflow,
};
