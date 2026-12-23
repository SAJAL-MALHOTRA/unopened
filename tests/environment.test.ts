import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const template = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
const settings = Object.fromEntries(
  template.split(/\r?\n/).filter((line) => /^[A-Z_]+=/.test(line)).map((line) => line.split("=")),
);

describe("environment template", () => {
  it("declares every environment variable from Pass 0", () => {
    expect(Object.keys(settings).sort()).toEqual([
      "ALLOW_SHORT_REVEAL", "APP_URL", "CRON_SECRET", "ENCRYPTION_KEY",
      "IP_HASH_SECRET", "SESSION_SECRET", "SUPABASE_ANON_KEY",
      "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_URL",
    ].sort());
  });

  it("contains no credentials and defaults to normal reveal timing", () => {
    for (const name of Object.keys(settings)) {
      if (name !== "APP_URL" && name !== "ALLOW_SHORT_REVEAL") {
        expect(settings[name]).toBe("");
      }
    }
    expect(settings.ALLOW_SHORT_REVEAL).toBe("0");
    expect(settings.APP_URL).toBe("http://localhost:3000");
  });
});
