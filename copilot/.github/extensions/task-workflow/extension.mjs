import { defineWorkflow, joinSession } from "@microsoft/copilot-sdk/extension";
import { taskWorkflow } from "./workflow.mjs";

await joinSession({ workflows: [defineWorkflow(taskWorkflow)] });
