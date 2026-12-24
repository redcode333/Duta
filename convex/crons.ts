import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("delete old demo files", { hours: 1 }, internal.cleanup.run, {});

export default crons;
