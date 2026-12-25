/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as addressed from "../addressed.js";
import type * as assemblyai from "../assemblyai.js";
import type * as chat from "../chat.js";
import type * as chatApps from "../chatApps.js";
import type * as chatAudio from "../chatAudio.js";
import type * as chatWords from "../chatWords.js";
import type * as check from "../check.js";
import type * as cleanup from "../cleanup.js";
import type * as crons from "../crons.js";
import type * as currency from "../currency.js";
import type * as demo from "../demo.js";
import type * as glossary from "../glossary.js";
import type * as groupAccess from "../groupAccess.js";
import type * as groupCleanup from "../groupCleanup.js";
import type * as groupPosts from "../groupPosts.js";
import type * as groupRules from "../groupRules.js";
import type * as groups from "../groups.js";
import type * as halfDay from "../halfDay.js";
import type * as hedra from "../hedra.js";
import type * as http from "../http.js";
import type * as invites from "../invites.js";
import type * as judge from "../judge.js";
import type * as language from "../language.js";
import type * as limits from "../limits.js";
import type * as llm from "../llm.js";
import type * as models from "../models.js";
import type * as names from "../names.js";
import type * as nicknames from "../nicknames.js";
import type * as photon from "../photon.js";
import type * as photonWebhook from "../photonWebhook.js";
import type * as phrases from "../phrases.js";
import type * as pipeline from "../pipeline.js";
import type * as prompts from "../prompts.js";
import type * as readings from "../readings.js";
import type * as replies from "../replies.js";
import type * as seed from "../seed.js";
import type * as sentences from "../sentences.js";
import type * as sentry from "../sentry.js";
import type * as show from "../show.js";
import type * as sounds from "../sounds.js";
import type * as stages from "../stages.js";
import type * as video from "../video.js";
import type * as voice from "../voice.js";
import type * as workflow from "../workflow.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  addressed: typeof addressed;
  assemblyai: typeof assemblyai;
  chat: typeof chat;
  chatApps: typeof chatApps;
  chatAudio: typeof chatAudio;
  chatWords: typeof chatWords;
  check: typeof check;
  cleanup: typeof cleanup;
  crons: typeof crons;
  currency: typeof currency;
  demo: typeof demo;
  glossary: typeof glossary;
  groupAccess: typeof groupAccess;
  groupCleanup: typeof groupCleanup;
  groupPosts: typeof groupPosts;
  groupRules: typeof groupRules;
  groups: typeof groups;
  halfDay: typeof halfDay;
  hedra: typeof hedra;
  http: typeof http;
  invites: typeof invites;
  judge: typeof judge;
  language: typeof language;
  limits: typeof limits;
  llm: typeof llm;
  models: typeof models;
  names: typeof names;
  nicknames: typeof nicknames;
  photon: typeof photon;
  photonWebhook: typeof photonWebhook;
  phrases: typeof phrases;
  pipeline: typeof pipeline;
  prompts: typeof prompts;
  readings: typeof readings;
  replies: typeof replies;
  seed: typeof seed;
  sentences: typeof sentences;
  sentry: typeof sentry;
  show: typeof show;
  sounds: typeof sounds;
  stages: typeof stages;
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
