import { defineApp } from "convex/server";
import actionRetrier from "@convex-dev/action-retrier/convex.config.js";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import staticHosting from "@convex-dev/static-hosting/convex.config.js";
import workflow from "@convex-dev/workflow/convex.config.js";

// The website owns the root URL, so the app's own HTTP routes live under /api.
const app = defineApp({ httpPrefix: "/api" });

app.use(workflow);
app.use(rateLimiter);
app.use(actionRetrier);
app.use(staticHosting, { httpPrefix: "/" });

export default app;
