// What Photon calls when someone messages a Dūta number.
import { Webhook } from "standardwebhooks";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { APP_NAME, type ChatApp } from "./lib/chatApps";

export const route = httpAction(async (ctx, request) => {
  const secret = process.env.PHOTON_WEBHOOK_SECRET;
  if (!secret) return new Response("not set up", { status: 500 });
  const body = await request.text();
  const header = (name: string) => request.headers.get(name) ?? "";
  try {
    // Checks the signature over the exact bytes, and refuses a timestamp more
    // than five minutes off.
    new Webhook(secret).verify(body, {
      "webhook-id": header("webhook-id"),
      "webhook-timestamp": header("webhook-timestamp"),
      "webhook-signature": header("webhook-signature"),
    });
  } catch {
    return new Response("bad signature", { status: 401 });
  }
  const event = JSON.parse(body);
  const message = event.data?.object;
  const app = message?.platform as ChatApp | undefined;
  const handle: string | undefined = message?.sentBy?.details?.phoneNumber ?? message?.sentBy?.handle;
  if (event.type === "message.received" && app && Object.hasOwn(APP_NAME, app) && handle && message.receivedBy) {
    const content = message.content;
    const audio = content.type === "voice" || (content.type === "attachment" && (content.mimeType ?? content.metadata?.mimeType)?.startsWith("audio/"));
    await ctx.runMutation(internal.chat.inbound, {
      // The message id, so the same message delivered twice is one message.
      eventId: message.id,
      app,
      // Apple email addresses are kept in small letters.
      handle: handle.toLowerCase(),
      chat: { spaceId: message.space.id, senderId: message.receivedBy.id },
      kind: content.type === "text" ? "text" : audio ? "voice" : "other",
      text: content.type === "text" ? content.text : undefined,
      attachmentId: audio ? content.attachmentId : undefined,
    });
  }
  return new Response(null, { status: 200 });
});
