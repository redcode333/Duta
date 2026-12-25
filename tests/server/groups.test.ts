// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// Groups: who is who, and what each may do. Every case calls the server directly.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { may, mayActOn, TABLE, DEFAULTS, type Action, type Role } from "../../convex/lib/groupRules";
import { tidyName, tooAlike } from "../../convex/lib/nicknames";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "300");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function setUp() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workflow.register(t);
  actionRetrier.register(t);
  return t;
}
type T = ReturnType<typeof setUp>;

const secretFor = (name: string) => (name + "-".repeat(43)).slice(0, 43);

// A group with an owner (Asha), an admin (Ravi), a second admin (Mei) and two
// members (Omar, Rosa).
async function crew(t: T) {
  const owner = secretFor("asha");
  await t.mutation(api.groups.create, { name: "Harbour crew", nickname: "Asha", language: "en", secret: owner });
  const code = await openCode(t, owner);
  const people: Record<string, { secret: string; id: string }> = {};
  for (const [name, language] of [["Ravi", "hi"], ["Mei", "zh"], ["Omar", "ar"], ["Rosa", "tl"]]) {
    const secret = secretFor(name);
    await t.mutation(api.invites.join, { code, nickname: name, language, secret });
    const [waiting] = await t.query(api.groups.waiting, { secret: owner });
    await t.mutation(api.groups.admit, { secret: owner, personId: waiting.id, yes: true });
    people[name] = { secret, id: waiting.id };
  }
  for (const name of ["Ravi", "Mei"]) {
    await t.mutation(api.groups.setAdmin, { secret: owner, personId: people[name].id as never, on: true });
  }
  return {
    owner,
    code,
    ashaId: (await t.query(api.groups.me, { secret: owner }))!.me!.id,
    ravi: people.Ravi,
    mei: people.Mei,
    omar: people.Omar,
    rosa: people.Rosa,
  };
}

async function openCode(t: T, secret: string) {
  return t.mutation(api.invites.newCode, { secret });
}

describe("the permissions table", () => {
  const roles: Role[] = ["owner", "admin", "member"];
  const wanted: Record<Action, [boolean, boolean, boolean | "switch"]> = {
    changePermissions: [true, false, false],
    manageAdmins: [true, false, false],
    handOver: [true, false, false],
    deleteGroup: [true, false, false],
    admit: [true, true, false],
    remove: [true, true, false],
    mute: [true, true, false],
    replaceCode: [true, true, false],
    personalCode: [true, true, false],
    seeActivity: [true, true, false],
    messageEveryone: [true, true, "switch"],
    messageChosen: [true, true, "switch"],
    answerAdmin: [true, true, true],
    invite: [true, true, "switch"],
    seeList: [true, true, "switch"],
    openUnchosen: [false, false, false],
  };
  test("says exactly this, cell by cell", () => {
    expect(Object.keys(TABLE).sort()).toEqual(Object.keys(wanted).sort());
    for (const [action, cells] of Object.entries(wanted) as [Action, (boolean | "switch")[]][]) {
      roles.forEach((role, i) => {
        const on = { ...DEFAULTS, messageEveryone: "everyone", messageChosen: "everyone", invite: "everyone", seeList: "everyone" } as const;
        const off = { ...DEFAULTS, messageEveryone: "admins", messageChosen: "admins", invite: "admins", seeList: "admins" } as const;
        expect([action, role, may(role, action, on)]).toEqual([action, role, cells[i] !== false]);
        expect([action, role, may(role, action, off)]).toEqual([action, role, cells[i] === true]);
      });
    }
  });
  test("nobody touches the owner or themselves, and only the owner touches an admin", () => {
    expect(mayActOn("owner", "admin", false)).toBe(true);
    expect(mayActOn("owner", "owner", true)).toBe(false);
    expect(mayActOn("admin", "member", false)).toBe(true);
    expect(mayActOn("admin", "admin", false)).toBe(false);
    expect(mayActOn("admin", "owner", false)).toBe(false);
    expect(mayActOn("member", "member", false)).toBe(false);
  });
});

