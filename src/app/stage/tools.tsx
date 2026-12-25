// What can be done here, and where each is done.
import type { ReactNode } from "react";
import type { Place } from "./Scene";

export type ToolId = "try" | "talk" | "photo" | "group" | "chats" | "catch";
export const TOOLS_HERE: { id: ToolId; hash: string; name: string; place: Place; title: string; line: string; mark: ReactNode }[] = [
  {
    id: "try", hash: "try", name: "Try it", place: "lobby", title: "Say it in your language. They get it in theirs.", line: "",
    mark: <><circle cx="12" cy="12" r="8.500" /><path d="M10 8.700v6.600l5.300-3.300z" /></>,
  },
  {
    id: "talk", hash: "send", name: "Talk", place: "home", title: "Say it your way. They hear it in theirs.", line: "Talk or type. It speaks on their phone once the meaning is checked, and they can answer.",
    mark: <><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></>,
  },
  {
    id: "photo", hash: "photo", name: "Photo", place: "venice", title: "Your photo says it for you.", line: "One photo and one sentence. They watch the face speak their language, word by word.",
    mark: <><rect x="4" y="5" width="16" height="14" rx="3" /><circle cx="12" cy="11" r="2.6" /><path d="M7.5 19c.6-2.600 2.300-3.800 4.500-3.800s3.900 1.200 4.500 3.800" /></>,
  },
  {
    id: "group", hash: "group", name: "Group", place: "site", title: "Tell the whole crew at once.", line: "Everyone hears it in their own language. If one comes out wrong, only that one is stopped.",
    mark: <><circle cx="9" cy="9" r="3.200" /><path d="M3.500 19c.5-3.300 2.600-5 5.500-5s5 1.700 5.500 5M15.500 6.200a3 3 0 0 1 0 5.800M17 14.300c2 .6 3.200 2.200 3.500 4.700" /></>,
  },
  {
    id: "chats", hash: "chats", name: "Chats", place: "lobby", title: "Or text Dūta itself.", line: "With no browser: Dūta has a number in WhatsApp and iMessage, and passes on what survived the check.",
    mark: <path d="M4 6.500A2.500 2.500 0 0 1 6.500 4h11A2.500 2.500 0 0 1 20 6.500v7a2.500 2.500 0 0 1-2.500 2.500H11l-4.500 4v-4A2.500 2.500 0 0 1 4 13.500zM8 9h8M8 12h5" />,
  },
  {
    id: "catch", hash: "check", name: "Catch", place: "kitchen", title: "Try to get a wrong word past it.", line: "Pick a mistake. We make the translator get it wrong, and you watch what reaches the phone.",
    mark: <><path d="M12 3.500l7 2.500v5.500c0 4.300-2.800 7.300-7 9-4.200-1.700-7-4.700-7-9V6z" /><path d="M9.500 9.500l5 5M14.500 9.500l-5 5" /></>,
  },
];

export const Mark = ({ children, size = 22 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
