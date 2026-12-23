import { WorkflowManager, vWorkflowId } from "@convex-dev/workflow";
import type { Infer } from "convex/values";
import { components } from "./_generated/api";

export const workflow = new WorkflowManager(components.workflow);

export type WorkflowId = Infer<typeof vWorkflowId>;
