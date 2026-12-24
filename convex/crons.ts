import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("delete old demo files", { hours: 1 }, internal.cleanup.run, {});

// Numbers that have gone quiet are deleted and their places freed.
crons.interval("free quiet chat places", { hours: 1 }, internal.chat.sweep, {});

// Group messages: files go after a day, words and checks after seven.
crons.interval("delete old group messages", { hours: 1 }, internal.groupCleanup.old, {});

crons.interval("delete old sample groups", { hours: 1 }, internal.groupCleanup.samples, {});

export default crons;