describe("the server, asked directly", () => {
  test("only the owner changes permissions, makes admins, hands over and deletes", async () => {
    const t = setUp();
    const g = await crew(t);
    for (const secret of [g.ravi.secret, g.omar.secret]) {
      await expect(t.mutation(api.groups.setPermission, { secret, key: "invite", value: "everyone" })).rejects.toThrow(/allowed/);
      await expect(t.mutation(api.groups.setAdmin, { secret, personId: g.rosa.id as never, on: true })).rejects.toThrow(/allowed/);
      await expect(t.mutation(api.groups.handOver, { secret, personId: g.rosa.id as never })).rejects.toThrow(/allowed/);
      await expect(t.mutation(api.groups.deleteGroup, { secret })).rejects.toThrow(/allowed/);
    }
    await t.mutation(api.groups.setPermission, { secret: g.owner, key: "invite", value: "everyone" });
    expect((await t.query(api.groups.me, { secret: g.omar.secret }))!.can!.invite).toBe(true);
  });

  test("admins let in, remove and mute members, but never the owner or an admin", async () => {
    const t = setUp();
    const g = await crew(t);
    const asRavi = g.ravi.secret;
    for (const id of [g.ashaId, g.mei.id]) {
      await expect(t.mutation(api.groups.remove, { secret: asRavi, personId: id as never })).rejects.toThrow(/allowed/);
      await expect(t.mutation(api.groups.mute, { secret: asRavi, personId: id as never, on: true })).rejects.toThrow(/allowed/);
    }
    await t.mutation(api.groups.mute, { secret: asRavi, personId: g.omar.id as never, on: true });
    await t.mutation(api.groups.remove, { secret: asRavi, personId: g.rosa.id as never });
    await expect(t.mutation(api.groups.remove, { secret: g.omar.secret, personId: g.ravi.id as never })).rejects.toThrow(/allowed/);
    await expect(t.mutation(api.groups.mute, { secret: g.omar.secret, personId: g.ravi.id as never, on: true })).rejects.toThrow(/allowed/);
  });

  test("members cannot do the admins' jobs", async () => {
    const t = setUp();
    const g = await crew(t);
    const secret = g.omar.secret;
    await expect(t.query(api.groups.waiting, { secret })).rejects.toThrow(/allowed/);
    await expect(t.mutation(api.groups.admit, { secret, personId: g.rosa.id as never, yes: true })).rejects.toThrow(/allowed/);
    await expect(t.mutation(api.invites.newCode, { secret })).rejects.toThrow(/allowed/);
    await expect(t.mutation(api.invites.turnOff, { secret })).rejects.toThrow(/allowed/);
    await expect(t.mutation(api.invites.personalCode, { secret })).rejects.toThrow(/allowed/);
    await expect(t.query(api.invites.current, { secret })).rejects.toThrow(/allowed/);
    await expect(t.query(api.groups.activity, { secret, paginationOpts: { numItems: 20, cursor: null } })).rejects.toThrow(/allowed/);
  });

  test("the list of people follows its switch, and search finds by the start of a nickname", async () => {
    const t = setUp();
    const g = await crew(t);
    const page = { numItems: 20, cursor: null };
    const found = await t.query(api.groups.people, { secret: g.omar.secret, search: "ra", paginationOpts: page });
    expect(found.page.map((p) => p.nickname)).toEqual(["Ravi"]);
    await t.mutation(api.groups.setPermission, { secret: g.owner, key: "seeList", value: "admins" });
    await expect(t.query(api.groups.people, { secret: g.omar.secret, paginationOpts: page })).rejects.toThrow(/allowed/);
    expect((await t.query(api.groups.people, { secret: g.ravi.secret, paginationOpts: page })).page).toHaveLength(5);
  });

  test("the owner hands the group over before leaving", async () => {
    const t = setUp();
    const g = await crew(t);
    await expect(t.mutation(api.groups.leave, { secret: g.owner })).rejects.toThrow(/hand/i);
    await t.mutation(api.groups.handOver, { secret: g.owner, personId: g.omar.id as never });
    expect((await t.query(api.groups.me, { secret: g.omar.secret }))!.me!.role).toBe("owner");
    expect((await t.query(api.groups.me, { secret: g.owner }))!.me!.role).toBe("admin");
    await t.mutation(api.groups.leave, { secret: g.owner });
    expect((await t.query(api.groups.me, { secret: g.owner }))!.state).toBe("removed");
  });

  test("who changed what is listed for the owner and admins", async () => {
    const t = setUp();
    const g = await crew(t);
    await t.mutation(api.groups.remove, { secret: g.ravi.secret, personId: g.rosa.id as never });
    const list = await t.query(api.groups.activity, { secret: g.mei.secret, paginationOpts: { numItems: 50, cursor: null } });
    expect(list.page[0]).toMatchObject({ who: "Ravi", what: "removed", target: "Rosa" });
  });

  test("a removed person's secret opens nothing", async () => {
    const t = setUp();
    const g = await crew(t);
    await t.mutation(api.groups.remove, { secret: g.owner, personId: g.omar.id as never });
    const secret = g.omar.secret;
    expect(await t.query(api.groups.me, { secret })).toEqual({ state: "removed", name: "Harbour crew", language: expect.any(String) });
    await expect(t.query(api.groups.people, { secret, paginationOpts: { numItems: 5, cursor: null } })).rejects.toThrow(/removed/);
    await expect(t.mutation(api.groups.leave, { secret })).rejects.toThrow(/removed/);
  });

  test("a made-up secret is nobody, and an id from another group does nothing", async () => {
    const t = setUp();
    const g = await crew(t);
    expect(await t.query(api.groups.me, { secret: secretFor("nobody") })).toBeNull();
    const other = secretFor("zed");
    await t.mutation(api.groups.create, { name: "Other", nickname: "Zed", language: "en", secret: other });
    await expect(t.mutation(api.groups.remove, { secret: other, personId: g.omar.id as never })).rejects.toThrow(/not in this group/);
  });

  test("no query returns a phone number", async () => {
    const t = setUp();
    const g = await crew(t);
    const all = [
      await t.query(api.groups.me, { secret: g.owner }),
      await t.query(api.groups.people, { secret: g.owner, paginationOpts: { numItems: 50, cursor: null } }),
      await t.query(api.invites.current, { secret: g.owner }),
    ];
    expect(JSON.stringify(all)).not.toMatch(/phone|secret|hash|\+\d{8}/i);
  });
});

