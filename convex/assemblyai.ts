// Speech to text. We ask AssemblyAI to call us back when the transcript is
// ready, and never poll.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { httpAction, internalAction, internalMutation, internalQuery } from "./_generated/server";
import { takeBudget, TRANSCRIPTION_CENTS } from "./limits";
import { spokenLanguage } from "./meaning/language";
import { workflow, type WorkflowId } from "./workflow";

const API = "https://api.assemblyai.com/v2/transcript";
const TOKEN_HEADER = "x-duta-token";
const GIVE_UP_AFTER_MS = 5 * 60 * 1000;
export const TRANSCRIPT_EVENT = "transcript";

function apiKey(): string {
  const key = process.env.ASSEMBLYAI_API_KEY;
  if (!key) throw new Error("ASSEMBLYAI_API_KEY is not set");
  return key;
}

export const audioToTranscribe = internalQuery({
  args: { messageId: v.id("messages") },
  handler: async (ctx, { messageId }) => {
    const message = await ctx.db.get("messages", messageId);
    if (!message?.audioInStorageId) throw new Error("message has no audio");
    const sender = await ctx.db.get("members", message.fromId);
    if (!sender) throw new Error("message has no sender");
    const url = await ctx.storage.getUrl(message.audioInStorageId);
    if (!url) throw new Error("audio is missing from storage");
    const heard = [sender.language];
    for (const id of message.toIds) heard.push((await ctx.db.get("members", id))?.language ?? "en");
    // A group's listeners are chosen after it is heard, so all of its languages count.
    const post = await ctx.db.query("posts").withIndex("by_messageId", (q) => q.eq("messageId", messageId)).unique();
    if (post) heard.push(...Object.keys((await ctx.db.get("groups", post.groupId))?.counts ?? {}));
    return { url, languages: [...new Set([...heard, "en"].map((l) => l.split("-")[0]))] };
  },
});

export const awaitTranscript = internalMutation({
  args: { messageId: v.id("messages"), token: v.string() },
  handler: async (ctx, { messageId, token }) => {
    await ctx.db.patch("messages", messageId, { transcribeToken: token });
    // In case the callback never arrives.
    await ctx.scheduler.runAfter(GIVE_UP_AFTER_MS, internal.assemblyai.finish, {
      messageId,
      token,
      error: "transcription timed out",
    });
  },
});

// The first model hears all of ours but Tagalog, and follows someone who changes
// language or mixes two. It is told the few it may meet: the sender's own, the
// listeners' and English. A Tagalog speaker is heard as before, in Tagalog only.
const ONE_ONLY = "tl";
export const listenFor = (languages: string[]) =>
  languages[0] === ONE_ONLY ? { language_code: ONE_ONLY } : { language_codes: languages.filter((l) => l !== ONE_ONLY) };

export const submit = internalAction({
  args: { messageId: v.id("messages") },
  handler: async (ctx, { messageId }) => {
    const { url, languages } = await ctx.runQuery(internal.assemblyai.audioToTranscribe, { messageId });
    // Charged before it is asked for, so the cap cannot be passed.
    await takeBudget(ctx, TRANSCRIPTION_CENTS);
    const token = crypto.randomUUID();
    await ctx.runMutation(internal.assemblyai.awaitTranscript, { messageId, token });
    const response = await fetch(API, {
      method: "POST",
      headers: { authorization: apiKey(), "content-type": "application/json" },
      body: JSON.stringify({
        audio_url: url,
        speech_models: ["assemblyai-stt-3-7", "universal-2"],
        ...listenFor(languages),
        disfluencies: false,
        webhook_url: `${process.env.CONVEX_SITE_URL}/api/assemblyai?messageId=${messageId}`,
        webhook_auth_header_name: TOKEN_HEADER,
        webhook_auth_header_value: token,
      }),
    });
    if (!response.ok) {
      throw new Error(`AssemblyAI refused the audio: ${response.status} ${(await response.text()).slice(0, 300)}`);
    }
  },
});

export const waitingToken = internalQuery({
  args: { messageId: v.string() },
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("messages", args.messageId);
    const message = id ? await ctx.db.get("messages", id) : null;
    return message?.transcribeToken ? { messageId: message._id, token: message.transcribeToken } : null;
  },
});

