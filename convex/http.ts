// Callbacks from other services. The app mounts these under /api.
import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { webhook as assemblyai, wordsWebhook } from "./assemblyai";
import { route as photon } from "./photonWebhook";

// The signature covers the exact bytes, so they are passed on untouched to the
// Node action that verifies them.
const hedra = httpAction(async (ctx, request) => {
  const header = (name: string) => request.headers.get(`x-hedra-webhook-${name}`) ?? "";
  const status: number = await ctx.runAction(internal.hedra.receiveWebhook, {
    body: await request.arrayBuffer(),
    id: header("id"),
    timestamp: header("timestamp"),
    event: header("event"),
    redelivery: header("redelivery"),
    signature: header("signature"),
  });
  return new Response(null, { status });
});

const http = httpRouter();

http.route({ path: "/assemblyai", method: "POST", handler: assemblyai });

http.route({ path: "/assemblyai/words", method: "POST", handler: wordsWebhook });

http.route({ path: "/hedra", method: "POST", handler: hedra });

http.route({ path: "/photon/webhook", method: "POST", handler: photon });

export default http;
