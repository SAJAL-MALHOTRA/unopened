import { dateLabel, occasionNames, type Occasion } from "./model";

export type StoryInput = {
  slug: string;
  ownerName: string;
  occasion: Occasion;
  revealAt?: string;
  openingDate?: string;
  timezone: string;
  giftCount?: number;
  origin?: string;
};

export type StoryCardData = Readonly<{
  slug: string;
  ownerName: string;
  occasionLabel: string;
  headline: string;
  subtitle: string;
  openingDateLabel: string;
  openingDetail: string;
  stickerPrompt: string;
  publicUrl: string;
  displayUrl: string;
  giftCount: number;
  imagePath: "/empty-studio.png" | "/tree-studio.png";
}>;

const STORY_OCCASIONS: Record<Occasion, string> = {
  christmas: occasionNames.christmas,
  "new-year": occasionNames["new-year"],
  birthday: occasionNames.birthday,
  custom: "Sealed Tree",
};

export function sanitizeSlug(raw: string): string {
  const withoutHash = raw.split("#")[0] || "";
  const withoutQuery = withoutHash.split("?")[0] || "";
  const withoutOrigin = withoutQuery.replace(/^https?:\/\/[^/]+/i, "");
  const segments = withoutOrigin
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);
  const treeIndex = segments.indexOf("t");
  const candidate =
    treeIndex >= 0 && segments[treeIndex + 1]
      ? segments[treeIndex + 1]
      : segments[0] || "";
  return candidate.replace(/[^A-Za-z0-9_-]/g, "");
}

function sanitizeOrigin(raw?: string): string {
  const fallback = "https://unopened-six.vercel.app";
  if (!raw) return fallback;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return fallback;
    return parsed.origin;
  } catch {
    return fallback;
  }
}

function sanitizeOwnerName(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 30);
  return cleaned || "My";
}

function sanitizeTimezone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "UTC";
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: trimmed }).format(new Date());
    return trimmed;
  } catch {
    return "UTC";
  }
}

function formatOpeningDate(
  revealAt: string | undefined,
  openingDate: string | undefined,
  timezone: string,
): string {
  if (revealAt) {
    const parsed = Date.parse(revealAt);
    if (!Number.isNaN(parsed)) {
      return dateLabel(revealAt, timezone);
    }
  }
  if (openingDate && /^\d{4}-\d{2}-\d{2}$/.test(openingDate)) {
    const [year, month, day] = openingDate.split("-").map(Number);
    const utcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(utcNoon);
  }
  return "Opening day";
}

export function storyPublicUrl(slug: string, origin?: string): string {
  const cleanSlug = sanitizeSlug(slug);
  const cleanOrigin = sanitizeOrigin(origin);
  return `${cleanOrigin}/t/${cleanSlug}`;
}

export function buildStoryCardData(input: StoryInput): StoryCardData {
  // Explicit allowlist: never read keys, messages, sender names, or URL hashes.
  const slug = sanitizeSlug(input.slug);
  const ownerName = sanitizeOwnerName(input.ownerName);
  const timezone = sanitizeTimezone(input.timezone);
  const occasionLabel = STORY_OCCASIONS[input.occasion] || "Sealed Tree";
  const giftCount =
    typeof input.giftCount === "number" && Number.isFinite(input.giftCount)
      ? Math.max(0, Math.min(40, Math.floor(input.giftCount)))
      : 0;

  const publicUrl = storyPublicUrl(slug, input.origin);
  const displayUrl = publicUrl.replace(/^https?:\/\//i, "");
  const openingDateLabel = formatOpeningDate(input.revealAt, input.openingDate, timezone);
  const headline = ownerName === "My" ? "My tree." : `${ownerName}\u2019s tree.`;
  const subtitle =
    giftCount > 0
      ? `${giftCount} ${giftCount === 1 ? "gift" : "gifts"} waiting. Leave a sealed note too.`
      : "Leave a little wrapped message before opening day.";
  const openingDetail = `00:00 (${timezone})`;

  return Object.freeze({
    slug,
    ownerName,
    occasionLabel,
    headline,
    subtitle,
    openingDateLabel,
    openingDetail,
    stickerPrompt: "Paste link sticker here",
    publicUrl,
    displayUrl,
    giftCount,
    imagePath: giftCount > 0 ? "/tree-studio.png" : "/empty-studio.png",
  });
}

export function storyTextLines(data: StoryCardData): string[] {
  return [
    "Unopened",
    data.occasionLabel.toUpperCase(),
    data.headline,
    data.subtitle,
    "OPENS",
    data.openingDateLabel,
    data.openingDetail,
    data.stickerPrompt.toUpperCase(),
    data.displayUrl,
  ];
}

export function storyFilename(data: StoryCardData): string {
  const slug = sanitizeSlug(data.slug);
  return slug ? `unopened-story-${slug}.png` : "unopened-story.png";
}