describe("nicknames", () => {
  test("two that look or sound nearly the same are refused", async () => {
    for (const [a, b] of [["Ravi", "ravi "], ["Ravi", "Ravii"], ["Ravi", "R4vi".replace("4", "a")], ["Mike", "Mik e"], ["Sofia", "Sophia"], ["Sara", "Sarah"], ["Min-jun", "Minjun"], ["Jose", "José"], ["Claire", "Claier"], ["Bill", "Bi11"]]) {
      expect([a, b, tooAlike(tidyName(a)!, tidyName(b)!)]).toEqual([a, b, true]);
    }
    for (const [a, b] of [["Mei", "Kai"], ["Ravi", "Rosa"], ["Omar", "Asha"], ["रवि", "रावी"]]) {
      expect([a, b, tooAlike(a, b)]).toEqual([a, b, false]);
    }
    const t = setUp();
    const g = await crew(t);
    await expect(
      t.mutation(api.invites.join, { code: g.code, nickname: "Ravy", language: "en", secret: secretFor("x") }),
    ).rejects.toThrow(/taken/);
  });
});

describe("joining by code", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const join = (t: T, code: string, name: string) =>
    t.mutation(api.invites.join, { code, nickname: name, language: "es", secret: secretFor(name) });

  test("new people wait for an admin, unless the switch is off", async () => {
    const t = setUp();
    const g = await crew(t);
    expect(await t.query(api.invites.preview, { code: g.code })).toEqual({ name: "Harbour crew", waits: true, returning: null });
    expect(await join(t, g.code, "Luis")).toEqual({ waiting: true });
    expect(await t.query(api.groups.me, { secret: secretFor("Luis") })).toMatchObject({ state: "waiting", language: expect.any(String) });
    await expect(
      t.query(api.groups.people, { secret: secretFor("Luis"), paginationOpts: { numItems: 5, cursor: null } }),
    ).rejects.toThrow(/not let you in/);
    await t.mutation(api.groups.setPermission, { secret: g.owner, key: "approval", value: false });
    expect(await join(t, g.code, "Pilar")).toEqual({ waiting: false });
  });

  test("a replaced, turned off or expired code stops at once", async () => {
    const t = setUp();
    const g = await crew(t);
    const next = await t.mutation(api.invites.newCode, { secret: g.ravi.secret });
    expect(await t.query(api.invites.preview, { code: g.code })).toBeNull();
    await expect(join(t, g.code, "Luis")).rejects.toThrow(/no longer works/);
    await t.mutation(api.invites.turnOff, { secret: g.owner });
    await expect(join(t, next, "Luis")).rejects.toThrow(/no longer works/);
    const short = await t.mutation(api.invites.newCode, { secret: g.owner, days: 1 });
    vi.setSystemTime(Date.now() + DAY + 1000);
    await expect(join(t, short, "Luis")).rejects.toThrow(/no longer works/);
  });

  test("a personal code skips the waiting and works once", async () => {
    const t = setUp();
    const g = await crew(t);
    const code = await t.mutation(api.invites.personalCode, { secret: g.mei.secret });
    expect(await join(t, code, "Luis")).toEqual({ waiting: false });
    await expect(join(t, code, "Pilar")).rejects.toThrow(/no longer works/);
  });

  test("a lost browser gets a new code, and the old secret stops working", async () => {
    const t = setUp();
    const g = await crew(t);
    const code = await t.mutation(api.invites.personalCode, { secret: g.ravi.secret, personId: g.omar.id as never });
    expect((await t.query(api.invites.preview, { code }))!.returning).toEqual({ nickname: "Omar", language: "ar", keepsPrivate: false });
    const fresh = secretFor("omar-new-phone");
    await t.mutation(api.invites.join, { code, nickname: "ignored", language: "en", secret: fresh });
    expect(await t.query(api.groups.me, { secret: g.omar.secret })).toBeNull();
    expect((await t.query(api.groups.me, { secret: fresh }))!.me).toMatchObject({ nickname: "Omar", language: "ar" });
    await expect(t.mutation(api.invites.personalCode, { secret: g.ravi.secret, personId: g.mei.id as never })).rejects.toThrow(/owner/);
  });

  test("a secret that is too short is not accepted", async () => {
    const t = setUp();
    const g = await crew(t);
    await expect(t.mutation(api.invites.join, { code: g.code, nickname: "Luis", language: "es", secret: "short" })).rejects.toThrow(/sign-in/);
  });
});

// Groups that were open before French was added have no place for it.
test("a language added later can join a group made before it", async () => {
  const t = setUp();
  const { owner, code } = await crew(t);
  await t.run(async (ctx) => {
    const group = (await ctx.db.query("groups").first())!;
    const { fr: _gone, ...slots } = group.slots;
    await ctx.db.patch("groups", group._id, { slots });
  });
  const secret = secretFor("amelie");
  await t.mutation(api.invites.join, { code, nickname: "Amélie", language: "fr", secret });
  const [waiting] = await t.query(api.groups.waiting, { secret: owner });
  await t.mutation(api.groups.admit, { secret: owner, personId: waiting.id, yes: true });
  const group = await t.run((ctx) => ctx.db.query("groups").first());
  expect(group!.counts.fr).toBe(1);
  expect(await t.run((ctx) => ctx.db.get("members", group!.slots.fr))).toMatchObject({ language: "fr" });
});
