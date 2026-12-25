// Who may do what in a group. This is the only place it is written down, and
// every group function asks here.

export type Role = "owner" | "admin" | "member";

// The switches the owner can set on the Permissions screen.
export type Switches = {
  messageEveryone: "admins" | "everyone";
  messageChosen: "admins" | "everyone";
  invite: "admins" | "everyone";
  seeList: "admins" | "everyone";
  // New people wait for an admin.
  approval: boolean;
};

export const DEFAULTS: Switches = {
  messageEveryone: "admins",
  messageChosen: "everyone",
  invite: "admins",
  seeList: "everyone",
  approval: true,
};

// true, false, or the switch that decides it for this role.
type Cell = boolean | keyof Omit<Switches, "approval">;

export const TABLE = {
  changePermissions: { owner: true, admin: false, member: false },
  manageAdmins: { owner: true, admin: false, member: false },
  handOver: { owner: true, admin: false, member: false },
  deleteGroup: { owner: true, admin: false, member: false },
  admit: { owner: true, admin: true, member: false },
  remove: { owner: true, admin: true, member: false },
  mute: { owner: true, admin: true, member: false },
  replaceCode: { owner: true, admin: true, member: false },
  personalCode: { owner: true, admin: true, member: false },
  seeActivity: { owner: true, admin: true, member: false },
  messageEveryone: { owner: true, admin: true, member: "messageEveryone" },
  messageChosen: { owner: true, admin: true, member: "messageChosen" },
  // Answering a private message from the owner or an admin, to those in it.
  answerAdmin: { owner: true, admin: true, member: true },
  invite: { owner: true, admin: true, member: "invite" },
  seeList: { owner: true, admin: true, member: "seeList" },
  // A private message one was not chosen for. Nobody, ever.
  openUnchosen: { owner: false, admin: false, member: false },
} satisfies Record<string, Record<Role, Cell>>;

export type Action = keyof typeof TABLE;

export function may(role: Role, action: Action, switches: Switches): boolean {
  const cell: Cell = TABLE[action][role];
  return typeof cell === "boolean" ? cell : switches[cell] === "everyone";
}

// Removing and muting also depend on who it is done to: never oneself or the
// owner, and only the owner may touch an admin.
export function mayActOn(actor: Role, target: Role, self: boolean): boolean {
  if (self || target === "owner") return false;
  return actor === "owner" || (actor === "admin" && target === "member");
}