// Store the outcome once and wake the workflow. Repeated calls do nothing.
export const finish = internalMutation({
  args: {
    messageId: v.id("messages"),
    token: v.string(),
    text: v.optional(v.string()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { messageId, token, text, error }) => {
    const message = await ctx.db.get("messages", messageId);
    if (message?.transcribeToken !== token) return;
    await ctx.db.patch("messages", messageId, {
      transcribeToken: undefined,
      // Only now is it known which language was spoken.
      ...(text ? { transcript: text, sourceLang: spokenLanguage(text, message.sourceLang) } : {}),
    });
    if (!message.workflowId) return;
    await workflow.sendEvent(ctx, {
      name: TRANSCRIPT_EVENT,
      workflowId: message.workflowId as WorkflowId,
      ...(text ? { value: null } : { error: error ?? "no speech was heard" }),
    });
  },
});

// When each word of the generated audio is spoken, for the subtitles. Without an
// answer the line is shown whole, so nothing here needs a backstop.
export const timeWords = internalAction({
  args: { jobId: v.id("videoJobs") },
  handler: async (ctx, { jobId }) => {
    const token = crypto.randomUUID();
    const audio = await ctx.runMutation(internal.video.awaitWords, { jobId, token });
    if (!audio?.url) return;
    const response = await fetch(API, {
      method: "POST",
      headers: { authorization: apiKey(), "content-type": "application/json" },
      body: JSON.stringify({
        audio_url: audio.url,
        speech_models: ["assemblyai-stt-3-7", "universal-2"],
        language_code: audio.language,
        webhook_url: `${process.env.CONVEX_SITE_URL}/api/assemblyai/words?jobId=${jobId}`,
        webhook_auth_header_name: TOKEN_HEADER,
        webhook_auth_header_value: token,
      }),
    });
    if (!response.ok) {
      console.warn(`no word timings: ${response.status} ${(await response.text()).slice(0, 300)}`);
    }
  },
});

export const wordsWebhook = httpAction(async (ctx, request) => {
  const jobId = new URL(request.url).searchParams.get("jobId") ?? "";
  const waiting: { jobId: Id<"videoJobs">; token: string } | null = await ctx.runQuery(internal.video.wordsToken, {
    jobId,
  });
  if (!waiting) return new Response("nothing waiting", { status: 200 });
  if (request.headers.get(TOKEN_HEADER) !== waiting.token) {
    return new Response("wrong token", { status: 401 });
  }
  const { transcript_id: transcriptId } = await request.json();
  if (typeof transcriptId !== "string" || !/^[\w-]+$/.test(transcriptId)) {
    return new Response("bad body", { status: 400 });
  }
  const response = await fetch(`${API}/${transcriptId}`, { headers: { authorization: apiKey() } });
  if (!response.ok) return new Response("could not read transcript", { status: 500 });
  const transcript = await response.json();
  if (transcript.status !== "completed") console.warn(`no word timings: ${transcript.error}`);
  const words: { text: string; start: number; end: number }[] =
    transcript.status === "completed" ? (transcript.words ?? []) : [];
  await ctx.runMutation(internal.video.saveWords, {
    ...waiting,
    words: words.map(({ text, start, end }) => ({ text, start, end })),
  });
  return new Response("ok");
});

export const webhook = httpAction(async (ctx, request) => {
  const messageId = new URL(request.url).searchParams.get("messageId") ?? "";
  const waiting: { messageId: Id<"messages">; token: string } | null = await ctx.runQuery(
    internal.assemblyai.waitingToken,
    { messageId },
  );
  // Nothing waiting: either unknown, or a repeat of a callback already handled.
  if (!waiting) return new Response("nothing waiting", { status: 200 });
  if (request.headers.get(TOKEN_HEADER) !== waiting.token) {
    return new Response("wrong token", { status: 401 });
  }
  const { transcript_id: transcriptId } = await request.json();
  if (typeof transcriptId !== "string" || !/^[\w-]+$/.test(transcriptId)) {
    return new Response("bad body", { status: 400 });
  }
  const response = await fetch(`${API}/${transcriptId}`, { headers: { authorization: apiKey() } });
  if (!response.ok) return new Response("could not read transcript", { status: 500 });
  const transcript = await response.json();
  await ctx.runMutation(internal.assemblyai.finish, {
    ...waiting,
    ...(transcript.status === "completed" && transcript.text
      ? { text: transcript.text }
      : { error: transcript.error ?? "no speech was heard" }),
  });
  return new Response("ok");
});
