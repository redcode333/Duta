// The one place the send screen talks to the backend. It is not connected yet.
// To connect it: call api.demo.sendText with a demo code, watch
// api.demo.getMessage until it has a verdict, and return what really happened.
export type Outcome =
  | { kind: "delivered"; translation: string; backTranslation: string }
  | { kind: "held"; why: string }
  | { kind: "not-connected" };

export async function sendLetter(_text: string): Promise<Outcome> {
  return { kind: "not-connected" };
}
