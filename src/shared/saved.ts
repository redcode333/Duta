// What stands beside a saved run, wherever one is shown in place of a live one.
const DAY = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", timeZone: "UTC" });
export const savedOn = (on?: string | null) => (on ? `A saved run from ${DAY.format(new Date(on))}. A live one was not possible just now.` : undefined);
