/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as assemblyai from "../assemblyai.js";
import type * as chat from "../chat.js";
import type * as chatAudio from "../chatAudio.js";
import type * as cleanup from "../cleanup.js";
import type * as crons from "../crons.js";
import type * as demo from "../demo.js";
import type * as groupAccess from "../groupAccess.js";
import type * as groupCleanup from "../groupCleanup.js";
import type * as groupPosts from "../groupPosts.js";
import type * as groups from "../groups.js";
import type * as hedra from "../hedra.js";
import type * as http from "../http.js";
import type * as invites from "../invites.js";
import type * as lib_addressed from "../lib/addressed.js";
import type * as lib_chatApps from "../lib/chatApps.js";
import type * as lib_chatWords from "../lib/chatWords.js";
import type * as lib_groupRules from "../lib/groupRules.js";
import type * as lib_models from "../lib/models.js";
import type * as lib_nicknames from "../lib/nicknames.js";
import type * as lib_pitch from "../lib/pitch.js";
import type * as lib_stages from "../lib/stages.js";
import type * as limits from "../limits.js";
import type * as llm from "../llm.js";
import type * as meaning_check from "../meaning/check.js";
import type * as meaning_currency from "../meaning/currency.js";
import type * as meaning_glossary from "../meaning/glossary.js";
import type * as meaning_halfDay from "../meaning/halfDay.js";
import type * as meaning_judge from "../meaning/judge.js";
import type * as meaning_language from "../meaning/language.js";
import type * as meaning_names from "../meaning/names.js";
import type * as meaning_phrases from "../meaning/phrases.js";
import type * as meaning_prompts from "../meaning/prompts.js";
import type * as meaning_readings from "../meaning/readings.js";
import type * as meaning_replies from "../meaning/replies.js";
import type * as meaning_sentences from "../meaning/sentences.js";
import type * as meaning_sounds from "../meaning/sounds.js";
import type * as photon from "../photon.js";
import type * as photonWebhook from "../photonWebhook.js";
import type * as pipeline from "../pipeline.js";
import type * as seed from "../seed.js";
import type * as sentry from "../sentry.js";
import type * as show from "../show.js";
import type * as video from "../video.js";
import type * as voice from "../voice.js";
import type * as workflow from "../workflow.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  assemblyai: typeof assemblyai;
  chat: typeof chat;
  chatAudio: typeof chatAudio;
  cleanup: typeof cleanup;
  crons: typeof crons;
  demo: typeof demo;
  groupAccess: typeof groupAccess;
  groupCleanup: typeof groupCleanup;
  groupPosts: typeof groupPosts;
  groups: typeof groups;
  hedra: typeof hedra;
  http: typeof http;
  invites: typeof invites;
  "lib/addressed": typeof lib_addressed;
  "lib/chatApps": typeof lib_chatApps;
  "lib/chatWords": typeof lib_chatWords;
  "lib/groupRules": typeof lib_groupRules;
  "lib/models": typeof lib_models;
  "lib/nicknames": typeof lib_nicknames;
  "lib/pitch": typeof lib_pitch;
  "lib/stages": typeof lib_stages;
  limits: typeof limits;
  llm: typeof llm;
  "meaning/check": typeof meaning_check;
  "meaning/currency": typeof meaning_currency;
  "meaning/glossary": typeof meaning_glossary;
  "meaning/halfDay": typeof meaning_halfDay;
  "meaning/judge": typeof meaning_judge;
  "meaning/language": typeof meaning_language;
  "meaning/names": typeof meaning_names;
  "meaning/phrases": typeof meaning_phrases;
  "meaning/prompts": typeof meaning_prompts;
  "meaning/readings": typeof meaning_readings;
  "meaning/replies": typeof meaning_replies;
  "meaning/sentences": typeof meaning_sentences;
  "meaning/sounds": typeof meaning_sounds;
  photon: typeof photon;
  photonWebhook: typeof photonWebhook;
  pipeline: typeof pipeline;
  seed: typeof seed;
  sentry: typeof sentry;
  show: typeof show;
  video: typeof video;
  voice: typeof voice;
  workflow: typeof workflow;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  workflow: import("@convex-dev/workflow/_generated/component.js").ComponentApi<"workflow">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  actionRetrier: import("@convex-dev/action-retrier/_generated/component.js").ComponentApi<"actionRetrier">;
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
