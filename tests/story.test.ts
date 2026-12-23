import { describe, expect, it } from "vitest";
import {
  buildStoryCardData,
  sanitizeSlug,
  storyFilename,
  storyPublicUrl,
  storyTextLines,
  type StoryInput,
} from "../src/lib/story";

describe("Instagram Story export data and privacy boundaries", () => {
  it("builds a personalized public Story payload without leaking private keys or messages", () => {
    const ownerKey = "SECRET_OWNER_KEY_998877";
    const editKey = "SECRET_EDIT_KEY_445566";
    const secretMessage = "Meet me at midnight — strictly private!";
    const secretSender = "HiddenSender";

    // Simulate an accidental caller passing dirty objects containing private fields.
    const dirtyInput = {
      slug: `TreeSlug42/open#${ownerKey}?token=${editKey}`,
      ownerName: "Maya",
      occasion: "christmas",
      revealAt: "2026-12-25T00:00:00.000Z",
      timezone: "UTC",
      giftCount: 3,
      origin: `https://unopened-six.vercel.app/t/TreeSlug42/open#${ownerKey}`,
      key: ownerKey,
      ownerKey,
      editKey,
      senderName: secretSender,
      message: secretMessage,
      messages: [{ id: "1", slot: 0, senderName: secretSender, message: secretMessage }],
    } as unknown as StoryInput;

    const data = buildStoryCardData(dirtyInput);
    const serialized = JSON.stringify(data);
    const lines = storyTextLines(data).join("\n");
    const filename = storyFilename(data);

    expect(data.slug).toBe("TreeSlug42");
    expect(data.publicUrl).toBe("https://unopened-six.vercel.app/t/TreeSlug42");
    expect(data.displayUrl).toBe("unopened-six.vercel.app/t/TreeSlug42");
    expect(data.headline).toBe("Maya\u2019s tree.");
    expect(data.occasionLabel).toBe("Christmas");
    expect(data.openingDateLabel).toBe("25 December 2026");
    expect(data.imagePath).toBe("/tree-studio.png");
    expect(filename).toBe("unopened-story-TreeSlug42.png");

    for (const secret of [ownerKey, editKey, secretMessage, secretSender, "/open", "#"]) {
      expect(serialized).not.toContain(secret);
      expect(lines).not.toContain(secret);
      expect(filename).not.toContain(secret);
    }
  });

  it("uses the empty studio image when there are no gifts and formats calendar dates safely", () => {
    const data = buildStoryCardData({
      slug: "FreshTree1",
      ownerName: "Sajal",
      occasion: "new-year",
      openingDate: "2027-01-01",
      timezone: "Asia/Kolkata",
      giftCount: 0,
      origin: "https://unopened-six.vercel.app",
    });

    expect(data.imagePath).toBe("/empty-studio.png");
    expect(data.openingDateLabel).toBe("1 January 2027");
    expect(data.openingDetail).toBe("Opens 1 January 2027 at midnight");
    expect(data.subtitle).toContain("sealed note");
  });

  it("strips fragments, queries, and /open paths from slugs and public URLs", () => {
    expect(sanitizeSlug("https://example.com/t/AbCd_123/open#PRIVATEKEY")).toBe("AbCd_123");
    expect(sanitizeSlug("/t/AbCd_123?foo=bar#hash")).toBe("AbCd_123");
    expect(storyPublicUrl("AbCd_123/open#SECRET", "http://localhost:3000")).toBe(
      "http://localhost:3000/t/AbCd_123",
    );
  });
});
