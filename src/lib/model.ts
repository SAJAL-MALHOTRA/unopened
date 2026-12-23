export const occasions = ["christmas", "new-year", "birthday", "custom"] as const;
export type Occasion = typeof occasions[number];
export const occasionNames: Record<Occasion, string> = {
  christmas: "Christmas", "new-year": "New Year", birthday: "Birthday", custom: "Custom date",
};
export const shapes = ["square", "tall", "wide"] as const;
export const papers = ["clay", "gold", "fern", "blue", "rose", "cream"] as const;
export const ribbons = ["cream", "night", "clay", "gold"] as const;
export type Wrap = { shape: typeof shapes[number]; paper: typeof papers[number]; ribbon: typeof ribbons[number] };
export type Gift = { id: string; slot: number; wrap: Wrap };
export type Message = Gift & { senderName: string; message: string };
export type Tree = {
  ownerName: string; occasion: Occasion; revealAt: string; timezone: string;
  revealed: boolean; serverNow: string; gifts: Gift[]; isOwner: boolean;
};
export const defaultWrap: Wrap = { shape: "square", paper: "clay", ribbon: "cream" };
export const paperColors = {
  clay: ["#E58B70", "#AF503F"], gold: ["#EAC57D", "#A87B37"],
  fern: ["#8AB6A1", "#477B68"], blue: ["#A6B9D8", "#617DAD"],
  rose: ["#E9ADC0", "#AB627A"], cream: ["#EEF1F4", "#AEB9CA"],
} as const;
export const ribbonColors = { cream: "#EEF1F4", night: "#15233B", clay: "#BF654F", gold: "#AC7D29" } as const;
export function revealLabel(instant: string, timezone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(new Date(instant));
}
export function dateLabel(instant: string, timezone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: timezone, day: "numeric", month: "long", year: "numeric" }).format(new Date(instant));
}
